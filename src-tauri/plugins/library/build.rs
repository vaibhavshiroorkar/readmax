// register_listener and remove_listener are handled by Tauri's Kotlin side;
// they are listed so the page may subscribe to the plugin's events.
const COMMANDS: &[&str] = &[
    "pick_folder",
    "list_tree",
    "set_bars",
    "set_reader_mode",
    "check_apk_update",
    "install_apk",
    "google_authorize",
    "google_clear_token",
    "google_choose_account",
    "register_listener",
    "remove_listener",
];

fn main() {
    tauri_plugin::Builder::new(COMMANDS)
        .android_path("android")
        .build();
}
