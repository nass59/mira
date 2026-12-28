use tauri_plugin_window_state::StateFlags;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  // Only these: a hidden Mira must not come back hidden.
  let kept = StateFlags::SIZE | StateFlags::POSITION;

  tauri::Builder::default()
    .plugin(tauri_plugin_notification::init())
    .plugin(tauri_plugin_opener::init())
    .plugin(tauri_plugin_shell::init())
    .plugin(tauri_plugin_window_state::Builder::default().with_state_flags(kept).build())
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
