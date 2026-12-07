//! Questlog versi Tauri.
//!
//! Semua logika aplikasi (data, reducer, sinkron event, waktu bermain) berjalan di TypeScript
//! di jendela tersembunyi "core". Bagian Rust ini hanya menyediakan hal yang butuh akses sistem:
//! jendela, tray, notifikasi Windows, hotkey global, daftar proses, autostart, dialog, dan file.

use std::{
    fs,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex,
    },
    time::Duration,
};

use base64::Engine;
use serde::{Deserialize, Serialize};
use tauri::{
    image::Image,
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, Url, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder, WindowEvent, Wry,
};
use tauri_plugin_autostart::ManagerExt as _;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tauri_plugin_opener::OpenerExt;

const DATA_FILE: &str = "questlog-data.json";
const MAIN_W: f64 = 1240.0;
const MAIN_H: f64 = 820.0;
const WIDGET_W: f64 = 300.0;
const WIDGET_H: f64 = 420.0;

struct Shared {
    data_dir: PathBuf,
    test_mode: bool,
    start_hidden: bool,
    close_to_tray: AtomicBool,
    quitting: AtomicBool,
    tray: Mutex<Option<TrayIcon>>,
    widget_item: Mutex<Option<CheckMenuItem<Wry>>>,
    hotkeys: Mutex<Hotkeys>,
}

#[derive(Default, Clone)]
struct Hotkeys {
    enabled: bool,
    main: String,
    widget: String,
}

#[derive(Serialize, Default)]
struct HotkeyStatus {
    #[serde(skip_serializing_if = "Option::is_none")]
    main: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    widget: Option<bool>,
}

#[derive(Deserialize, Serialize, Clone, Copy, Debug)]
struct Rect {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
}

fn err<E: std::fmt::Display>(e: E) -> String {
    e.to_string()
}

// ---------- Penyimpanan ----------

#[derive(Serialize)]
struct Loaded {
    main: Option<String>,
    bak: Option<String>,
}

#[tauri::command]
fn store_load(s: tauri::State<Shared>) -> Loaded {
    let file = s.data_dir.join(DATA_FILE);
    Loaded {
        main: fs::read_to_string(&file).ok(),
        bak: fs::read_to_string(file.with_extension("json.bak")).ok(),
    }
}

/// Tulis ke file sementara, simpan salinan .bak, lalu ganti (supaya file tidak rusak kalau listrik mati).
#[tauri::command]
fn store_save(s: tauri::State<Shared>, json: String) -> Result<(), String> {
    fs::create_dir_all(&s.data_dir).map_err(err)?;
    let file = s.data_dir.join(DATA_FILE);
    let tmp = file.with_extension("json.tmp");
    fs::write(&tmp, json).map_err(err)?;
    if file.exists() {
        let _ = fs::copy(&file, file.with_extension("json.bak"));
    }
    fs::rename(&tmp, &file).map_err(err)
}

fn backup_dir(s: &Shared) -> PathBuf {
    s.data_dir.join("backups")
}

fn safe_name(name: &str) -> bool {
    !name.is_empty() && name.ends_with(".json") && name.chars().all(|c| c.is_ascii_alphanumeric() || "._-".contains(c))
}

/// Tulis file backup di folder backups. Kalau `overwrite` false dan file sudah ada, tidak ditulis ulang.
#[tauri::command]
fn backup_write(s: tauri::State<Shared>, name: String, json: String, overwrite: bool) -> Result<Option<String>, String> {
    if !safe_name(&name) {
        return Err("Nama file backup tidak valid".into());
    }
    let dir = backup_dir(&s);
    fs::create_dir_all(&dir).map_err(err)?;
    let path = dir.join(&name);
    if !overwrite && path.exists() {
        return Ok(None);
    }
    fs::write(&path, json).map_err(err)?;
    Ok(Some(path.to_string_lossy().into_owned()))
}

/// Simpan hanya `keep` backup otomatis harian terakhir.
#[tauri::command]
fn backup_prune(s: tauri::State<Shared>, keep: usize) -> Result<(), String> {
    let dir = backup_dir(&s);
    let Ok(rd) = fs::read_dir(&dir) else { return Ok(()) };
    let mut autos: Vec<String> = rd
        .filter_map(|e| e.ok().map(|e| e.file_name().to_string_lossy().into_owned()))
        .filter(|n| n.starts_with("questlog-auto-") && n.ends_with(".json") && n.len() == "questlog-auto-".len() + 10 + 5)
        .collect();
    autos.sort();
    let extra = autos.len().saturating_sub(keep);
    for n in &autos[..extra] {
        let _ = fs::remove_file(dir.join(n));
    }
    Ok(())
}

