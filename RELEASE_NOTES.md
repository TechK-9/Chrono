# Chrono v1.0.0 — 时序 · 本地提醒终端（首个正式版）

我们很高兴发布 **Chrono v1.0.0**！这是 Chrono 的第一个正式版本（1.0.0 里程碑）。

Chrono 是一款基于 **Tauri 2 + Rust** 构建的本地桌面提醒工具：深空青 HUD 视觉界面、毫秒级本地调度（触发精度到秒）、无网络依赖、数据完全保存在本机。从早期原型一路走来，我们重构了整体界面、加入了无截止日期长期提醒、多等级提醒配色、倒计时小窗和中英双语，并将它打磨为稳定可用的正式版。

---

## 📦 下载与安装

请在下方 **Assets** 中按你的系统下载：

### Windows（Windows 10 / 11，64 位）
- 下载 **`Chrono_1.0.0_x64-setup.exe`**（NSIS 安装程序），双击按向导安装即可。
- 运行依赖 **WebView2 运行时**：Windows 10/11 通常已预装；若系统提示缺少 WebView2，安装包会自动联网拉取或可从微软官网安装 Evergreen 运行时。
- **关于 SmartScreen 提示**：本版本安装包未购买商业代码签名证书，首次运行时 Windows SmartScreen 可能提示「Windows 已保护你的电脑」——点击 **「更多信息」→「仍要运行」** 即可正常安装使用。

### Linux（x86_64）
- **Debian / Ubuntu 系**：下载 `Chrono_1.0.0_amd64.deb`，执行：
  ```bash
  sudo apt install ./Chrono_1.0.0_amd64.deb
  ```
- **Fedora / RHEL / openSUSE 系**：下载 `Chrono-1.0.0-1.x86_64.rpm`，使用系统包管理器安装。
- 运行依赖：系统需具备 `WebKitGTK 4.1` 与 `libayatana-appindicator3`（Ubuntu 24.04+ 可直接通过上述 `apt install` 自动补齐依赖）。

---

## ✨ 本版本亮点

### 1. 全新重构的侧边栏 HUD 界面
- 深空蓝黑 + 青色发光的原版 HUD 视觉语言，Orbitron 数字字体、切角面板与圆润内部控件结合。
- 左侧导航集成 **全部提醒 / 今天 / 即将触发** 视图筛选，以及 **标签筛选** 与 **侧栏直接新建标签**（实时数量统计）。
- 顶部「下一次触发」横幅实时滚动倒计时；底部 **快速添加栏** 输入名称回车即可创建，也可一键展开详细配置。

### 2. 更自由的任务规则
- **无截止日期（长期有效）**：喝水、站立拉伸等长期习惯无需设置到期日，勾选「无截止日期」即可永久循环执行；也可按需设置截止日期。
- **6 种重复模式**：一次性、每天、每周（自选星期）、每月、固定间隔、时段内重复，时间精确到 **秒**。
- **三级重要程度**：普通 / 重要 / 非常重要（文字分段按钮选择）。到点提醒弹窗与倒计时卡片自动切换 **蓝 / 黄 / 红** 配色。
- 列表卡片支持 **一键暂停/恢复**、**⋯ 更多操作菜单**（编辑、倒计时、暂停、删除）。

### 3. 独立提醒弹窗与倒计时窗口
- 到点弹出独立置顶提醒窗口（无边框 HUD 卡片），支持 **稍后 5/10/30 分钟** 或 **完成确认**；多条提醒自动排队与错位排布。
- 每个任务可单独开启「**显示倒计时**」并选择 **最大单位（月 / 天 / 小时 / 分钟）**。
- 支持从任务卡片 **单独打开该任务的横向圆角倒计时小窗**，小窗可直接拖动位置、置顶常驻。

### 4. 简体中文 / English 一键切换
- 侧边栏「设置」中提供 **简体中文** 与 **English** 语言选项，切换即时生效并自动记忆。
- 主界面、编辑弹窗、菜单提示、**独立提醒弹窗** 与 **倒计时窗口** 全链路跟随切换（已打开的弹窗也会实时刷新）。

### 5. 桌面常驻与数据安全
- **系统托盘常驻**：托盘左键唤出主窗口，托盘菜单可打开倒计时、切换开机自启或退出。
- 关闭主窗口时弹出确认选择（隐藏到托盘继续提醒 / 退出程序）；隐藏后任务栏与 Dock 图标不占位（Linux 下自动隐藏 Dock 图标）。
- **开机自启**：支持 Linux（XDG autostart）与 Windows（注册表 Run 项）开机自启开关，自启时静默驻留托盘。
- **单实例运行**：重复启动只唤起已有窗口，不会多开。
- 数据本地原子写入保存，支持 **导出 / 导入 JSON** 备份迁移。

---

## ⌨️ 快捷键

- 提醒弹窗中：**`Enter`** 完成确认 · **`S`** 稍后 10 分钟 · **`Esc`** 完成并关闭
- 编辑 / 设置弹窗中：**`Esc`** 关闭当前弹窗

## 📁 数据存储位置

- Linux：`~/.config/<应用配置目录>/reminders.json`（随系统标准配置目录解析）
- Windows：`%APPDATA%\app.chrono.desktop\reminders.json`
- 建议通过「设置 → 数据备份 → 导出 JSON」定期备份任务数据。

---

## English Summary

**Chrono v1.0.0** is the first stable release of Chrono — a local-first desktop reminder built with **Tauri 2 + Rust** and a sci-fi HUD interface.

**Highlights**
- **Sidebar workspace UI**: filter by *All / Today / Upcoming*, filter & create tags, quick-add bar, and a live "Next trigger" banner.
- **Flexible schedules**: one-time, daily, weekly, monthly, fixed interval, and time-window repeats with second-level precision — plus optional **"No due date"** for long-running habits like water reminders.
- **3 priority levels**: Normal (cyan/blue), Important (yellow) and Critical (red) — color-coded reminder popups and countdown cards.
- **Standalone windows**: always-on-top alert popup with Snooze (5/10/30 min) / Done, plus rounded horizontal **countdown widgets** (per-task or combined) with selectable max unit (month/day/hour/minute).
- **Bilingual UI**: switch between **简体中文** and **English** in Settings — applies across main UI, alert popups and countdown windows, and persists across restarts.
- **Desktop-native**: system tray, single-instance, autostart on boot (Windows registry / Linux XDG), and JSON import/export backup.

**Downloads**
- Windows 10/11 (x64): `Chrono_1.0.0_x64-setup.exe` (NSIS installer; unsigned — choose *More info → Run anyway* if SmartScreen prompts).
- Linux x64: `.deb` for Debian/Ubuntu, `.rpm` for Fedora/RHEL/openSUSE.

---

*感谢使用 Chrono，让时间有序发生。* 🕒
