use laravel::auth::Auth;
use laravel::hash::Password;
use laravel::inertia::{self, Inertia, Page};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::rate_limit::{self, Limit};
use laravel::time::Timestamp;
use laravel::validation::{ValidRequest, invalid};
use serde_json::json;

use crate::actions::sandbox;
use crate::http::handlers::dashboard;
use crate::models::{ModelHasRole, ROLE_OWNER, Store, User, sync_user_role_pivot};
use crate::services::audit;

#[laravel::input]
#[validate(anyone)]
pub struct LoginInput {
    #[transform(lowercase)]
    #[validate(required, email)]
    pub email: String,
    #[validate(required)]
    pub password: Password,
    #[serde(default)]
    pub remember: bool,
}

#[laravel::input]
#[validate(anyone)]
pub struct RegisterInput {
    #[validate(required, max_length(120))]
    pub name: String,
    #[transform(lowercase)]
    #[validate(required, email, unique(User::email))]
    pub email: String,
    #[validate(required, min_length(8))]
    pub password: Password,
    #[validate(required, max_length(160))]
    pub entity_name: String,
    #[validate(required, max_length(32))]
    pub tax_id: String,
    #[validate(required)]
    pub tax_status: String,
    #[serde(default)]
    pub shopee: bool,
    #[serde(default)]
    pub tiktok: bool,
    #[serde(default)]
    pub tokopedia: bool,
    #[serde(default)]
    pub load_sample: bool,
}

#[laravel::auth::page(login)]
pub async fn show_login() -> Page {
    inertia::render("Auth/Login", ())
}

pub async fn login(auth: Auth<User>, form: ValidRequest<LoginInput>) -> laravel::Result<Redirect> {
    let key = format!("login:{}|{}", form.email.to_lowercase(), form.request().ip_network());
    rate_limit::attempt(&key, Limit::per_minute(10)).await??;

    let user =
        authenticate_with_security(&auth, form.request(), &form.email, &form.password, form.remember, false).await?;

    if user.is_super_admin() {
        inertia::flash("toast", "Selamat datang kembali di Konsol Super Admin Nusawache.")?;
        return Ok(Redirect::intended(crate::http::handlers::super_admin::index, ()));
    }

    inertia::flash("toast", "Selamat datang kembali di Ruang Kendali Nusawache.")?;
    Ok(Redirect::intended(dashboard::show, ()))
}