#[tauri::command]
fn open_backups(app: AppHandle, s: tauri::State<Shared>) -> Result<(), String> {
    let dir = backup_dir(&s);
    fs::create_dir_all(&dir).map_err(err)?;
    app.opener().open_path(dir.to_string_lossy(), None::<&str>).map_err(err)
}

fn documents(app: &AppHandle) -> Option<PathBuf> {
    app.path().document_dir().ok()
}

#[tauri::command]
async fn export_data(app: AppHandle, json: String, default_name: String) -> Result<Option<String>, String> {
    let mut d = app
        .dialog()
        .file()
        .set_title("Ekspor data Questlog")
        .set_file_name(&default_name)
        .add_filter("Backup Questlog", &["json"]);
    if let Some(doc) = documents(&app) {
        d = d.set_directory(doc);
    }
    let Some(fp) = d.blocking_save_file() else { return Ok(None) };
    let path = fp.into_path().map_err(err)?;
    fs::write(&path, json).map_err(err)?;
    Ok(Some(path.to_string_lossy().into_owned()))
}

#[derive(Serialize)]
struct Picked {
    path: String,
    content: String,
}

#[tauri::command]
async fn import_pick(app: AppHandle) -> Result<Option<Picked>, String> {
    let mut d = app
        .dialog()
        .file()
        .set_title("Pilih file backup Questlog")
        .add_filter("Backup Questlog", &["json"]);
    if let Some(doc) = documents(&app) {
        d = d.set_directory(doc);
    }
    let Some(fp) = d.blocking_pick_file() else { return Ok(None) };
    let path = fp.into_path().map_err(err)?;
    let content = fs::read_to_string(&path).map_err(|e| format!("Gagal membaca file: {e}"))?;
    Ok(Some(Picked { path: path.to_string_lossy().into_owned(), content }))
}

// ---------- Proses & jendela (waktu bermain) ----------

#[cfg(windows)]
mod procs {
    use std::collections::HashMap;
    use windows_sys::Win32::{
        Foundation::{CloseHandle, HWND, INVALID_HANDLE_VALUE, LPARAM},
        Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED},
        System::Diagnostics::ToolHelp::{CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS},
        UI::WindowsAndMessaging::{EnumWindows, GetWindow, GetWindowTextLengthW, GetWindowTextW, GetWindowThreadProcessId, IsWindowVisible, GW_OWNER},
    };

    fn wide_to_string(w: &[u16]) -> String {
        let end = w.iter().position(|&c| c == 0).unwrap_or(w.len());
        String::from_utf16_lossy(&w[..end])
    }

    /// pid → nama file exe (huruf kecil), seperti `tasklist`.
    pub fn snapshot() -> HashMap<u32, String> {
        let mut map = HashMap::new();
        unsafe {
            let snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
            if snap == INVALID_HANDLE_VALUE {
                return map;
            }
            let mut e: PROCESSENTRY32W = std::mem::zeroed();
            e.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;
            if Process32FirstW(snap, &mut e) != 0 {
                loop {
                    map.insert(e.th32ProcessID, wide_to_string(&e.szExeFile).to_lowercase());
                    if Process32NextW(snap, &mut e) == 0 {
                        break;
                    }
                }
            }
            CloseHandle(snap);
        }
        map
    }

    unsafe extern "system" fn collect(hwnd: HWND, lparam: LPARAM) -> i32 {
        let out = &mut *(lparam as *mut Vec<(u32, String)>);
        if IsWindowVisible(hwnd) == 0 || !GetWindow(hwnd, GW_OWNER).is_null() {
            return 1;
        }
        let mut cloaked: u32 = 0;
        let ok = DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED as u32, &mut cloaked as *mut u32 as *mut _, 4);
        if ok == 0 && cloaked != 0 {
            return 1;
        }
        let len = GetWindowTextLengthW(hwnd);
        if len <= 0 {
            return 1;
        }
        let mut buf = vec![0u16; len as usize + 1];
        let n = GetWindowTextW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
        if n <= 0 {
            return 1;
        }
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, &mut pid);
        out.push((pid, String::from_utf16_lossy(&buf[..n as usize])));
        1
    }

    /// Jendela utama yang terlihat beserta nama exe-nya.
    pub fn windows() -> Vec<(String, String)> {
        let names = snapshot();
        let mut found: Vec<(u32, String)> = Vec::new();
        unsafe {
            EnumWindows(Some(collect), &mut found as *mut _ as LPARAM);
        }
        found
            .into_iter()
            .filter_map(|(pid, title)| names.get(&pid).map(|exe| (exe.clone(), title)))
            .collect()
    }
}

