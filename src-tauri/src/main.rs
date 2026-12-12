// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    #[cfg(target_os = "linux")]
    {
        // Work around a WebKitGTK 2.42+ DMABUF renderer bug that leaves the
        // window permanently grey/blank on Arch, CachyOS, Fedora, Wayland,
        // and integrated/hybrid GPU setups (especially inside AppImages) —
        // and whites out during GNOME Screenshot area selection (the
        // screencast portal cannot capture the DMABUF-backed surface).
        // Must be set before GTK/WebKit initializes; force them even if the
        // inherited environment carries a "0" from the shell/desktop.
        // Disabling compositing mode as well keeps GNOME Screenshot's
        // portal capture from whiting out the window during area selection
        // (the main window is opaque: transparent=false in tauri.conf.json).
        std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
        std::env::set_var("WEBKIT_DISABLE_COMPOSITING_MODE", "1");
    }

    teledrive_lib::run()
}
