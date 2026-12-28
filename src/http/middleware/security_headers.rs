use laravel::http::{Next, middleware};
use laravel::prelude::*;

const CSP_POLICY: &str = "default-src 'self'; \
    base-uri 'self'; \
    form-action 'self' https://app.sandbox.midtrans.com https://app.midtrans.com; \
    frame-ancestors 'self'; \
    frame-src 'self' https://app.sandbox.midtrans.com https://app.midtrans.com; \
    object-src 'none'; \
    img-src 'self' data: blob: https://*.googleusercontent.com https://lh3.googleusercontent.com https://*.midtrans.com; \
    font-src 'self' data: https://fonts.gstatic.com; \
    style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; \
    script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://app.sandbox.midtrans.com https://app.midtrans.com https://api.sandbox.midtrans.com https://api.midtrans.com; \
    media-src 'self' blob:; \
    worker-src 'self' blob:; \
    connect-src 'self' https://tessdata.projectnaptha.com https://cdn.jsdelivr.net https://app.sandbox.midtrans.com https://app.midtrans.com https://api.sandbox.midtrans.com https://api.midtrans.com;";

#[middleware]
pub async fn apply_security_headers(request: Request, next: Next) -> Response {
    let mut response = next.run(request).await;
    let is_https = laravel::config().app.url.starts_with("https://");

    response = response
        .with_header("x-frame-options", "SAMEORIGIN")
        .with_header("x-content-type-options", "nosniff")
        .with_header("referrer-policy", "strict-origin-when-cross-origin")
        .with_header("cross-origin-opener-policy", "same-origin-allow-popups")
        .with_header(
            "permissions-policy",
            "camera=(), microphone=(), geolocation=(), payment=(self \"https://app.sandbox.midtrans.com\" \"https://app.midtrans.com\")",
        )
        .with_header("content-security-policy", CSP_POLICY);

    if is_https {
        response = response.with_header("strict-transport-security", "max-age=31536000; includeSubDomains");
    }

    response
}