pub async fn authenticate_with_security(
    auth: &Auth<User>,
    request: &Request,
    email: &str,
    password: &Password,
    remember: bool,
    super_admin_only: bool,
) -> laravel::Result<User> {
    let normalized_email = email.trim().to_lowercase();
    let client_ip = request.ip().to_string();

    let existing = User::query().filter(User::email.eq(&normalized_email)).first().await?;

    if let Some(ref account) = existing
        && let Err(reason) = account.can_sign_in()
    {
        let _ = audit::record(
            account.id,
            "SECURITY",
            &account.name,
            "security",
            "LOGIN_BLOCKED · Upaya masuk pada akun nonaktif/terkunci",
            &format!("USER-{}", account.id),
            &json!({ "reason": reason, "ip": client_ip }),
            "Ditolak",
        )
        .await;

        invalid!(email => reason);
    }

    let Some(mut user) = auth.validate(&normalized_email, password).await? else {
        if let Some(mut account) = existing {
            let attempts = account.failed_login_attempts + 1;
            if attempts >= 5 {
                let lock_until = laravel::now().plus(15.minutes()).timestamp();
                update!(account {
                    failed_login_attempts: attempts,
                    locked_until: Some(lock_until),
                })
                .await?;

                let _ = audit::record(
                    account.id,
                    "SECURITY",
                    &account.name,
                    "security",
                    "ACCOUNT_LOCKED · Akun dikunci 15 menit setelah 5 percobaan gagal",
                    &format!("USER-{}", account.id),
                    &json!({ "attempts": attempts, "ip": client_ip }),
                    "Terkunci",
                )
                .await;
            } else {
                update!(account {
                    failed_login_attempts: attempts,
                })
                .await?;
            }
        }

        invalid!(email => "Email atau kata sandi tidak sesuai dengan catatan kami.");
    };

    if super_admin_only && !user.is_super_admin() {
        let _ = audit::record(
            user.id,
            "SECURITY",
            &user.name,
            "security",
            "ADMIN_PORTAL_DENIED · Akun non-Super Admin mencoba masuk lewat /admin/login",
            &format!("USER-{}", user.id),
            &json!({ "role": user.role, "ip": client_ip }),
            "Ditolak",
        )
        .await;

        invalid!(email => "Portal ini khusus Super Admin pemilik platform. Gunakan /login untuk akun UMKM.");
    }

    if let Err(reason) = user.can_sign_in() {
        invalid!(email => reason);
    }

    let now_ts = laravel::now().timestamp();
    update!(user {
        failed_login_attempts: 0,
        locked_until: None::<Timestamp>,
        last_login_at: Some(now_ts),
        last_login_ip: Some(client_ip.clone()),
    })
    .await?;

    let has_pivot = ModelHasRole::query()
        .filter(ModelHasRole::model_type.eq("User") & ModelHasRole::model_id.eq(user.id))
        .count()
        .await?
        > 0;
    if !has_pivot {
        sync_user_role_pivot(user.id, &user.role).await?;
    }

    auth.login(&user).remember(remember).await?;

    let _ = audit::record(
        user.id,
        if user.is_super_admin() { "SUPER_ADMIN" } else { "AUTH" },
        &user.name,
        "security",
        if super_admin_only || user.is_super_admin() {
            "SUPER_ADMIN_LOGIN · Autentikasi Super Admin berhasil"
        } else {
            "USER_LOGIN · Autentikasi akun UMKM berhasil"
        },
        &format!("USER-{}", user.id),
        &json!({ "ip": client_ip, "role": user.role }),
        "Sukses",
    )
    .await;

    Ok(user)
}

pub async fn show_register() -> Page {
    inertia::render("Auth/Register", ())
}

pub async fn register(auth: Auth<User>, Valid(form): Valid<RegisterInput>) -> laravel::Result<Redirect> {
    let tax_status = if form.tax_status == "pkp_over_500m" {
        "pkp_over_500m"
    } else {
        "under_500m"
    };
    let has_exemption = tax_status == "under_500m";

    let user = create!(User {
        name: &form.name,
        email: &form.email,
        email_verified_at: laravel::now(),
        password: &form.password,
        role: ROLE_OWNER,
        entity_name: &form.entity_name,
        npwp16: &form.tax_id,
        tax_status,
        has_exemption_letter: has_exemption,
        is_sandbox: false,
        is_active: true,
        failed_login_attempts: 0,
    })
    .await?;

    sync_user_role_pivot(user.id, ROLE_OWNER).await?;

    if form.load_sample {
        sandbox::seed_sandbox_for_user(&user, false).await?;
    } else {
        if form.shopee {
            create!(Store {
                user_id: user.id,
                name: format!("{} · Shopee", form.entity_name),
                platform: "shopee",
                shop_code: format!("SHP-{}", user.id),
                contract_fee_bps: 600,
                active: true,
            })
            .await?;
        }
        if form.tiktok {
            create!(Store {
                user_id: user.id,
                name: format!("{} · TikTok Shop", form.entity_name),
                platform: "tiktok",
                shop_code: format!("TTS-{}", user.id),
                contract_fee_bps: 650,
                active: true,
            })
            .await?;
        }
        if form.tokopedia {
            create!(Store {
                user_id: user.id,
                name: format!("{} · Tokopedia", form.entity_name),
                platform: "tokopedia",
                shop_code: format!("TKP-{}", user.id),
                contract_fee_bps: 550,
                active: true,
            })
            .await?;
        }
    }

    auth.login(&user).await?;
    inertia::flash("toast", "Entitas UMKM berhasil diaktifkan.")?;
    Ok(redirect!(dashboard::show))
}

pub async fn logout(auth: Auth<User>, inertia: Inertia) -> laravel::Result<Redirect> {
    auth.logout().await?;
    inertia.clear_history();
    inertia::flash("toast", "Anda telah keluar dari Nusawache.")?;
    Ok(Redirect::to("/"))
}
