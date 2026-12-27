use laravel::auth::social::Provider;
use laravel::auth::{Authenticatable, RememberToken};
use laravel::hash::PasswordHash;
use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

pub const ROLE_OWNER: &str = "owner";
pub const ROLE_FINANCE_ADMIN: &str = "finance_admin";
pub const ROLE_WAREHOUSE_ADMIN: &str = "warehouse_admin";
pub const ROLE_ACCOUNTANT: &str = "accountant";

pub const VALID_ROLES: [&str; 4] = [ROLE_OWNER, ROLE_FINANCE_ADMIN, ROLE_WAREHOUSE_ADMIN, ROLE_ACCOUNTANT];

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
    pub entity_name: String,
    #[default]
    pub npwp16: String,
    #[default]
    pub tax_status: String,
    #[default]
    pub has_exemption_letter: bool,
    #[default]
    pub is_sandbox: bool,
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
            ROLE_OWNER => "Pemilik Toko",
            ROLE_FINANCE_ADMIN => "Admin Keuangan",
            ROLE_WAREHOUSE_ADMIN => "Admin Gudang",
            ROLE_ACCOUNTANT => "Akuntan Eksternal",
            _ => "Pemilik Toko",
        }
    }

    pub fn is_owner(&self) -> bool {
        self.role == ROLE_OWNER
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
        matches!(self.role.as_str(), ROLE_OWNER | ROLE_FINANCE_ADMIN | ROLE_ACCOUNTANT)
    }

    pub fn can_approve_gate(&self, gate_code: &str, max_price_change_pct: f64) -> Result<(), &'static str> {
        match self.role.as_str() {
            ROLE_OWNER => Ok(()),
            ROLE_FINANCE_ADMIN => {
                if gate_code == "GATE_C" {
                    return Err(
                        "Admin Keuangan tidak punya izin mengunci dokumen pajak PMK 37/2025. Gerbang C khusus Pemilik Toko.",
                    );
                }
                if gate_code == "GATE_B" && max_price_change_pct > 10.0 {
                    return Err(
                        "Kenaikan harga di atas 10% pada Gerbang B harus disetujui langsung oleh Pemilik Toko.",
                    );
                }
                Ok(())
            }
            ROLE_WAREHOUSE_ADMIN => {
                Err("Admin Gudang hanya punya akses unggah foto timbangan dan resi di Brankas Bukti.")
            }
            ROLE_ACCOUNTANT => {
                Err("Akuntan Eksternal hanya punya akses baca dan unduh kertas kerja pajak yang sudah dikunci.")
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
}
