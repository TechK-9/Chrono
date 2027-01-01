# Chrono · 时序提醒终端

一个基于 **Tauri 2 + Rust** 构建的本地优先桌面提醒应用。界面采用深空青 HUD 视觉风格，支持 **简体中文 / English** 双语、无截止日期长期提醒、三级重要度提醒与独立倒计时窗口。所有数据保存在本机，不依赖网络。

![Release](https://img.shields.io/badge/release-v1.0.0-2ff3ff)
![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20Linux-blue)
![Stack](https://img.shields.io/badge/stack-Tauri%202%20%2B%20Rust-orange)

![Chrono 主界面](docs/screenshots/main-zh.png)

以下为 **v1.0.0** 的完整说明，包含下载安装、功能亮点、适用场景与快捷键。本地开发与自动构建说明见文末。

<!-- RELEASE_BODY_START -->
## 下载安装

请在本仓库 [Releases](https://github.com/TechK-9/Chrono/releases/latest) 页面的 **Assets** 中按系统下载安装包（由 GitHub Actions 自动构建）。

### Windows（Windows 10 / 11，64 位）

- 下载 **`Chrono_1.0.0_x64-setup.exe`**（NSIS 安装程序），双击按向导安装即可。
- 运行依赖 **WebView2 运行时**：Windows 10/11 通常已预装；若系统提示缺少 WebView2，安装包会自动联网拉取，也可从微软官网安装 Evergreen 运行时。
- **关于 SmartScreen 提示**：本版本安装包未购买商业代码签名证书，首次运行时 Windows SmartScreen 可能提示「Windows 已保护你的电脑」，点击 **「更多信息」>「仍要运行」** 即可正常安装使用。

### Linux（x86_64）

- **Debian / Ubuntu 系**：下载 `Chrono_1.0.0_amd64.deb`，执行：

  ```bash
  sudo apt install ./Chrono_1.0.0_amd64.deb
  ```

- **Fedora / RHEL / openSUSE 系**：下载 `Chrono-1.0.0-1.x86_64.rpm`，使用系统包管理器安装。
- 运行依赖：系统需具备 `WebKitGTK 4.1` 与 `libayatana-appindicator3`（Ubuntu 24.04 及以上可直接通过上述 `apt install` 自动补齐依赖）。

| 平台 | 安装包 |
| --- | --- |
| Windows 10 / 11 (x64) | `Chrono_1.0.0_x64-setup.exe`（NSIS 安装程序） |
| Debian / Ubuntu (x86_64) | `Chrono_1.0.0_amd64.deb` |
| Fedora / RHEL / openSUSE (x86_64) | `Chrono-1.0.0-1.x86_64.rpm` |

---

## v1.0.0 版本说明

这是我们发布的第一个正式版本（1.0.0 里程碑）。从早期原型一路走来，我们重构了整体界面、加入了无截止日期长期提醒、多等级提醒配色、倒计时小窗和中英双语，并将它打磨为稳定可用的正式版。

### 1. 全新重构的侧边栏 HUD 界面

- 深空蓝黑搭配青色发光的原版 HUD 视觉语言，Orbitron 数字字体、切角面板与圆润内部控件结合。
- 左侧导航集成 **全部提醒 / 今天 / 即将触发** 视图筛选，以及 **标签筛选** 与 **侧栏直接新建标签**（实时数量统计）。
- 顶部「下一次触发」横幅实时滚动倒计时；底部 **快速添加栏** 输入名称回车即可创建，也可一键展开详细配置。

### 2. 更自由的任务规则

- **无截止日期（长期有效）**：喝水、站立拉伸等长期习惯无需设置到期日，勾选「无截止日期」即可永久循环执行；也可按需设置截止日期。
- **6 种重复模式**：一次性、每天、每周（自选星期）、每月、固定间隔、时段内重复，时间精确到 **秒**。
- **三级重要程度**：普通 / 重要 / 非常重要（文字分段按钮选择）。到点提醒弹窗与倒计时卡片自动切换 **蓝 / 黄 / 红** 配色。
- 列表卡片支持 **一键暂停/恢复** 与 **更多操作菜单**（编辑、倒计时、暂停、删除）。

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

## 适合创建哪些任务（使用场景建议）

Chrono 的六种重复模式分别适合不同性质的提醒，按下面的对照表选择即可；同时建议在「高级选项 > 无截止日期」中勾选长期有效，避免习惯类提醒到期后自动停止。

### 按重复模式选择

| 重复模式 | 适合的任务类型 | 典型例子 |
| --- | --- | --- |
| **固定间隔** | 全天候的短周期习惯，不依赖具体钟点，按「每隔多久」执行 | 每 45 分钟喝水、每小时起身活动、每 20 分钟远眺放松眼睛、每 2 小时测一次血糖 |
| **每天** | 每天同一时刻固定要做的日常事务 | 早 8 点吃药、晚 21 点写今日复盘、睡前记账、每天打卡背单词、每天浇花 |
| **每周（自选星期）** | 每周固定几天发生、需要指定工作日或周末的事务 | 周一至周五 9:30 站会、每周三 20:00 健身、周六倒垃圾、每周五 17:00 提交周报 |
| **每月（每月几号）** | 按月循环的周期性事务，尤其是各类缴费与结算 | 每月 1 日交房租、每月 8 日还信用卡、每月 15 日交水电费、每月最后一天做月度总结 |
| **一次性（指定日期时间）** | 单点事件，只发生一次且不能错过 | 15:00 的会议、明天 10:00 面试、航班起飞前 2 小时出发、生日提醒、报名截止前 1 天 |
| **时段内重复** | 只在某段时间内高频循环，离开该时段就无需提醒 | 9:00–18:00 工作时段每 45 分钟休息一次、10:00–12:00 每 10 分钟巡检一次设备、19:00–21:00 每 30 分钟提醒孩子学习 |

### 按重要程度选择

- **普通（蓝）**：日常习惯与轻量事务，错过一次影响不大，例如喝水、拉伸、远眺。
- **重要（黄）**：错过会造成明显不便或影响他人，例如站会、周报、健身课、家人的接送时间。
- **非常重要（红）**：错过会有实际后果，需要一眼就能注意到，例如吃药、还款、面试、航班、体检预约。

### 建议开启「显示倒计时」的任务

倒计时窗口适合**有明确截止时间、且需要持续感知剩余时间**的任务：

- 项目交付、提案截止、考试与报名截止等「还剩多少天」类任务，最大单位选 **月** 或 **天**。
- 航班 / 高铁出发、会议开始、预约就诊等「还剩多少小时」类任务，最大单位选 **小时**。
- 番茄钟、限时刷题、直播开场前的准备等「还剩多少分钟」类任务，最大单位选 **分钟**。

倒计时既可汇总成一个横向小窗常驻桌面，也可以只对某个关键任务单独开窗，避免干扰。

### 几个直接可用的配置样例

| 任务 | 重复模式 | 参数 | 等级 | 倒计时 |
| --- | --- | --- | --- | --- |
| 喝水提醒 | 固定间隔 | 每 45 分钟 + 无截止日期 | 普通 | 开启，最大单位「小时」 |
| 每日复盘 | 每天 | 21:00 + 无截止日期 | 普通 | 关闭 |
| 团队站会 | 每周 | 周一至周五 09:30 | 重要 | 关闭 |
| 交房租 | 每月 | 每月 1 日 10:00 + 截止日期当年年末 | 非常重要 | 开启，最大单位「天」 |
| 面试 | 一次性 | 指定日期 10:00 | 非常重要 | 开启，最大单位「小时」 |
| 工作时段护眼 | 时段内重复 | 09:00–18:00 每 45 分钟 | 普通 | 关闭 |

---

## 快捷键

- 提醒弹窗中：**`Enter`** 完成确认、**`S`** 稍后 10 分钟、**`Esc`** 完成并关闭
- 编辑 / 设置弹窗中：**`Esc`** 关闭当前弹窗

## 数据存储位置

- Linux：`~/.config/<应用配置目录>/reminders.json`（随系统标准配置目录解析）
- Windows：`%APPDATA%\app.chrono.desktop\reminders.json`
- 建议通过「设置 > 数据备份 > 导出 JSON」定期备份任务数据。

---

## English Summary

**Chrono v1.0.0** is the first stable release of Chrono, a local-first desktop reminder built with **Tauri 2 + Rust** and a sci-fi HUD interface.

**Highlights**

- **Sidebar workspace UI**: filter by *All / Today / Upcoming*, filter and create tags, quick-add bar, and a live "Next trigger" banner.
- **Flexible schedules**: one-time, daily, weekly, monthly, fixed interval, and time-window repeats with second-level precision, plus optional **"No due date"** for long-running habits like water reminders.
- **3 priority levels**: Normal (cyan/blue), Important (yellow) and Critical (red), with color-coded reminder popups and countdown cards.
- **Standalone windows**: always-on-top alert popup with Snooze (5/10/30 min) / Done, plus rounded horizontal **countdown widgets** (per-task or combined) with selectable max unit (month/day/hour/minute).
- **Bilingual UI**: switch between **简体中文** and **English** in Settings; applies across main UI, alert popups and countdown windows, and persists across restarts.
- **Desktop-native**: system tray, single-instance, autostart on boot (Windows registry / Linux XDG), and JSON import/export backup.

**Which reminder type fits which task**

- **Fixed interval**: recurring habits across the whole day, e.g. drink water every 45 minutes, stand up and stretch every hour.
- **Daily**: the same chore at the same time each day, e.g. take medicine at 08:00, write a daily review at 21:00.
- **Weekly (selected weekdays)**: tasks that happen on specific days, e.g. standup on weekdays at 09:30, gym every Wednesday at 20:00.
- **Monthly (day of month)**: billing and monthly routines, e.g. rent on the 1st, credit card payment on the 8th.
- **One-time**: single events that must not be missed, e.g. a meeting, an interview, a flight.
- **Time window**: high-frequency loops only inside a period, e.g. every 45 minutes between 09:00 and 18:00.

**Priority guidance**: Normal for light daily habits, Important for items that inconvenience others when missed, Critical for anything with real consequences such as medication, payments or interviews. Enable the countdown widget for tasks with a meaningful deadline so you always know how much time is left.

**Downloads**

- Windows 10/11 (x64): `Chrono_1.0.0_x64-setup.exe` (NSIS installer; unsigned, choose *More info > Run anyway* if SmartScreen prompts).
- Linux x64: `.deb` for Debian/Ubuntu, `.rpm` for Fedora/RHEL/openSUSE.

*感谢使用 Chrono，让时间有序发生。*
<!-- RELEASE_BODY_END -->

---

## 本地开发

环境要求：Node.js 22+、Rust（stable）以及对应平台的 Tauri 依赖（Linux 需 `libwebkit2gtk-4.1-dev`、`libayatana-appindicator3-dev` 等）。

```bash
# 安装前端/CLI 依赖
npm install

# 开发模式启动
npm run tauri:dev

# 生产构建
npm run tauri:build
```

前端位于 `src/`（HTML/CSS/JS，无构建步骤，直接作为 `frontendDist` 打包），Rust 侧位于 `src-tauri/`（窗口、托盘、调度线程、数据落盘与 IPC 命令）。

## 自动构建发布

仓库内置 GitHub Actions 工作流 `.github/workflows/release.yml`：推送形如 `v*` 的标签（例如 `v1.0.0`）或在 Actions 页面手动触发 `workflow_dispatch`，即可并行在 `windows-latest` 与 `ubuntu-latest` 上构建安装包并发布到 GitHub Release。

Release 正文自动取自本文件中部由 HTML 注释标记 `RELEASE_BODY_START` 与 `RELEASE_BODY_END` 括起的段落，更新发布说明时只需修改该区间。

## 项目结构

```text
src/                前端界面（HTML / CSS / JS，多语言与窗口逻辑）
src-tauri/          Rust 内核（调度线程、托盘、窗口、数据存储）
  src/lib.rs        IPC 命令、调度线程、托盘与自启
  src/main.rs       程序入口与 Linux WebKit 渲染兼容
  tauri.conf.json   窗口尺寸、打包与图标配置
.github/workflows/  跨平台自动打包流水线
docs/screenshots/   界面截图
```
