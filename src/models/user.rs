use laravel::auth::social::Provider;
use laravel::auth::{Authenticatable, RememberToken};
use laravel::hash::PasswordHash;
use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

pub const ROLE_SUPER_ADMIN: &str = "super_admin";
pub const ROLE_OWNER: &str = "owner";
pub const ROLE_FINANCE_ADMIN: &str = "finance_admin";
pub const ROLE_WAREHOUSE_ADMIN: &str = "warehouse_admin";
pub const ROLE_ACCOUNTANT: &str = "accountant";

pub const VALID_ROLES: [&str; 5] = [
    ROLE_SUPER_ADMIN,
    ROLE_OWNER,
    ROLE_FINANCE_ADMIN,
    ROLE_WAREHOUSE_ADMIN,
    ROLE_ACCOUNTANT,
];

pub const PLAN_FREE: &str = "free";
pub const PLAN_PLUS: &str = "plus";
pub const PLAN_PRO: &str = "pro";
pub const PLAN_INTERNAL: &str = "internal";

pub const VALID_SAAS_PLANS: [&str; 3] = [PLAN_FREE, PLAN_PLUS, PLAN_PRO];

#[model]
#[derive(Authenticatable)]
pub struct User {
    pub id: u64,
    pub name: String,
    pub email: String,
    pub email_verified_at: Option<Timestamp>,
    #[serde(skip)]
    pub password: Option<PasswordHash>,
    #[serde(skip)]
    pub remember_token: Option<RememberToken>,
    pub provider: Option<Provider>,
    pub provider_id: Option<String>,
    pub avatar_url: Option<String>,
    #[default]
    pub role: String,
    #[default]
    pub plan_tier: String,
    pub plan_expires_at: Option<Timestamp>,
    pub trial_used_at: Option<Timestamp>,
    #[default]
    pub entity_name: String,
    #[default]
    pub npwp16: String,
    #[default]
    pub tax_status: String,
    #[default]
    pub has_exemption_letter: bool,
    #[default]
    pub is_sandbox: bool,
    #[default]
    pub is_active: bool,
    pub suspended_reason: Option<String>,
    #[default]
    #[serde(skip)]
    pub failed_login_attempts: i32,
    pub locked_until: Option<Timestamp>,
    pub last_login_at: Option<Timestamp>,
    pub last_login_ip: Option<String>,
    pub team_owner_id: Option<u64>,
    #[serde(skip)]
    pub two_factor_secret: Option<String>,
    #[serde(skip)]
    pub two_factor_recovery_codes: Option<String>,
    pub two_factor_confirmed_at: Option<Timestamp>,
    #[serde(skip)]
    pub two_factor_last_step: Option<i64>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

impl User {
    pub fn has_two_factor(&self) -> bool {
        self.two_factor_confirmed_at.is_some() && self.two_factor_secret.is_some()
    }

    pub fn has_password(&self) -> bool {
        self.password.is_some()
    }
    pub fn role_label(&self) -> &'static str {
        match self.role.as_str() {
            ROLE_SUPER_ADMIN => "Super Admin · Pemilik Website",
            ROLE_OWNER => "Owner · CEO UMKM",
            ROLE_FINANCE_ADMIN => "Staf Keuangan",
            ROLE_WAREHOUSE_ADMIN => "Staf Gudang",
            ROLE_ACCOUNTANT => "Akuntan Pajak",
            _ => "Owner · CEO UMKM",
        }
    }

