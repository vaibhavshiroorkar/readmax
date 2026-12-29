//! Sets the same `desktop` and `mobile` names that Tauri sets for the app, so
//! the code means the same in both crates. A browser is neither.

fn main() {
    println!("cargo::rustc-check-cfg=cfg(desktop)");
    println!("cargo::rustc-check-cfg=cfg(mobile)");
    println!("cargo::rerun-if-changed=build.rs");
    let os = std::env::var("CARGO_CFG_TARGET_OS").expect("cargo sets the target");
    match os.as_str() {
        "windows" | "macos" | "linux" => println!("cargo::rustc-cfg=desktop"),
        "android" | "ios" => println!("cargo::rustc-cfg=mobile"),
        _ => {}
    }
}
