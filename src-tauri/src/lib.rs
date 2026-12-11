mod books;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Logs go to stdout and a log file on desktop, and to logcat on Android.
        .plugin(
            tauri_plugin_log::Builder::new()
                .level(log::LevelFilter::Info)
                .build(),
        )
        // Used from Rust only (the book file dialog), so it needs no JS permission.
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_library::init())
        .setup(books::setup)
        .invoke_handler(tauri::generate_handler![
            books::commands::pick_book,
            books::commands::debug_open_path,
            books::commands::recent_books,
            books::commands::read_book,
            books::commands::set_book_meta,
            books::commands::get_position,
            books::commands::save_position,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
