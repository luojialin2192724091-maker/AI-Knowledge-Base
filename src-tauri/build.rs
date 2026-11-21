use std::path::PathBuf;

fn main() {
    let target_dir = PathBuf::from("C:/Users/21927/tauri_target");
    let _ = std::fs::create_dir_all(&target_dir);
    let icon_path = target_dir.join("icon.ico");
    let _ = std::fs::copy("icons/icon.ico", &icon_path);

    let windows = tauri_build::WindowsAttributes::new()
        .window_icon_path(&icon_path);

    tauri_build::try_build(
        tauri_build::Attributes::new().windows_attributes(windows)
    ).expect("failed to run build script");
}