#[tauri::command]
async fn list_processes() -> Vec<String> {
    #[cfg(windows)]
    {
        let mut v: Vec<String> = procs::snapshot().into_values().collect();
        v.sort();
        v.dedup();
        v
    }
    #[cfg(not(windows))]
    {
        Vec::new()
    }
}

#[derive(Serialize)]
struct WinInfo {
    exe: String,
    title: String,
}

#[tauri::command]
async fn list_windows() -> Vec<WinInfo> {
    #[cfg(windows)]
    {
        procs::windows().into_iter().map(|(exe, title)| WinInfo { exe, title }).collect()
    }
    #[cfg(not(windows))]
    {
        Vec::new()
    }
}

// ---------- Notifikasi ----------

#[tauri::command]
fn notify(app: AppHandle, s: tauri::State<Shared>, title: String, body: String) -> bool {
    #[cfg(windows)]
    {
        use tauri_winrt_notification::{IconCrop, Scenario, Sound, Toast};
        let app_id = if s.test_mode || cfg!(debug_assertions) {
            Toast::POWERSHELL_APP_ID.to_string()
        } else {
            app.config().identifier.clone()
        };
        let envelope = s.data_dir.join("notif-envelope.png");
        let handle = app.clone();
        let mut toast = Toast::new(&app_id)
            .title(&title)
            .text1(&body)
            .scenario(Scenario::Reminder)
            .sound(Some(Sound::Reminder))
            .add_button("Buka Questlog", "open")
            .add_button("Nanti", "dismiss")
            .on_activated(move |action| {
                if action.as_deref() != Some("dismiss") {
                    let h = handle.clone();
                    let _ = handle.run_on_main_thread(move || show_main(&h));
                }
                Ok(())
            });
        if envelope.exists() {
            toast = toast.icon(&envelope, IconCrop::Square, "Questlog");
        }
        let ok = toast.show().is_ok();
        // handler klik harus tetap hidup selama toast tampil
        std::mem::forget(toast);
        ok
    }
    #[cfg(not(windows))]
    {
        let _ = (app, s, title, body);
        false
    }
}

fn decode_data_url(s: &str) -> Option<Vec<u8>> {
    let b64 = s.split_once(";base64,")?.1;
    base64::engine::general_purpose::STANDARD.decode(b64).ok()
}

/// Ikon tray + angka, ikon notifikasi, dan overlay di taskbar.
#[tauri::command]
fn set_badge(app: AppHandle, s: tauri::State<Shared>, count: u32, tray: String, envelope: String, overlay: Option<String>) {
    if let Some(t) = s.tray.lock().unwrap().as_ref() {
        if let Some(img) = decode_data_url(&tray).and_then(|b| Image::from_bytes(&b).ok()) {
            let _ = t.set_icon(Some(img));
        }
        let tip = if count > 0 { format!("Questlog · {count} tugas belum selesai") } else { "Questlog · semua beres!".into() };
        let _ = t.set_tooltip(Some(tip));
    }
    if let Some(bytes) = decode_data_url(&envelope) {
        let _ = fs::create_dir_all(&s.data_dir);
        let _ = fs::write(s.data_dir.join("notif-envelope.png"), bytes);
    }
    if let Some(w) = app.get_webview_window("main") {
        let img = overlay.as_deref().and_then(decode_data_url).and_then(|b| Image::from_bytes(&b).ok());
        let _ = w.set_overlay_icon(img);
    }
}

// ---------- Jendela ----------

fn guard_navigation(url: &Url) -> bool {
    // halaman aplikasi sendiri boleh; tautan https dibuka di browser
    let host = url.host_str().unwrap_or("");
    let own = url.scheme() == "tauri" || host == "tauri.localhost" || host == "localhost" || host == "ipc.localhost";
    own
}

