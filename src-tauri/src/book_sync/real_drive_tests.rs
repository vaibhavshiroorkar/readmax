//! The Windows transfers against the real Drive. Ignored: it needs a live
//! token with drive.file and the Readmax folder's id, for example taken from
//! the app on the emulator (CLAUDE.md, "Checking the app on the Android
//! emulator"):
//!
//! READMAX_DRIVE_TOKEN=... READMAX_DRIVE_FOLDER=... \
//!   cargo test --lib real_drive -- --ignored --nocapture
//!
//! It deletes the file it uploads.

use super::desktop::{self, Endpoints};
use super::protocol::{CHUNK, md5_hex};
use super::{DownloadArgs, UploadArgs};

#[tokio::test]
#[ignore]
async fn real_drive_round_trip() {
    let token = std::env::var("READMAX_DRIVE_TOKEN").expect("READMAX_DRIVE_TOKEN");
    let folder = std::env::var("READMAX_DRIVE_FOLDER").expect("READMAX_DRIVE_FOLDER");
    let dir = std::env::temp_dir().join("readmax-real-drive");
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();

    // Two chunks, the second one short, so the resumable path runs twice.
    let data: Vec<u8> = (0..CHUNK as usize + 1_000_003)
        .map(|i| (i * 31 % 251) as u8)
        .collect();
    let path = dir.join("Real Drive Test.pdf");
    std::fs::write(&path, &data).unwrap();
    let http = desktop::client().unwrap();
    let ep = Endpoints::drive();
    let up = UploadArgs {
        token: token.clone(),
        path: path.display().to_string(),
        size: data.len() as u64,
        name: "Real Drive Test.pdf".into(),
        parent: folder,
        hash: "real-drive-test".into(),
        session_file: dir.join("session.upload").display().to_string(),
    };
    let done = desktop::upload(&http, &ep, &up).await.unwrap();
    println!("uploaded {} md5 {}", done.id, done.md5);
    assert_eq!(done.md5, md5_hex(&data[..]).unwrap());

    // Start from half a file, as after a cut, so the Range request runs.
    let part = dir.join("download.part");
    std::fs::write(&part, &data[..data.len() / 2]).unwrap();
    let down = DownloadArgs {
        token: token.clone(),
        file_id: done.id.clone(),
        size: data.len() as u64,
        part: part.display().to_string(),
    };
    desktop::download(&http, &ep, &down).await.unwrap();
    let got = std::fs::read(&part).unwrap();
    assert!(got == data, "the resumed download matches the upload");

    let gone = http
        .delete(format!("{}/{}", ep.files, done.id))
        .bearer_auth(&token)
        .send()
        .await
        .unwrap();
    println!("deleted: HTTP {}", gone.status());
    let _ = std::fs::remove_dir_all(&dir);
}
