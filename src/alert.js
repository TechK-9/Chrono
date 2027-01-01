// 独立提醒窗口：Rust 注入提醒数据，操作结果通过 invoke 回传并关闭窗口。

const TAURI = typeof window !== "undefined" ? window.__TAURI__ : null;
const invoke = TAURI && TAURI.core && TAURI.core.invoke ? TAURI.core.invoke.bind(TAURI.core) : null;

const I18N = window.ChronoI18n;
const WEEK = ["日", "一", "二", "三", "四", "五", "六"];
const WEEK_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function modeText(kind) {
  if (kind === "daily") return I18N.t("aDaily");
  if (kind === "once") return I18N.t("kindOnce");
  if (kind === "weekly") return I18N.t("kindWeekly");
  if (kind === "monthly") return I18N.t("kindMonthly");
  if (kind === "every") return I18N.t("aInterval");
  if (kind === "window") return I18N.t("aWindow");
  return I18N.t("aDaily");
}

const el = (id) => document.getElementById(id);
const titleEl = el("title");
const subEl = el("sub");
const clockEl = el("clock");
const tagEl = el("tag");
const modeEl = el("mode");
const serialEl = el("serial");
const overlay = el("overlay");
const overlayLine = el("overlayLine");
const meter = el("meter");

let current = null;
let acked = false;

function describe(r = {}) {
  if (I18N.get() === "en") {
    if (r.kind === "daily") return `Daily ${r.time || "09:00"}`;
    if (r.kind === "once") return `Once ${r.date || "--"} ${r.time || ""}`;
    if (r.kind === "every") {
      const n = r.every || 60;
      const u = r.unit === "hour" ? (n === 1 ? "hour" : "hours") : n === 1 ? "minute" : "minutes";
      return `Every ${n} ${u}`;
    }
    if (r.kind === "weekly") {
      const days = Array.isArray(r.weekdays) ? r.weekdays : [1, 2, 3, 4, 5];
      const workdays = days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d));
      const ordered = [...days].sort((a, b) => (a === 0 ? 7 : a) - (b === 0 ? 7 : b));
      const label = days.length === 7 ? "Every day" : workdays ? "Weekdays" : ordered.map((d) => WEEK_EN[d]).join(", ");
      return `${label} ${r.time || "09:00"}`;
    }
    if (r.kind === "monthly") return `Monthly on day ${r.monthday || 1} · ${r.time || "09:00"}`;
    if (r.kind === "window") return `Daily ${r.startTime || "09:00"}–${r.endTime || "18:00"} every ${r.every || 60} min`;
    return "Time to remind";
  }

  if (r.kind === "daily") return `每天 ${r.time || "09:00"}`;
  if (r.kind === "once") return `一次性 ${r.date || "--"} ${r.time || ""}`;
  if (r.kind === "every") return `每 ${r.every || 60} ${r.unit === "hour" ? "小时" : "分钟"}`;
  if (r.kind === "weekly") {
    const days = Array.isArray(r.weekdays) ? r.weekdays : [1, 2, 3, 4, 5];
    const workdays = days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d));
    const ordered = [...days].sort((a, b) => (a === 0 ? 7 : a) - (b === 0 ? 7 : b));
    const label = days.length === 7 ? "每天" : workdays ? "工作日" : `周${ordered.map((d) => WEEK[d]).join("、")}`;
    return `${label} ${r.time || "09:00"}`;
  }
  if (r.kind === "monthly") return `每月 ${r.monthday || 1} 号 ${r.time || "09:00"}`;
  if (r.kind === "window") return `每天 ${r.startTime || "09:00"}–${r.endTime || "18:00"} 每 ${r.every || 60} 分钟`;
  return "到点提醒";
}

function applyStaticTexts() {
  document.querySelectorAll("[data-i18n]").forEach((node) => {
    node.textContent = I18N.t(node.dataset.i18n);
  });
}

function paintTexts() {
  applyStaticTexts();
  if (!current) return;
  subEl.textContent = describe(current);
  tagEl.textContent = current.tag ? I18N.tag(current.tag) : I18N.t("aNoTag");
  modeEl.textContent = modeText(current.kind);
}

// 科幻解码效果：文字从随机字符逐步收敛
function scramble(node, text, duration = 650) {
  const glyphs = "▚▞◢◤◣◥█▓▒░<>/\\|=+-0123456789ABCDEFXYZ#%&";
  const start = performance.now();
  const timer = setInterval(() => {
    const p = Math.min((performance.now() - start) / duration, 1);
    const revealed = Math.floor(p * text.length);
    let out = "";
    for (let i = 0; i < text.length; i++) {
      out += i < revealed || text[i] === " " ? text[i] : glyphs[(Math.random() * glyphs.length) | 0];
    }
    node.textContent = out;
    if (p >= 1) clearInterval(timer);
  }, 40);
  setTimeout(() => {
    clearInterval(timer);
    node.textContent = text;
  }, duration + 200);
}

function nowText() {
  return new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false });
}

function render(r) {
  current = r || {};
  const root = document.documentElement;
  root.classList.toggle("level-important", current.level === "important");
  root.classList.toggle("level-critical", current.level === "critical");
  acked = false;
  overlay.classList.remove("is-on");
  el("hud").classList.remove("is-acked");
  meter.style.animationPlayState = "";

  titleEl.textContent = current.title || "Chrono";
  subEl.textContent = describe(current);
  tagEl.textContent = current.tag ? I18N.tag(current.tag) : I18N.t("aNoTag");
  modeEl.textContent = modeText(current.kind);
  serialEl.textContent = String(current.id || "--").replace(/^r-/, "").slice(-6).toUpperCase() || "--";
  clockEl.textContent = nowText();

  scramble(titleEl, titleEl.textContent);
  scramble(subEl, subEl.textContent, 850);
}

function resolve(action, minutes = 0) {
  if (acked || !current) return;
  acked = true;

  overlayLine.textContent = action === "snooze" ? I18N.t("aSnoozed", { m: minutes }) : I18N.t("aConfirmed");
  overlay.classList.add("is-on");
  el("hud").classList.add("is-acked");
  meter.style.animationPlayState = "paused";

  if (!invoke) return;
  setTimeout(() => {
    invoke("resolve_alert", { id: current.id, action, minutes }).catch(() => {});
  }, 650);
}

I18N.onChange(paintTexts);
applyStaticTexts();

// 数据来源：Rust 初始化脚本注入；浏览器直开 alert.html 时退回默认值
if (window.__CHRONO_ALERT__) {
  render(window.__CHRONO_ALERT__);
} else {
  const params = new URLSearchParams(location.search);
  render({
    id: params.get("id") || "__preview__",
    title: params.get("title") || "测试提醒",
    kind: params.get("kind") || "daily",
    time: params.get("time") || "09:00",
    level: params.get("level") || "normal",
  });
}

// 同一提醒再次到点而窗口未关闭时，原地刷新内容
if (TAURI && TAURI.event) {
  TAURI.event
    .listen("chrono://alert-update", (event) => {
      const r = event && event.payload;
      if (r && current && r.id === current.id) render(r);
    })
    .catch(() => {});
}

el("snooze").addEventListener("click", () => resolve("snooze", 10));
el("done").addEventListener("click", () => resolve("done"));

document.addEventListener("keydown", (e) => {
  if (e.key === "s" || e.key === "S") resolve("snooze", 10);
  else if (e.key === "Enter") resolve("done");
  else if (e.key === "Escape") resolve("done");
});

setInterval(() => {
  clockEl.textContent = nowText();
}, 1000);