    pub fn effective_plan_tier(&self, permissions: &[String]) -> &'static str {
        if self.is_super_admin() {
            return PLAN_INTERNAL;
        }
        match self.plan_tier.trim() {
            PLAN_FREE => PLAN_FREE,
            PLAN_PLUS => PLAN_PLUS,
            PLAN_PRO => PLAN_PRO,
            _ => crate::models::access_tier_for_permissions(&self.role, permissions),
        }
    }

    pub fn plan_tier_label(plan: &str) -> &'static str {
        match plan {
            PLAN_INTERNAL => "Internal",
            PLAN_PRO => "Pro",
            PLAN_PLUS => "Plus",
            _ => "Free",
        }
    }

    pub fn is_super_admin(&self) -> bool {
        self.role == ROLE_SUPER_ADMIN
    }

    pub fn is_owner(&self) -> bool {
        self.role == ROLE_OWNER
    }

    pub fn is_paid_plan_expired(&self) -> bool {
        if self.is_super_admin() {
            return false;
        }
        matches!(self.plan_tier.trim(), PLAN_PLUS | PLAN_PRO)
            && self
                .plan_expires_at
                .is_some_and(|exp| exp <= laravel::now().timestamp())
    }

    pub fn can_start_free_trial(&self) -> bool {
        !self.is_super_admin()
            && self.team_owner_id.is_none()
            && !self.is_sandbox
            && self.trial_used_at.is_none()
            && (self.plan_tier.trim().is_empty() || self.plan_tier.trim() == PLAN_FREE)
    }

    pub fn is_locked(&self) -> bool {
        self.locked_until
            .is_some_and(|until| until > laravel::now().timestamp())
    }

    pub fn can_sign_in(&self) -> Result<(), String> {
        if !self.is_active {
            let reason = self
                .suspended_reason
                .as_deref()
                .filter(|value| !value.trim().is_empty())
                .unwrap_or("Dinonaktifkan oleh Super Admin platform.");
            return Err(format!("Akun ini dinonaktifkan: {reason}"));
        }

        if self.is_locked() {
            return Err(
                "Akun dikunci sementara karena percobaan login gagal berulang. Hubungi Super Admin atau coba beberapa menit lagi."
                    .to_string(),
            );
        }

        Ok(())
    }

    /// Returns the workspace owner's user ID (self for owners, `team_owner_id` for invited staff).
    pub fn owner_id(&self) -> u64 {
        self.team_owner_id.unwrap_or(self.id)
    }

    pub fn can_manage_team(&self) -> bool {
        self.role == ROLE_OWNER && self.team_owner_id.is_none()
    }

    pub fn can_view_financials(&self) -> bool {
        self.role != ROLE_WAREHOUSE_ADMIN
    }

    pub fn can_ingest_csv(&self) -> bool {
        matches!(self.role.as_str(), ROLE_OWNER | ROLE_FINANCE_ADMIN)
    }

    pub fn can_upload_evidence(&self) -> bool {
        matches!(
            self.role.as_str(),
            ROLE_OWNER | ROLE_FINANCE_ADMIN | ROLE_WAREHOUSE_ADMIN
        )
    }

    pub fn can_run_agent(&self) -> bool {
        matches!(self.role.as_str(), ROLE_OWNER | ROLE_FINANCE_ADMIN)
    }

    pub fn can_dispatch_alerts(&self) -> bool {
        matches!(self.role.as_str(), ROLE_OWNER | ROLE_FINANCE_ADMIN)
    }

    pub fn can_export_tax(&self) -> bool {
        matches!(
            self.role.as_str(),
            ROLE_SUPER_ADMIN | ROLE_OWNER | ROLE_FINANCE_ADMIN | ROLE_ACCOUNTANT
        )
    }

    pub fn can_approve_gate(&self, gate_code: &str, max_price_change_pct: f64) -> Result<(), &'static str> {
        match self.role.as_str() {
            ROLE_SUPER_ADMIN => Err(
                "Super Admin mengelola pemeliharaan website dan platform; keputusan finansial & pajak tetap menjadi wewenang Owner UMKM.",
            ),
            ROLE_OWNER => Ok(()),
            ROLE_FINANCE_ADMIN => {
                if gate_code == "GATE_C" {
                    return Err(
                        "Staf Keuangan tidak berwenang mengunci dokumen pajak PMK 37/2025 (Gerbang C khusus Owner / CEO UMKM).",
                    );
                }
                if gate_code == "GATE_B" && max_price_change_pct > 10.0 {
                    return Err(
                        "Perubahan harga di atas 10% pada Gerbang B wajib disetujui langsung oleh Owner / CEO UMKM.",
                    );
                }
                Ok(())
            }
            ROLE_WAREHOUSE_ADMIN => Err("Staf Gudang hanya memiliki akses unggah bukti packing di Brankas Bukti."),
            ROLE_ACCOUNTANT => {
                Err("Akuntan Pajak hanya memiliki akses baca audit penjualan dan unduh CSV pajak terkunci.")
            }
            _ => Err("Peran ini tidak punya izin untuk memproses gerbang persetujuan."),
        }
    }
}

#[factory(User)]
pub struct UserFactory;

impl UserFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<User> {
        create!(User {
            name: fake.name(),
            email: fake.unique().email(),
            email_verified_at: laravel::now(),
            password: "password",
            role: ROLE_OWNER,
            entity_name: "Toko Fesyen Nusantara",
            npwp16: "3273012405910004",
            tax_status: "under_500m",
            has_exemption_letter: true,
            is_sandbox: false,
            is_active: true,
            failed_login_attempts: 0,
        })
    }

    pub fn unverified(self) -> Self {
        self.state(|user, _| user.email_verified_at(None::<Timestamp>))
    }

    pub fn with_role(self, role: impl Into<String>) -> Self {
        let role = role.into();
        self.state(move |user, _| user.role(role.clone()))
    }

    pub fn sandbox(self) -> Self {
        self.state(|user, _| user.is_sandbox(true))
    }

    pub fn inactive(self, reason: impl Into<String>) -> Self {
        let reason = reason.into();
        self.state(move |user, _| user.is_active(false).suspended_reason(Some(reason.clone())))
    }

    pub fn locked(self, until: Timestamp) -> Self {
        self.state(move |user, _| user.locked_until(Some(until)).failed_login_attempts(5))
    }
}
