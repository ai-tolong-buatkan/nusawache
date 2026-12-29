use sha1::{Digest as Sha1Digest, Sha1};

use crate::services::crypto::sha256_hex;

const BASE32_ALPHABET: &[u8; 32] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const RECOVERY_ALPHABET: &[u8; 32] = b"23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
pub const TOTP_PERIOD_SECS: i64 = 30;
pub const TOTP_DIGITS: u32 = 6;
pub const RECOVERY_CODE_COUNT: usize = 8;

/// Constant-time byte comparison for fixed-length secrets and 6-digit OTPs.
pub fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    a.iter().zip(b.iter()).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

/// Cryptographically secure random bytes using the OS CSPRNG via `getrandom`.
pub fn random_bytes<const N: usize>() -> laravel::Result<[u8; N]> {
    let mut buf = [0u8; N];
    getrandom::fill(&mut buf)
        .map_err(|err| laravel::abort_with(500, format!("Gagal membuat nilai acak aman: {err}")))?;
    Ok(buf)
}

pub fn random_hex_32() -> laravel::Result<String> {
    Ok(hex::encode(random_bytes::<32>()?))
}

/// Generates an unbiased 6-digit numeric OTP using rejection sampling over CSPRNG bytes.
pub fn generate_numeric_otp_6() -> laravel::Result<String> {
    const LIMIT: u32 = 4_294_000_000;
    loop {
        let val = u32::from_le_bytes(random_bytes::<4>()?);
        if val < LIMIT {
            return Ok(format!("{:06}", val % 1_000_000));
        }
    }
}

/// RFC 4648 Base32 encoding without padding (standard for authenticator apps).
pub fn base32_encode(data: &[u8]) -> String {
    let mut out = String::with_capacity((data.len() * 8).div_ceil(5));
    let mut buffer: u16 = 0;
    let mut bits_left: u8 = 0;
    for &byte in data {
        buffer = (buffer << 8) | u16::from(byte);
        bits_left += 8;
        while bits_left >= 5 {
            let index = ((buffer >> (bits_left - 5)) & 0x1F) as usize;
            out.push(BASE32_ALPHABET[index] as char);
            bits_left -= 5;
        }
    }
    if bits_left > 0 {
        let index = ((buffer << (5 - bits_left)) & 0x1F) as usize;
        out.push(BASE32_ALPHABET[index] as char);
    }
    out
}

/// RFC 4648 Base32 decoding ignoring whitespace, hyphens, and optional `=` padding.
pub fn base32_decode(encoded: &str) -> Option<Vec<u8>> {
    let mut out = Vec::with_capacity(encoded.len() * 5 / 8);
    let mut buffer: u32 = 0;
    let mut bits_left: u8 = 0;

    for ch in encoded.chars() {
        if ch.is_ascii_whitespace() || ch == '-' || ch == '=' {
            continue;
        }
        let val = match ch.to_ascii_uppercase() {
            'A'..='Z' => (ch.to_ascii_uppercase() as u8) - b'A',
            '2'..='7' => (ch as u8) - b'2' + 26,
            _ => return None,
        };
        buffer = (buffer << 5) | u32::from(val);
        bits_left += 5;
        if bits_left >= 8 {
            out.push(((buffer >> (bits_left - 8)) & 0xFF) as u8);
            bits_left -= 8;
        }
    }
    Some(out)
}

/// Pure-Rust RFC 2104 HMAC-SHA1 for RFC 6238 TOTP.
fn hmac_sha1(key: &[u8], message: &[u8]) -> [u8; 20] {
    const BLOCK_SIZE: usize = 64;
    let mut key_block = [0u8; BLOCK_SIZE];
    if key.len() > BLOCK_SIZE {
        let mut h = Sha1::new();
        h.update(key);
        let hashed = h.finalize();
        key_block[..hashed.len()].copy_from_slice(&hashed);
    } else {
        key_block[..key.len()].copy_from_slice(key);
    }

    let mut ipad = [0x36u8; BLOCK_SIZE];
    let mut opad = [0x5cu8; BLOCK_SIZE];
    for idx in 0..BLOCK_SIZE {
        ipad[idx] ^= key_block[idx];
        opad[idx] ^= key_block[idx];
    }

    let mut inner = Sha1::new();
    inner.update(ipad);
    inner.update(message);
    let inner_digest = inner.finalize();

    let mut outer = Sha1::new();
    outer.update(opad);
    outer.update(inner_digest);
    let digest = outer.finalize();

    let mut out = [0u8; 20];
    out.copy_from_slice(&digest);
    out
}

/// RFC 4226 HOTP code computation for an arbitrary digit count (6 for apps, 8 for RFC 6238 vectors).
pub fn hotp_code(secret: &[u8], counter: u64, digits: u32) -> String {
    let mac = hmac_sha1(secret, &counter.to_be_bytes());
    let offset = (mac[19] & 0x0F) as usize;
    let binary = ((u32::from(mac[offset]) & 0x7F) << 24)
        | (u32::from(mac[offset + 1]) << 16)
        | (u32::from(mac[offset + 2]) << 8)
        | u32::from(mac[offset + 3]);
    let modulo = 10u32.pow(digits);
    format!("{:0width$}", binary % modulo, width = digits as usize)
}

pub fn generate_secret_base32() -> laravel::Result<String> {
    let bytes = random_bytes::<20>()?;
    Ok(base32_encode(&bytes))
}

