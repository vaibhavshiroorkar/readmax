const COMMANDS: &[&str] = &["pick_folder", "list_tree", "set_bars"];

fn main() {
    tauri_plugin::Builder::new(COMMANDS)
        .android_path("android")
        .build();
}
