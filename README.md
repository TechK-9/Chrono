# Chrono · 时序提醒终端

一个基于 **Tauri 2 + Rust** 构建的本地优先桌面提醒应用，采用深空青 HUD 视觉风格，支持 **简体中文 / English** 双语界面、无截止日期长期提醒、三级重要度提醒与独立倒计时窗口。

![Release](https://img.shields.io/badge/release-v1.0.0-2ff3ff)
![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20Linux-blue)
![Stack](https://img.shields.io/badge/stack-Tauri%202%20%2B%20Rust-orange)

![Chrono 主界面](docs/screenshots/main-zh.png)

## ✨ 功能特性

- **侧边栏工作台**：`全部提醒 / 今天 / 即将触发` 视图切换，标签筛选与侧栏直接新建标签，底部快速添加栏回车即建。
- **灵活重复规则**：一次性、每天、每周、每月、固定间隔、时段内重复，时间精确到秒。
- **无截止日期**：支持「长期有效」任务（如每天喝水提醒），不会自动到期停止。
- **三级重要程度**：普通（青蓝）/ 重要（黄）/ 非常重要（红），提醒弹窗与倒计时卡片联动变色。
- **独立提醒与倒计时窗口**：置顶提醒弹窗支持稍后 5/10/30 分钟与完成确认；支持单任务独立横向倒计时小窗，可选最大单位（月/天/小时/分钟）。
- **中英双语**：设置内切换 `简体中文` / `English`，主界面、提醒弹窗与倒计时窗口实时同步并记忆。
- **桌面原生体验**：单实例、系统托盘常驻、关闭最小化到托盘、开机自启（Windows / Linux）、JSON 数据导入导出。

## 📥 下载安装

前往 [**Releases**](https://github.com/TechK-9/Chrono/releases/latest) 下载对应平台的安装包（由 GitHub Actions 自动构建）：

| 平台 | 安装包 |
| --- | --- |
| Windows 10 / 11 (x64) | `Chrono_1.0.0_x64-setup.exe`（NSIS 安装程序） |
| Debian / Ubuntu (x86_64) | `Chrono_1.0.0_amd64.deb` |
| Fedora / RHEL / openSUSE (x86_64) | `Chrono-1.0.0-1.x86_64.rpm` |

> Windows 安装包未做商业签名，如触发 SmartScreen 提示，点击「更多信息 → 仍要运行」即可。

## 🛠️ 本地开发

环境要求：Node.js 22+、Rust（stable）以及对应平台的 Tauri 依赖（Linux 需 `libwebkit2gtk-4.1-dev`、`libayatana-appindicator3-dev` 等）。

```bash
# 安装前端/CLI 依赖
npm install

# 开发模式启动
npm run tauri:dev

# 生产构建
npm run tauri:build
```

## 🏗️ 自动构建发布

仓库内置 GitHub Actions 工作流 `.github/workflows/release.yml`：推送形如 `v*` 的标签（例如 `v1.0.0`）或在 Actions 页面手动触发 `workflow_dispatch`，即可并行在 `windows-latest` 与 `ubuntu-latest` 上构建安装包并发布到 GitHub Release。