fn open_external_url(app: &AppHandle, url: &str) {
    if url.starts_with("https://") || url == "ms-settings:notifications" {
        let _ = app.opener().open_url(url, None::<&str>);
    }
}

fn build_window(app: &AppHandle, label: &str, url: &str) -> tauri::Result<WebviewWindow> {
    let handle = app.clone();
    let handle2 = app.clone();
    WebviewWindowBuilder::new(app, label, WebviewUrl::App(url.into()))
        .title("Questlog")
        .background_color(tauri::window::Color(251, 243, 228, 255))
        .on_navigation(move |u| {
            let ok = guard_navigation(u);
            if !ok {
                open_external_url(&handle, u.as_str());
            }
            ok
        })
        .on_new_window(move |u, _| {
            open_external_url(&handle2, u.as_str());
            tauri::webview::NewWindowResponse::Deny
        })
        .decorations(false)
        .visible(false)
        .build()
}

fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        return;
    }
    let Ok(w) = build_window(app, "main", "index.html") else { return };
    let _ = w.set_size(tauri::LogicalSize::new(MAIN_W, MAIN_H));
    let _ = w.set_min_size(Some(tauri::LogicalSize::new(960.0, 640.0)));
    let _ = w.center();
    let _ = w.show();
    let _ = w.set_focus();
}

fn toggle_main_inner(app: &AppHandle) {
    match app.get_webview_window("main") {
        Some(w) if w.is_visible().unwrap_or(false) && w.is_focused().unwrap_or(false) => {
            let _ = w.close();
        }
        _ => show_main(app),
    }
}

// Catatan: perintah yang membuat jendela harus async, kalau tidak Windows bisa macet (deadlock).
#[tauri::command]
async fn show_main_cmd(app: AppHandle) {
    show_main(&app);
}

#[tauri::command]
async fn core_started(app: AppHandle) {
    if !app.state::<Shared>().start_hidden {
        show_main(&app);
    }
}

#[tauri::command]
fn set_flags(s: tauri::State<Shared>, close_to_tray: bool) {
    s.close_to_tray.store(close_to_tray, Ordering::SeqCst);
}

/// Posisi widget: pakai posisi tersimpan kalau masih kelihatan di salah satu layar, kalau tidak pojok kanan atas.
fn widget_bounds(app: &AppHandle, saved: Option<Rect>) -> (PhysicalPosition<i32>, PhysicalSize<u32>) {
    let monitors = app.available_monitors().unwrap_or_default();
    if let Some(b) = saved {
        for m in &monitors {
            let sf = m.scale_factor();
            let wa = m.work_area();
            let (x, y, w, h) = (wa.position.x as f64 / sf, wa.position.y as f64 / sf, wa.size.width as f64 / sf, wa.size.height as f64 / sf);
            let visible = b.x < x + w - 60.0 && b.x + b.width > x + 60.0 && b.y > y - 20.0 && b.y < y + h - 60.0;
            if visible {
                return (
                    PhysicalPosition::new((b.x * sf).round() as i32, (b.y * sf).round() as i32),
                    PhysicalSize::new((b.width * sf).round() as u32, (b.height * sf).round() as u32),
                );
            }
        }
    }
    let primary = app.primary_monitor().ok().flatten().or_else(|| monitors.into_iter().next());
    match primary {
        Some(m) => {
            let sf = m.scale_factor();
            let wa = m.work_area();
            let w = (WIDGET_W * sf) as i32;
            (
                PhysicalPosition::new(wa.position.x + wa.size.width as i32 - w - (16.0 * sf) as i32, wa.position.y + (64.0 * sf) as i32),
                PhysicalSize::new(w as u32, (WIDGET_H * sf) as u32),
            )
        }
        None => (PhysicalPosition::new(100, 100), PhysicalSize::new(WIDGET_W as u32, WIDGET_H as u32)),
    }
}

