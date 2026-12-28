use sha2::{Digest, Sha256};

pub fn sha256_hex(bytes: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    hex::encode(hasher.finalize())
}

/// Pure-Rust RFC 2104 HMAC-SHA256 hex digest using the existing `sha2` crate.
pub fn hmac_sha256_hex(key: &[u8], message: &[u8]) -> String {
    const BLOCK_SIZE: usize = 64;
    let mut key_block = [0u8; BLOCK_SIZE];
    if key.len() > BLOCK_SIZE {
        let mut h = Sha256::new();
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

    let mut inner = Sha256::new();
    inner.update(ipad);
    inner.update(message);
    let inner_digest = inner.finalize();

    let mut outer = Sha256::new();
    outer.update(opad);
    outer.update(inner_digest);
    hex::encode(outer.finalize())
}

/// Constant-time comparison for lowercase/uppercase hex HMAC signatures.
pub fn verify_hmac_sha256_hex(key: &[u8], message: &[u8], candidate_hex: &str) -> bool {
    let expected = hmac_sha256_hex(key, message);
    let actual = candidate_hex.trim().to_ascii_lowercase();
    if actual.len() != expected.len() {
        return false;
    }
    actual
        .bytes()
        .zip(expected.bytes())
        .fold(0u8, |acc, (a, b)| acc | (a ^ b))
        == 0
}

pub fn short_hash(full: &str) -> String {
    if full.len() <= 10 {
        return full.to_string();
    }
    format!("{}...{}", &full[..4], &full[full.len() - 4..])
}

pub fn format_idr(amount: i64) -> String {
    let neg = amount < 0;
    let digits = amount.unsigned_abs().to_string();
    let mut out = String::with_capacity(digits.len() + digits.len() / 3);
    for (idx, ch) in digits.chars().rev().enumerate() {
        if idx > 0 && idx % 3 == 0 {
            out.push('.');
        }
        out.push(ch);
    }
    let formatted: String = out.chars().rev().collect();
    if neg {
        format!("-Rp {formatted}")
    } else {
        format!("Rp {formatted}")
    }
}

pub fn sign_approval_token(gate_id: u64, user_id: u64, nonce: &str) -> (String, String) {
    let mut rand_buf = [0u8; 16];
    let _ = getrandom::fill(&mut rand_buf);
    let rand_hex = hex::encode(rand_buf);
    let signing_secret = std::env::var("APP_KEY")
        .ok()
        .filter(|k| !k.trim().is_empty())
        .unwrap_or_else(|| format!("nw-ephemeral-{rand_hex}"));
    let material = format!("gate:{gate_id}|user:{user_id}|nonce:{nonce}|rnd:{rand_hex}");
    let mac = hmac_sha256_hex(signing_secret.as_bytes(), material.as_bytes());
    let raw_token = format!("kc_apr_{}", &mac[..32]);
    let token_hash = sha256_hex(raw_token.as_bytes());
    (raw_token, token_hash)
}

pub fn verify_approval_token(raw_token: &str, expected_hash: Option<&str>) -> bool {
    let Some(expected) = expected_hash else {
        return false;
    };
    let actual = sha256_hex(raw_token.as_bytes());
    if actual.len() != expected.len() {
        return false;
    }
    actual
        .bytes()
        .zip(expected.bytes())
        .fold(0u8, |acc, (a, b)| acc | (a ^ b))
        == 0
}
