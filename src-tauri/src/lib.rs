mod account;
mod app_settings;
mod book_sync;
mod books;
mod catalog;
#[cfg(desktop)]
mod child_view;
mod dictionary;
mod fonts;
#[cfg(desktop)]
mod google_sheet;
mod identity;
mod internet;
mod library;
mod marks;
#[cfg(desktop)]
mod net;
mod share;
mod sync;
mod tiers;
#[cfg(desktop)]
mod tray;
mod web_search;

use readmax_core::{error, store};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg_attr(mobile, allow(unused_mut))]
    let mut context = tauri::generate_context!();
    // Before anything reads it: the data folder and the sign-in follow it.
    // On Android the package name decides both.
    #[cfg(desktop)]
    {
        let config = context.config_mut();
        config.identifier = identity::running_id(cfg!(debug_assertions), &config.identifier);
    }
    let builder = tauri::Builder::default();
    // Self-update on desktop. Android updates come from the releases repo through
    // Obtainium, because the Tauri updater does not support mobile.
    #[cfg(desktop)]
    let builder = builder
        // Must be the first plugin: a second launch hands over to the running
        // window and exits before anything else starts.
        // A book opened with Readmax while it runs arrives here.
        .plugin(tauri_plugin_single_instance::init(|app, args, cwd| {
            books::incoming::hand_over(app, &args, &cwd);
            tray::show_main(app)
        }))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init());
    builder
        // Logs go to stdout and a log file on desktop, and to logcat on Android.
        .plugin(
            tauri_plugin_log::Builder::new()
                .level(log::LevelFilter::Info)
                .build(),
        )
        // Used from Rust only (the book file dialog), so it needs no JS permission.
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_library::init())
        .setup(|app| {
            app_settings::setup(app)?;
            books::setup(app)?;
            books::incoming::setup(app);
            dictionary::setup(app)?;
            #[cfg(desktop)]
            tray::setup(app)?;
            #[cfg(desktop)]
            books::drop::setup(app);
            #[cfg(desktop)]
            tauri::Manager::manage(app, account::Account::new(&app.config().identifier)?);
            #[cfg(desktop)]
            tauri::Manager::manage(app, catalog::Http::new()?);
            #[cfg(desktop)]
            tauri::Manager::manage(app, internet::Internet::default());
            tauri::Manager::manage(app, library::my_files::DropTarget::default());
            #[cfg(desktop)]
            tauri::Manager::manage(app, share::commands::ShareState::default());
            library::setup(app)
        })
        .invoke_handler(tauri::generate_handler![
            books::commands::pick_books,
            dictionary::commands::define_word,
            web_search::search_web,
            web_search::open_google_permissions,
            web_search::open_site_page,
            #[cfg(desktop)]
            google_sheet::google_open,
            #[cfg(desktop)]
            google_sheet::google_bounds,
            #[cfg(desktop)]
            google_sheet::google_visible,
            #[cfg(desktop)]
            google_sheet::google_back,
            #[cfg(desktop)]
            google_sheet::google_in_browser,
            #[cfg(desktop)]
            google_sheet::google_close,
            catalog::commands::catalog_fetch,
            share::commands::share_status,
            share::commands::share_pair,
            #[cfg(desktop)]
            share::commands::share_set,
            #[cfg(desktop)]
            share::commands::share_new_code,
            #[cfg(desktop)]
            share::commands::share_forget_devices,
            catalog::commands::catalog_download,
            catalog::commands::catalog_allow_writes,
            internet::commands::internet_open,
            internet::commands::internet_bounds,
            internet::commands::internet_visible,
            internet::commands::internet_back,
            internet::commands::internet_reload,
            internet::commands::internet_close,
            internet::commands::internet_in_browser,
            #[cfg(mobile)]
            internet::commands::internet_download,
            books::commands::debug_open_path,
            books::incoming::commands::open_incoming,
            books::incoming::commands::keep_incoming,
            books::commands::recent_books,
            books::commands::read_book,
            books::commands::set_book_meta,
            books::commands::set_book_title,
            books::commands::set_read_mark,
            books::commands::set_favourite,
            books::commands::get_position,
            account::commands::account_signed_in,
            account::commands::account_sign_in,
            account::commands::account_cancel_sign_in,
            account::commands::account_access_token,
            account::commands::account_sign_out,
            account::commands::account_switch_begin,
            account::commands::account_switch_commit,
            account::commands::account_switch_cancel,
            app_settings::get_app_settings,
            app_settings::set_app_settings,
            app_settings::device_info,
            fonts::commands::pick_font,
            fonts::commands::list_fonts,
            fonts::commands::read_font,
            fonts::commands::remove_font,
            books::commands::save_position,
            sync::sync_own_positions,
            sync::sync_apply_positions,
            marks::book_marks,
            marks::save_marks,
            marks::sync_marks_state,
            marks::sync_forget_deleted_marks,
            book_sync::commands::main_folder,
            book_sync::commands::set_main_folder,
            book_sync::commands::adopt_main_folder,
            book_sync::commands::ensure_main_folder,
            book_sync::commands::book_sync_library,
            book_sync::commands::book_sync_upload,
            book_sync::commands::book_sync_queue,
            book_sync::commands::book_sync_download,
            book_sync::commands::book_sync_delete,
            book_sync::commands::book_sync_device,
            sync::sync_library_state,
            sync::sync_apply_library,
            tiers::tier_lists,
            tiers::create_tier_list,
            tiers::rename_tier_list,
            tiers::change_tier_row,
            tiers::delete_tier_list,
            tiers::add_to_tier_list,
            tiers::place_tier_book,
            tiers::remove_from_tier_list,
            library::commands::library_books,
            library::commands::library_files,
            library::problems::commands::library_problems,
            library::problems::commands::retry_failed_file,
            library::problems::commands::dismiss_failure,
            library::problems::commands::note_open,
            library::problems::commands::locate_book,
            library::problems::commands::keep_one_copy,
            library::my_files::commands::files_locations,
            library::my_files::commands::files_list,
            library::my_files::commands::files_new_folder,
            library::my_files::commands::files_rename,
            library::my_files::commands::files_move,
            library::my_files::commands::files_delete,
            library::my_files::commands::files_add,
            library::my_files::commands::files_drop_target,
            library::commands::library_folders,
            library::commands::pick_library_folder,
            library::commands::add_picked_folder,
            library::commands::cancel_picked_folder,
            library::commands::debug_pick_folder,
            library::commands::preview_folder,
            library::commands::rescan_folder,
            library::commands::remove_folder,
            library::commands::get_rules,
            library::commands::set_rules,
            library::commands::default_rules,
            library::commands::book_files,
            library::commands::delete_book,
            library::commands::set_series,
            library::commands::set_tags,
            library::commands::list_shelves,
            library::commands::create_shelf,
            library::commands::rename_group,
            library::commands::order_groups,
            library::commands::delete_group,
            library::commands::set_on_shelf,
            library::commands::change_shelves,
            library::commands::covers_dir,
            library::commands::covers_to_render,
            library::commands::save_cover,
            library::commands::reset_custom_cover,
            library::commands::mark_no_cover,
        ])
        .run(context)
        .expect("error while running tauri application");
}
