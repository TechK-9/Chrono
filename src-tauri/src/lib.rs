use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde_json::{json, Value};
use tauri::menu::{CheckMenuItem, Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager, WebviewUrl, WebviewWindowBuilder};

/// 到期事件名：Rust 调度线程 → 前端提醒浮层
const EVENT_DUE: &str = "chrono://due";

/// 只允许触发这个时间窗内的到期项，避免长时间未打开时一次性刷出历史提醒
const STALE_MS: i64 = 90_000;

struct Store {
    path: PathBuf,
    items: Mutex<Vec<Value>>,
    /// 记录每个提醒上一次已触发的时间戳，防止同一时刻重复发送事件
    fired: Mutex<HashMap<String, i64>>,
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

/// 兼容 JS 侧数字可能序列化为整数或浮点
fn ts(value: &Value, key: &str) -> Option<i64> {
    let v = value.get(key)?;
    v.as_i64().or_else(|| v.as_f64().map(|f| f as i64))
}

fn read_items(path: &Path) -> Result<Option<Vec<Value>>, String> {
    match fs::read_to_string(path) {
        Ok(text) => {
            let data: Value =
                serde_json::from_str(&text).map_err(|e| format!("数据文件解析失败：{e}"))?;
            let list = match data {
                Value::Array(list) => list,
                Value::Object(mut map) => match map.remove("reminders") {
                    Some(Value::Array(list)) => list,
                    _ => return Err("数据文件缺少 reminders 数组".into()),
                },
                _ => return Err("数据文件格式不正确".into()),
            };
            Ok(Some(list))
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(format!("读取数据文件失败：{e}")),
    }
}

fn write_items(path: &Path, items: &[Value]) -> Result<(), String> {
    let payload = json!({
        "app": "chrono",
        "version": 2,
        "reminders": items,
    });
    let text = serde_json::to_string_pretty(&payload).map_err(|e| e.to_string())?;

    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| format!("创建数据目录失败：{e}"))?;
    }

    // 先写临时文件再改名，避免写入中断损坏原数据
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, text).map_err(|e| format!("写入数据失败：{e}"))?;
    fs::rename(&tmp, path).map_err(|e| format!("保存数据失败：{e}"))?;
    Ok(())
}

/// 读取全部提醒；首次启动（文件不存在）返回 None，交给前端迁移 localStorage
#[tauri::command]
fn load_reminders(state: tauri::State<'_, Store>) -> Result<Option<Vec<Value>>, String> {
    let list = read_items(&state.path)?;
    if let Some(items) = &list {
        *state.items.lock().unwrap() = items.clone();
    }
    Ok(list)
}

/// 保存全部提醒（原子落盘），并同步内存中的调度数据
#[tauri::command]
fn save_reminders(state: tauri::State<'_, Store>, reminders: Vec<Value>) -> Result<(), String> {
    write_items(&state.path, &reminders)?;
    *state.items.lock().unwrap() = reminders.clone();

    // 清理已删除提醒的触发记录
    let ids: Vec<String> = reminders
        .iter()
        .filter_map(|r| r.get("id").and_then(Value::as_str).map(str::to_string))
        .collect();
    let mut fired = state.fired.lock().unwrap();
    fired.retain(|id, _| ids.iter().any(|x| x == id));
    Ok(())
}

/// 同一提醒复用同一个弹窗标签
fn alert_label(id: &str) -> String {
    let safe: String = id
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '-' })
        .collect();
    format!("alert-{safe}")
}

/// 创建（或复用）独立提醒窗口，数据通过初始化脚本注入页面
fn show_alert(app: &tauri::AppHandle, reminder: &Value) {
    let id = reminder.get("id").and_then(Value::as_str).unwrap_or("preview");
    let label = alert_label(id);

    if let Some(win) = app.get_webview_window(&label) {
        let _ = win.emit("chrono://alert-update", reminder.clone());
        let _ = win.show();
        let _ = win.set_focus();
        return;
    }

    let app = app.clone();
    let payload = reminder.clone();
    // 多条提醒同时到点时，按已开的弹窗数量做偏移，避免完全重叠
    let cascade = app
        .webview_windows()
        .keys()
        .filter(|key| key.starts_with("alert-"))
        .count() as i32;

    let _ = app.clone().run_on_main_thread(move || {
        let script = match serde_json::to_string(&payload) {
            Ok(text) => format!("window.__CHRONO_ALERT__ = {text};"),
            Err(_) => "window.__CHRONO_ALERT__ = null;".into(),
        };

        let builder = WebviewWindowBuilder::new(&app, &label, WebviewUrl::App("alert.html".into()))
            .title("Chrono 提醒")
            .inner_size(480.0, 400.0)
            .resizable(false)
            .decorations(false)
            .always_on_top(true)
            .skip_taskbar(true)
            .focused(true)
            .center()
            .initialization_script(&script);

        match builder.build() {
            Ok(win) => {
                if cascade > 0 {
                    if let Ok(pos) = win.outer_position() {
                        let _ = win.set_position(tauri::PhysicalPosition::new(
                            pos.x + 26 * cascade,
                            pos.y + 26 * cascade,
                        ));
                    }
                }
            }
            Err(err) => eprintln!("[chrono] 创建提醒窗口失败：{err}"),
        }
    });
}