#[tauri::command]
async fn widget_set(app: AppHandle, open: bool, bounds: Option<Rect>) -> Result<(), String> {
    let existing = app.get_webview_window("widget");
    if open {
        match existing {
            Some(w) => {
                let _ = w.show();
            }
            None => {
                let (pos, size) = widget_bounds(&app, bounds);
                let handle = app.clone();
                let handle2 = app.clone();
                let w = WebviewWindowBuilder::new(&app, "widget", WebviewUrl::App("index.html#widget".into()))
                    .title("Questlog Mini")
                    .background_color(tauri::window::Color(251, 243, 228, 255))
                    .on_navigation(move |u| {
                        let ok = guard_navigation(u);
                        if !ok {
                            open_external_url(&handle, u.as_str());
                        }
                        ok
                    })
                    .on_new_window(move |u, _| {
                        open_external_url(&handle2, u.as_str());
                        tauri::webview::NewWindowResponse::Deny
                    })
                    .decorations(false)
                    .always_on_top(true)
                    .skip_taskbar(true)
                    .minimizable(false)
                    .maximizable(false)
                    .resizable(true)
                    .min_inner_size(240.0, 160.0)
                    .max_inner_size(560.0, 2000.0)
                    .focused(false) // jangan curi fokus dari game
                    .visible(false)
                    .build()
                    .map_err(err)?;
                let _ = w.set_position(pos);
                let _ = w.set_size(size);
                let _ = w.show();
                let core = app.clone();
                let win = w.clone();
                w.on_window_event(move |e| match e {
                    WindowEvent::Moved(_) | WindowEvent::Resized(_) => {
                        let sf = win.scale_factor().unwrap_or(1.0);
                        if let (Ok(p), Ok(sz)) = (win.outer_position(), win.outer_size()) {
                            let r = Rect { x: p.x as f64 / sf, y: p.y as f64 / sf, width: sz.width as f64 / sf, height: sz.height as f64 / sf };
                            let _ = core.emit_to("core", "widget:bounds", r);
                        }
                    }
                    WindowEvent::Destroyed => {
                        let _ = core.emit_to("core", "widget:closed", ());
                        set_widget_check(&core, false);
                    }
                    _ => {}
                });
            }
        }
    } else if let Some(w) = existing {
        let _ = w.destroy();
    }
    set_widget_check(&app, open);
    Ok(())
}

fn set_widget_check(app: &AppHandle, on: bool) {
    if let Some(item) = app.state::<Shared>().widget_item.lock().unwrap().as_ref() {
        let _ = item.set_checked(on);
    }
}

// ---------- Hotkey global ----------

fn register_hotkeys(app: &AppHandle) -> HotkeyStatus {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    let hk = app.state::<Shared>().hotkeys.lock().unwrap().clone();
    let mut st = HotkeyStatus::default();
    if !hk.enabled {
        return st;
    }
    if !hk.main.is_empty() {
        st.main = Some(
            gs.on_shortcut(hk.main.as_str(), |app, _sc, ev| {
                if ev.state() == ShortcutState::Pressed {
                    toggle_main_inner(app);
                }
            })
            .is_ok(),
        );
    }
    if !hk.widget.is_empty() {
        st.widget = Some(
            gs.on_shortcut(hk.widget.as_str(), |app, _sc, ev| {
                if ev.state() == ShortcutState::Pressed {
                    let _ = app.emit_to("core", "hotkey:widget", ());
                }
            })
            .is_ok(),
        );
    }
    st
}

#[tauri::command]
fn hotkeys_set(app: AppHandle, s: tauri::State<Shared>, enabled: bool, main: String, widget: String) -> HotkeyStatus {
    *s.hotkeys.lock().unwrap() = Hotkeys { enabled, main, widget };
    register_hotkeys(&app)
}

/// Saat user merekam kombinasi baru, hotkey lama dimatikan dulu supaya tidak terpicu.
#[tauri::command]
fn hotkeys_pause(app: AppHandle, paused: bool) -> HotkeyStatus {
    if paused {
        let _ = app.global_shortcut().unregister_all();
        HotkeyStatus::default()
    } else {
        register_hotkeys(&app)
    }
}

// ---------- Lain-lain ----------

#[tauri::command]
fn set_autostart(app: AppHandle, s: tauri::State<Shared>, enabled: bool) {
    // versi dev dan sesi uji coba tidak didaftarkan ke startup Windows
    if s.test_mode || cfg!(debug_assertions) {
        return;
    }
    let m = app.autolaunch();
    let _ = if enabled { m.enable() } else { m.disable() };
}

#[tauri::command]
fn open_external(app: AppHandle, url: String) {
    open_external_url(&app, &url);
}

#[tauri::command]
fn app_exit(app: AppHandle) {
    app.exit(0);
}

/// Minta core menyimpan data dulu, lalu keluar. Kalau core tidak menjawab, keluar paksa setelah 4 detik.
fn request_quit(app: &AppHandle) {
    let s = app.state::<Shared>();
    if s.quitting.swap(true, Ordering::SeqCst) {
        return;
    }
    let _ = app.emit_to("core", "app:quit", ());
    let h = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(4));
        h.exit(0);
    });
}

