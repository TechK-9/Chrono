// 发布版本不弹出 Windows 控制台
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

/// Linux 下部分显卡驱动（Wayland + AMD/Mesa 等）配合 WebKitGTK 的
/// DMA-BUF 渲染器会出现白屏/黑块。在 WebKit 初始化前关闭该渲染器，
/// 退回普通合成路径。用户已手动设置同名变量时不覆盖。
#[cfg(target_os = "linux")]
fn configure_webkit() {
    use std::env;

    if env::var("WEBKIT_DISABLE_DMABUF_RENDERER").is_err() {
        env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
    }
}

fn main() {
    #[cfg(target_os = "linux")]
    configure_webkit();

    chrono_lib::run()
}
