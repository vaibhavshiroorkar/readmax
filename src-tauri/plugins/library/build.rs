const COMMANDS: &[&str] = &["pick_folder", "list_tree"];

fn main() {
    tauri_plugin::Builder::new(COMMANDS)
        .android_path("android")
        .build();
}