fn percent_encode_component(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    for byte in raw.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~') {
            out.push(byte as char);
        } else {
            out.push('%');
            out.push_str(&format!("{byte:02X}"));
        }
    }
    out
}

pub fn otpauth_uri(issuer: &str, account_email: &str, secret_base32: &str) -> String {
    let label = format!("{issuer}:{account_email}");
    format!(
        "otpauth://totp/{}?secret={}&issuer={}&algorithm=SHA1&digits={}&period={}",
        percent_encode_component(&label),
        secret_base32,
        percent_encode_component(issuer),
        TOTP_DIGITS,
        TOTP_PERIOD_SECS,
    )
}

/// Verifies a 6-digit TOTP code across [-1, 0, +1] time steps and blocks replay within the same/older step.
pub fn verify_totp_with_replay_guard(
    secret_base32: &str,
    candidate_code: &str,
    now_unix: i64,
    last_step: Option<i64>,
) -> Option<i64> {
    let normalized: String = candidate_code.chars().filter(|c| c.is_ascii_digit()).collect();
    if normalized.len() != TOTP_DIGITS as usize {
        return None;
    }

    let secret = base32_decode(secret_base32)?;
    if secret.is_empty() {
        return None;
    }

    let current_step = now_unix.div_euclid(TOTP_PERIOD_SECS);
    for delta in [-1i64, 0, 1] {
        let step = current_step + delta;
        if step < 0 {
            continue;
        }
        if last_step.is_some_and(|prev| step <= prev) {
            continue;
        }
        let expected = hotp_code(&secret, step as u64, TOTP_DIGITS);
        if constant_time_eq(expected.as_bytes(), normalized.as_bytes()) {
            return Some(step);
        }
    }
    None
}

pub fn generate_recovery_codes() -> laravel::Result<(Vec<String>, Vec<String>)> {
    let mut plain_codes = Vec::with_capacity(RECOVERY_CODE_COUNT);
    let mut hashed_codes = Vec::with_capacity(RECOVERY_CODE_COUNT);
    for _ in 0..RECOVERY_CODE_COUNT {
        let bytes = random_bytes::<8>()?;
        let chars: String = bytes
            .iter()
            .map(|b| RECOVERY_ALPHABET[(*b as usize) % RECOVERY_ALPHABET.len()] as char)
            .collect();
        let formatted = format!("{}-{}", &chars[..4], &chars[4..]);
        hashed_codes.push(hash_recovery_code(&formatted));
        plain_codes.push(formatted);
    }
    Ok((plain_codes, hashed_codes))
}

pub fn hash_recovery_code(raw: &str) -> String {
    let normalized: String = raw
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .map(|c| c.to_ascii_uppercase())
        .collect();
    sha256_hex(normalized.as_bytes())
}

/// Checks a recovery code against stored SHA-256 hashes (constant-time) and returns the remaining hashes if matched.
pub fn consume_recovery_code(candidate: &str, stored_hashes: &[String]) -> Option<Vec<String>> {
    let normalized_len = candidate.chars().filter(|c| c.is_ascii_alphanumeric()).count();
    if normalized_len != 8 {
        return None;
    }
    let candidate_hash = hash_recovery_code(candidate);
    let mut matched_idx = None;
    for (idx, stored) in stored_hashes.iter().enumerate() {
        if constant_time_eq(stored.as_bytes(), candidate_hash.as_bytes()) {
            matched_idx = Some(idx);
        }
    }
    let idx = matched_idx?;
    let mut remaining = stored_hashes.to_vec();
    remaining.remove(idx);
    Some(remaining)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rfc6238_sha1_test_vectors_match() {
        let secret = b"12345678901234567890";
        let cases = [
            (59i64, "94287082"),
            (1_111_111_109, "07081804"),
            (1_111_111_111, "14050471"),
            (1_234_567_890, "89005924"),
            (2_000_000_000, "69279037"),
        ];
        for (unix, expected) in cases {
            let step = (unix / TOTP_PERIOD_SECS) as u64;
            assert_eq!(hotp_code(secret, step, 8), expected, "failed at timestamp {unix}");
        }
    }

    #[test]
    fn base32_roundtrip_and_replay_guard_work() {
        let secret = b"12345678901234567890";
        let encoded = base32_encode(secret);
        assert_eq!(base32_decode(&encoded).as_deref(), Some(secret.as_slice()));

        let now = 1_700_000_010i64;
        let step = now.div_euclid(TOTP_PERIOD_SECS);
        let code = hotp_code(secret, step as u64, 6);

        assert_eq!(verify_totp_with_replay_guard(&encoded, &code, now, None), Some(step));
        assert_eq!(verify_totp_with_replay_guard(&encoded, &code, now, Some(step)), None);
    }

    #[test]
    fn recovery_codes_are_single_use() {
        let (plain, hashes) = generate_recovery_codes().expect("codes");
        assert_eq!(plain.len(), RECOVERY_CODE_COUNT);
        let next =
            consume_recovery_code(&plain[0].to_ascii_lowercase().replace('-', ""), &hashes).expect("should match");
        assert_eq!(next.len(), RECOVERY_CODE_COUNT - 1);
        assert!(consume_recovery_code(&plain[0], &next).is_none());
    }

    #[test]
    fn numeric_otp_has_six_ascii_digits() {
        for _ in 0..16 {
            let otp = generate_numeric_otp_6().expect("otp");
            assert_eq!(otp.len(), 6);
            assert!(otp.bytes().all(|b| b.is_ascii_digit()));
        }
    }
}