fn start_scheduler(app: tauri::AppHandle) {
    thread::spawn(move || loop {
        thread::sleep(Duration::from_millis(1000));

        let now = now_ms();
        let mut due: Vec<Value> = Vec::new();

        {
            let state = app.state::<Store>();
            let items = state.items.lock().unwrap();
            let mut fired = state.fired.lock().unwrap();

            for item in items.iter() {
                let enabled = item.get("enabled").and_then(Value::as_bool).unwrap_or(true);
                if !enabled {
                    continue;
                }

                let paused_until = ts(item, "pausedUntil").unwrap_or(0);
                if paused_until > now {
                    continue;
                }

                let next_at = match ts(item, "nextAt") {
                    Some(t) => t,
                    None => continue,
                };
                if next_at > now || next_at < now - STALE_MS {
                    continue;
                }

                let id = match item.get("id").and_then(Value::as_str) {
                    Some(id) if !id.is_empty() => id.to_string(),
                    _ => continue,
                };

                if fired.get(&id).copied() == Some(next_at) {
                    continue;
                }
                fired.insert(id, next_at);
                due.push(item.clone());
            }
        }

        for item in due {
            // 主窗口只做状态推进，弹窗由独立提醒窗口展示
            let _ = app.emit_to("main", EVENT_DUE, item.clone());
            show_alert(&app, &item);
        }
    });
}

/// 按已开启倒计时的任务数计算窗口宽度（与前端规则一致）
fn countdown_window_width(app: &tauri::AppHandle) -> f64 {
    let store = app.state::<Store>();
    let items = store.items.lock().map(|g| g.clone()).unwrap_or_default();
    let count = items
        .iter()
        .filter(|r| r.get("countdown").and_then(|v| v.as_bool()) == Some(true))
        .count();
    if count == 0 {
        320.0
    } else {
        let visible = count.min(3) as f64;
        visible * 236.0 + (visible - 1.0) * 8.0 + 38.0
    }
}

/// 打开或聚焦指定标签的倒计时窗口
fn show_countdown_window(app: &tauri::AppHandle, label: &str, width: f64) {
    if let Some(win) = app.get_webview_window(label) {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
        return;
    }

    let app = app.clone();
    let label = label.to_string();
    let _ = app.clone().run_on_main_thread(move || {
        let builder =
            WebviewWindowBuilder::new(&app, &label, WebviewUrl::App("countdown.html".into()))
                .title("Chrono 倒计时")
                .inner_size(width, 132.0)
                .resizable(true)
                .decorations(false)
                .transparent(true)
                .always_on_top(true)
                .skip_taskbar(true)
                .focused(true)
                .center();

        if let Err(err) = builder.build() {
            eprintln!("[chrono] 创建倒计时窗口失败：{err}");
        }
    });
}

/// 聚合倒计时窗口：显示所有开启倒计时的任务
#[tauri::command]
fn open_countdown(app: tauri::AppHandle) {
    let width = countdown_window_width(&app);
    show_countdown_window(&app, "countdown", width);
}

/// 单个任务独立的倒计时窗口
#[tauri::command]
fn open_task_countdown(app: tauri::AppHandle, id: String) {
    let safe: String = id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .take(40)
        .collect();
    if safe.is_empty() {
        return;
    }
    show_countdown_window(&app, &format!("countdown-{safe}"), 274.0);
}

/// 按任务数量调整聚合倒计时窗口宽度（单任务窗口固定宽度）
#[tauri::command]
fn set_countdown_size(app: tauri::AppHandle, width: f64, height: f64) {
    if let Some(win) = app.get_webview_window("countdown") {
        let w = width.clamp(180.0, 1200.0);
        let h = height.clamp(96.0, 400.0);
        let _ = win.set_size(tauri::LogicalSize::new(w, h));
    }
}

/// 关闭当前倒计时窗口
#[tauri::command]
fn close_countdown_window(window: tauri::WebviewWindow) {
    let _ = window.close();
}

