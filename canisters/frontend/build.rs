use std::{env, fs, path::PathBuf};

fn main() {
    let source = PathBuf::from(env::var_os("CARGO_MANIFEST_DIR").unwrap()).join("web");
    let target = PathBuf::from(env::var_os("OUT_DIR").unwrap()).join("assets");
    println!("cargo:rerun-if-changed={}", source.display());
    println!("cargo:rerun-if-env-changed=NEXUS_HOST_CATALOGUE");
    println!("cargo:rerun-if-env-changed=DFX_NETWORK");
    println!("cargo:rerun-if-env-changed=NEXUS_HOST_FRAME_ORIGINS");
    if env::var("CARGO_CFG_TARGET_ARCH").as_deref() != Ok("wasm32") {
        return;
    }
    if target.exists() {
        fs::remove_dir_all(&target).expect("remove previous embedded assets");
    }
    fs::create_dir(&target).expect("create fresh embedded asset directory");
    for name in [
        "index.html",
        "404.html",
        "styles.css",
        "app.js",
        "bridge.js",
        "presentation.js",
        "composition.js",
        "storage.js",
        "catalogue.json",
    ] {
        fs::copy(source.join(name), target.join(name)).expect("copy committed frontend asset");
    }
    if let Some(catalogue) = env::var_os("NEXUS_HOST_CATALOGUE") {
        let path = PathBuf::from(catalogue);
        println!("cargo:rerun-if-changed={}", path.display());
        fs::copy(path, target.join("catalogue.json")).expect("copy deployment catalogue");
    }
    if let Ok(origins) = env::var("NEXUS_HOST_FRAME_ORIGINS") {
        assert!(
            !origins.is_empty()
                && origins.split(' ').all(|origin| {
                    origin
                        .strip_prefix("https://")
                        .and_then(|host| host.strip_suffix(".icp.net"))
                        .is_some_and(|id| {
                            !id.is_empty()
                                && id.bytes().all(|byte| {
                                    byte.is_ascii_lowercase()
                                        || byte.is_ascii_digit()
                                        || byte == b'-'
                                })
                        })
                }),
            "frame origins must be exact HTTPS canister origins"
        );
        println!("cargo:rustc-env=NEXUS_HOST_FRAME_ORIGINS={origins}");
    }
    if env::var("DFX_NETWORK").as_deref() == Ok("local") {
        println!("cargo:rustc-env=NEXUS_LOCAL_FRAME=1");
    }
    println!("cargo:rustc-env=NEXUS_HOST_ASSETS={}", target.display());
}
