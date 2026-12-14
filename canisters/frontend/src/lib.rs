#![cfg(target_arch = "wasm32")]

use std::cell::RefCell;

use ic_asset_certification::{Asset, AssetConfig, AssetFallbackConfig, AssetRouter};
use ic_http_certification::{HeaderField, HttpRequest, HttpResponse, Method, StatusCode};
use include_dir::{Dir, include_dir};

#[used]
#[unsafe(link_section = "icp:public supported_certificate_versions")]
static CERTIFICATE_VERSIONS: [u8; 1] = *b"2";
static ASSETS: Dir<'_> = include_dir!("$NEXUS_HOST_ASSETS");

thread_local! {
    static ROUTER: RefCell<AssetRouter<'static>> = RefCell::new(AssetRouter::default());
}

fn headers() -> Vec<HeaderField> {
    let frames = if option_env!("NEXUS_LOCAL_FRAME").is_some() {
        "http://*.localhost:*"
    } else {
        option_env!("NEXUS_HOST_FRAME_ORIGINS").unwrap_or("https://*.icp.net")
    };
    let csp = format!(
        "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-src {frames}; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"
    );
    [
        ("cache-control", "public, no-cache, no-store"),
        ("content-security-policy", csp.as_str()),
        ("x-content-type-options", "nosniff"),
        ("referrer-policy", "no-referrer"),
        (
            "strict-transport-security",
            "max-age=31536000; includeSubDomains",
        ),
        ("x-dns-prefetch-control", "off"),
        (
            "permissions-policy",
            "camera=(), geolocation=(), microphone=()",
        ),
    ]
    .map(|(key, value)| (key.into(), value.into()))
    .into()
}

#[ic_cdk::init]
fn init() {
    let mut assets = Vec::new();
    let mut configs = Vec::new();
    for file in ASSETS.files() {
        let name = file.path().to_str().expect("UTF-8 filename");
        let mime = match file.path().extension().and_then(|ext| ext.to_str()) {
            Some("html") => "text/html; charset=utf-8",
            Some("css") => "text/css; charset=utf-8",
            Some("js") => "text/javascript; charset=utf-8",
            Some("json") => "application/json",
            _ => ic_cdk::trap("unexpected embedded asset"),
        };
        assets.push(Asset::new(name, file.contents()));
        configs.push(AssetConfig::File {
            path: name.into(),
            content_type: Some(mime.into()),
            headers: headers(),
            fallback_for: if name == "404.html" {
                vec![AssetFallbackConfig {
                    scope: "/".into(),
                    status_code: Some(StatusCode::NOT_FOUND),
                }]
            } else {
                vec![]
            },
            aliased_by: if name == "index.html" {
                vec!["/".into()]
            } else {
                vec![]
            },
            encodings: vec![],
        });
    }
    let mut router = AssetRouter::default();
    router
        .certify_assets(assets, configs)
        .unwrap_or_else(|error| ic_cdk::trap(format!("certify embedded host assets: {error}")));
    ic_cdk::api::certified_data_set(router.root_hash());
    ROUTER.replace(router);
}

#[ic_cdk::post_upgrade]
fn post_upgrade() {
    init();
}

fn raw(host: &str) -> bool {
    let host = host
        .trim()
        .split(':')
        .next()
        .unwrap_or_default()
        .trim_end_matches('.')
        .to_ascii_lowercase();
    let raw_domain = |domain: &str| {
        matches!(
            domain,
            "raw.icp.net" | "raw.ic0.app" | "raw.icp0.io" | "raw.localhost"
        )
    };
    raw_domain(&host)
        || host
            .split_once('.')
            .is_some_and(|(_, domain)| raw_domain(domain))
}

#[ic_cdk::query]
fn http_request(request: HttpRequest<'_>) -> HttpResponse<'static> {
    let status = if request
        .headers()
        .iter()
        .any(|(key, value)| key.eq_ignore_ascii_case("host") && raw(value))
    {
        StatusCode::FORBIDDEN
    } else if request.method() != Method::GET {
        StatusCode::METHOD_NOT_ALLOWED
    } else {
        let certificate = ic_cdk::api::data_certificate().expect("query data certificate");
        match ROUTER.with_borrow(|router| router.serve_asset(&certificate, &request)) {
            Ok(response) => return response,
            Err(_) => StatusCode::BAD_REQUEST,
        }
    };
    HttpResponse::builder()
        .with_status_code(status)
        .with_headers(headers())
        .build()
}

ic_cdk::export_candid!();