/// 打开一条测试提醒窗口（不写入数据）
#[tauri::command]
fn preview_alert(app: tauri::AppHandle) {
    let sample = json!({
        "id": "__preview__",
        "title": "测试提醒",
        "tag": "系统",
        "kind": "daily",
        "time": "09:00",
        "enabled": true,
    });
    show_alert(&app, &sample);
}

/// 弹窗操作回传：通知主窗口更新调度并关闭弹窗
#[tauri::command]
fn resolve_alert(app: tauri::AppHandle, id: String, action: String, minutes: Option<u32>) {
    if id != "__preview__" {
        let _ = app.emit_to(
            "main",
            "chrono://resolved",
            json!({ "id": id, "action": action, "minutes": minutes }),
        );
    }
    if let Some(win) = app.get_webview_window(&alert_label(&id)) {
        let _ = win.close();
    }
}

/// 关闭确认框是否已弹出，避免重复触发
static CLOSE_PROMPT: AtomicBool = AtomicBool::new(false);

/// 确认框打开期间让提醒窗口降层，避免置顶弹窗遮住确认框
fn lower_alert_windows(app: &tauri::AppHandle) {
    for (label, win) in app.webview_windows() {
        if label.starts_with("alert-") {
            let _ = win.set_always_on_top(false);
        }
    }
}

fn restore_alert_windows(app: &tauri::AppHandle) {
    for (label, win) in app.webview_windows() {
        if label.starts_with("alert-") {
            let _ = win.set_always_on_top(true);
        }
    }
}