fn create_tray(app: &AppHandle) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Buka Questlog", true, None::<&str>)?;
    let widget = CheckMenuItem::with_id(app, "widget", "Widget mini", true, false, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, "quit", "Keluar", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &widget, &sep, &quit])?;
    let mut b = TrayIconBuilder::with_id("main")
        .tooltip("Questlog")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, e| match e.id().as_ref() {
            "open" => show_main(app),
            "widget" => {
                let _ = app.emit_to("core", "tray:widget", ());
            }
            "quit" => request_quit(app),
            _ => {}
        })
        .on_tray_icon_event(|tray, e| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
                show_main(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        b = b.icon(icon.clone());
    }
    let tray = b.build(app)?;
    let s = app.state::<Shared>();
    *s.tray.lock().unwrap() = Some(tray);
    *s.widget_item.lock().unwrap() = Some(widget);
    Ok(())
}

/// Data versi Electron (kalau ada) disalin sekali saat pertama kali membuka versi Tauri.
fn migrate_from_electron(app: &AppHandle, data_dir: &Path) {
    let target = data_dir.join(DATA_FILE);
    if target.exists() {
        return;
    }
    let Ok(roaming) = app.path().config_dir() else { return };
    let old = roaming.join("Questlog").join(DATA_FILE);
    if old.exists() {
        let _ = fs::create_dir_all(data_dir);
        let _ = fs::copy(old, target);
    }
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_main(app)))
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_autostart::Builder::new().arg("--hidden").build())
        .setup(|app| {
            let handle = app.handle().clone();
            let test_dir = std::env::var("QUESTLOG_USERDATA").ok().filter(|v| !v.is_empty());
            let data_dir = match &test_dir {
                Some(d) => PathBuf::from(d),
                None => app.path().app_data_dir()?,
            };
            if test_dir.is_none() {
                migrate_from_electron(&handle, &data_dir);
            }
            app.manage(Shared {
                data_dir,
                test_mode: test_dir.is_some(),
                start_hidden: std::env::args().any(|a| a == "--hidden"),
                close_to_tray: AtomicBool::new(true),
                quitting: AtomicBool::new(false),
                tray: Mutex::new(None),
                widget_item: Mutex::new(None),
                hotkeys: Mutex::new(Hotkeys::default()),
            });
            create_tray(&handle)?;

            // jendela "core" tersembunyi: tempat semua logika aplikasi berjalan
            WebviewWindowBuilder::new(app, "core", WebviewUrl::App("core.html".into()))
                .title("Questlog Core")
                .visible(std::env::var("QUESTLOG_SHOW_CORE").is_ok()) // untuk debug
                .skip_taskbar(true)
                .build()?;

            // detak 30 detik untuk core (timer JS di jendela tersembunyi bisa diperlambat browser)
            let h = handle.clone();
            std::thread::spawn(move || loop {
                std::thread::sleep(Duration::from_secs(30));
                let _ = h.emit_to("core", "tick", ());
            });
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() != "main" {
                return;
            }
            if let WindowEvent::CloseRequested { api, .. } = event {
                let app = window.app_handle();
                let s = app.state::<Shared>();
                if s.quitting.load(Ordering::SeqCst) {
                    return;
                }
                if !s.close_to_tray.load(Ordering::SeqCst) {
                    api.prevent_close();
                    request_quit(app);
                }
                // kalau ke tray: jendela benar-benar ditutup supaya RAM lega; dibuat lagi saat dibuka
            }
        })
        .invoke_handler(tauri::generate_handler![
            store_load,
            store_save,
            backup_write,
            backup_prune,
            open_backups,
            export_data,
            import_pick,
            list_processes,
            list_windows,
            notify,
            set_badge,
            show_main_cmd,
            core_started,
            set_flags,
            widget_set,
            hotkeys_set,
            hotkeys_pause,
            set_autostart,
            open_external,
            app_exit
        ])
        .build(tauri::generate_context!())
        .expect("gagal memulai Questlog")
        .run(|_app, event| {
            // core tetap hidup walau semua jendela yang terlihat ditutup
            if let tauri::RunEvent::ExitRequested { api, code, .. } = event {
                if code.is_none() {
                    api.prevent_exit();
                }
            }
        });
}
