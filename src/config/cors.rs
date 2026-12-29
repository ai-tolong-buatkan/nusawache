use laravel::config;
use laravel::config::cors::{Allowed, Cors};
use laravel::time::ToSpan;

#[config::section]
fn cors() -> Cors {
    Cors {
        paths: vec!["api/*".to_owned()],
        methods: Allowed::Any,
        origins: Allowed::only([
            "https://nusawache.web.id",
            "https://www.nusawache.web.id",
            "http://127.0.0.1:8000",
            "http://localhost:8000",
        ]),
        origin_patterns: Vec::new(),
        headers: Allowed::Any,
        exposed_headers: Vec::new(),
        max_age: Some(0.seconds().into()),
        credentials: false,
    }
}