/// 打开（或聚焦）自定义的关闭确认窗口
fn show_close_confirm(app: &tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("confirm") {
        let _ = win.show();
        let _ = win.set_focus();
        return;
    }

    lower_alert_windows(app);
    let app = app.clone();
    let _ = app.clone().run_on_main_thread(move || {
        let builder = WebviewWindowBuilder::new(
            &app,
            "confirm",
            WebviewUrl::App("confirm.html".into()),
        )
        .title("关闭 Chrono")
        .inner_size(440.0, 300.0)
        .resizable(false)
        .decorations(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .focused(true)
        .center();

        if let Err(err) = builder.build() {
            eprintln!("[chrono] 创建关闭确认窗口失败：{err}");
            restore_alert_windows(&app);
            CLOSE_PROMPT.store(false, Ordering::SeqCst);
        }
    });
}

/// 关闭确认：cancel / minimize / exit
#[tauri::command]
fn close_choice(app: tauri::AppHandle, choice: String) {
    if let Some(win) = app.get_webview_window("confirm") {
        let _ = win.close();
    }
    CLOSE_PROMPT.store(false, Ordering::SeqCst);

    match choice.as_str() {
        "exit" => app.exit(0),
        "minimize" => {
            restore_alert_windows(&app);
            // 隐藏到托盘而不是最小化：窗口不再出现在 Dock/任务栏
            if let Some(main) = app.get_webview_window("main") {
                let _ = main.hide();
            }
        }
        _ => restore_alert_windows(&app),
    }
}

/// 显示并聚焦主窗口（托盘 / 二次启动共用）
fn show_main(app: &tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
}

fn autostart_state(app: &tauri::AppHandle) -> bool {
    let Ok(dir) = app.path().app_config_dir() else {
        return false;
    };
    match fs::read_to_string(dir.join("autostart")) {
        Ok(value) => value.trim() != "off",
        Err(_) => true,
    }
}

/// 写入/移除自启项，并把开关状态记在配置目录
fn apply_autostart(app: &tauri::AppHandle, enabled: bool) {
    if let Ok(dir) = app.path().app_config_dir() {
        let _ = fs::create_dir_all(&dir);
        let _ = fs::write(dir.join("autostart"), if enabled { "on" } else { "off" });
    }

    apply_autostart_platform(enabled);
}

#[cfg(target_os = "linux")]
fn apply_autostart_platform(enabled: bool) {
    let Some(base) = std::env::var_os("XDG_CONFIG_HOME")
        .map(PathBuf::from)
        .or_else(|| std::env::var_os("HOME").map(|home| PathBuf::from(home).join(".config")))
    else {
        return;
    };
    let file = base.join("autostart").join("chrono.desktop");

    if enabled {
        let exe = std::env::current_exe().unwrap_or_default();
        let body = format!(
            "[Desktop Entry]\nType=Application\nName=Chrono\nComment=本地提醒终端\nExec=\"{}\" --hidden\nIcon=Chrono\nTerminal=false\nX-GNOME-Autostart-enabled=true\n",
            exe.display()
        );
        if let Some(parent) = file.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let _ = fs::write(&file, body);
    } else {
        let _ = fs::remove_file(&file);
    }
}

#[cfg(target_os = "windows")]
fn apply_autostart_platform(enabled: bool) {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    const RUN_KEY: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";

    if enabled {
        let exe = std::env::current_exe().unwrap_or_default();
        let value = format!("\"{}\" --hidden", exe.display());
        let _ = Command::new("reg")
            .args(["add", RUN_KEY, "/v", "Chrono", "/t", "REG_SZ", "/d", &value, "/f"])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
    } else {
        let _ = Command::new("reg")
            .args(["delete", RUN_KEY, "/v", "Chrono", "/f"])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
    }
}

#[cfg(not(any(target_os = "linux", target_os = "windows")))]
fn apply_autostart_platform(_enabled: bool) {}

/// 开机自启开关：读取当前状态
#[tauri::command]
fn get_autostart(app: tauri::AppHandle) -> bool {
    autostart_state(&app)
}

/// 开机自启开关：写入并通知前端同步
#[tauri::command]
fn set_autostart(app: tauri::AppHandle, enabled: bool) {
    apply_autostart(&app, enabled);
    let _ = app.emit("chrono://autostart", enabled);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main(app);
        }))
        .invoke_handler(tauri::generate_handler![
            load_reminders,
            save_reminders,
            preview_alert,
            resolve_alert,
            open_countdown,
            open_task_countdown,
            close_countdown_window,
            set_countdown_size,
            close_choice,
            get_autostart,
            set_autostart
        ])
        .on_window_event(|window, event| {
            if window.label() == "confirm" {
                if let tauri::WindowEvent::Destroyed = event {
                    CLOSE_PROMPT.store(false, Ordering::SeqCst);
                    restore_alert_windows(window.app_handle());
                }
                return;
            }
            if window.label() != "main" {
                return;
            }
            let tauri::WindowEvent::CloseRequested { api, .. } = event else {
                return;
            };
            // 关闭主窗口不直接退出，先询问：最小化继续提醒 / 退出主程序
            api.prevent_close();
            if CLOSE_PROMPT.swap(true, Ordering::SeqCst) {
                if let Some(win) = window.app_handle().get_webview_window("confirm") {
                    let _ = win.set_focus();
                }
                return;
            }
            show_close_confirm(window.app_handle());
        })
        .setup(|app| {
            let dir = app.path().app_config_dir()?;
            fs::create_dir_all(&dir)?;
            let path = dir.join("reminders.json");
            let items = match read_items(&path) {
                Ok(Some(list)) => list,
                Ok(None) => Vec::new(),
                Err(err) => {
                    eprintln!("[chrono] {err}");
                    Vec::new()
                }
            };

            app.manage(Store {
                path,
                items: Mutex::new(items),
                fired: Mutex::new(HashMap::new()),
            });

            start_scheduler(app.handle().clone());

            let handle = app.handle();

            // 发布版才写入自启项，避免把调试二进制写进登录启动
            if cfg!(not(debug_assertions)) {
                apply_autostart(handle, autostart_state(handle));
            }

            let show_item = MenuItem::with_id(handle, "show", "打开 Chrono", true, None::<&str>)?;
            let countdown_item =
                MenuItem::with_id(handle, "countdown", "倒计时窗口", true, None::<&str>)?;
            let autostart_item = CheckMenuItem::with_id(
                handle,
                "autostart",
                "开机自启",
                true,
                autostart_state(handle),
                None::<&str>,
            )?;
            let quit_item = MenuItem::with_id(handle, "quit", "退出 Chrono", true, None::<&str>)?;
            let menu = Menu::with_items(
                handle,
                &[&show_item, &countdown_item, &autostart_item, &quit_item],
            )?;

            let autostart_ref = autostart_item.clone();
            let mut tray = TrayIconBuilder::with_id("chrono-tray")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(move |app, event| match event.id.as_ref() {
                    "show" => show_main(app),
                    "countdown" => open_countdown(app.clone()),
                    "autostart" => {
                        let next = !autostart_state(app);
                        apply_autostart(app, next);
                        let _ = autostart_ref.set_checked(next);
                        let _ = app.emit("chrono://autostart", next);
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main(tray.app_handle());
                    }
                });
            if let Some(icon) = handle.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(handle)?;

            // 登录自启时先隐藏主窗口，只留托盘
            if std::env::args().any(|arg| arg == "--hidden") {
                if let Some(win) = handle.get_webview_window("main") {
                    let _ = win.hide();
                }
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Chrono 启动失败");
}
