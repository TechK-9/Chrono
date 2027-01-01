// Chrono 提醒终端 - UI 逻辑
// Tauri 环境下数据由 Rust 后端落盘、调度；浏览器预览时回退到 localStorage + 前端调度。

const I18N = window.ChronoI18n;
const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WD_SHORT_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const KEY = "chrono.reminders";
const MIN = 60 * 1000;
const TAGS = ["工作", "健康", "学习", "生活"];
const WEEK = ["日", "一", "二", "三", "四", "五", "六"];
const KINDS = ["once", "daily", "weekly", "monthly", "every", "window"];

// ---------- Tauri 桥接 ----------

const TAURI = typeof window !== "undefined" ? window.__TAURI__ : null;
const invoke = TAURI && TAURI.core && TAURI.core.invoke ? TAURI.core.invoke.bind(TAURI.core) : null;
const BACKEND = !!invoke;

const uid = () => `r-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

// ---------- 数据 ----------

function normalize(r = {}) {
  const kind = KINDS.includes(r.kind) ? r.kind : "daily";
  let weekdays = Array.isArray(r.weekdays) ? r.weekdays.map(Number) : [];
  weekdays = [...new Set(weekdays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);
  if (!weekdays.length) weekdays = [1, 2, 3, 4, 5];

  return {
    id: r.id || uid(),
    title: String(r.title || "提醒").slice(0, 40),
    tag: String(r.tag || "").trim().slice(0, 12),
    kind,
    level: ["normal", "important", "critical"].includes(r.level) ? r.level : "normal",
    countdown: r.countdown === true,
    countUnit: ["month", "day", "hour", "minute"].includes(r.countUnit) ? r.countUnit : "day",
    time: r.time || "09:00",
    date: r.date || "",
    weekdays,
    monthday: Math.min(31, Math.max(1, Number(r.monthday) || 1)),
    every: Math.min(1440, Math.max(1, Number(r.every) || 60)),
    unit: r.unit === "hour" ? "hour" : "min",
    startTime: r.startTime || "09:00",
    endTime: r.endTime || "18:00",
    until: r.until || "",
    pausedUntil: Number(r.pausedUntil) || null,
    snoozeUntil: Number(r.snoozeUntil) || null,
    enabled: r.enabled !== false,
    anchor: Number(r.anchor) || Number(r.createdAt) || Date.now(),
    createdAt: Number(r.createdAt) || Date.now(),
  };
}

function seed() {
  const t = Date.now();
  return [
    { id: "seed-1", title: "喝水提醒", tag: "健康", kind: "every", every: 60, unit: "min", createdAt: t },
    { id: "seed-2", title: "站立拉伸", tag: "健康", kind: "weekly", weekdays: [1, 2, 3, 4, 5], time: "15:30", createdAt: t },
    { id: "seed-3", title: "复盘今日记录", tag: "学习", kind: "daily", time: "21:00", enabled: false, createdAt: t },
  ].map(normalize);
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return seed();
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list.map(normalize) : seed();
  } catch {
    return [];
  }
}

const TAGS_KEY = "chrono.tags";

function loadCustomTags() {
  try {
    const raw = JSON.parse(localStorage.getItem(TAGS_KEY) || "[]");
    return Array.isArray(raw) ? raw.map((t) => String(t).slice(0, 12)).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function saveCustomTags() {
  try {
    localStorage.setItem(TAGS_KEY, JSON.stringify(customTags));
  } catch {
    /* 忽略本地存储异常 */
  }
}

let reminders = [];
let activeTag = "";
let activeView = "all";
let customTags = loadCustomTags();
let lastAddedId = null;
let editingId = null;
let nextBannerId = null;

function save() {
  // 两种模式都持久化 nextAt：浏览器模式供倒计时页读取，Rust 模式供调度线程使用
  const plain = reminders.map(({ nextAt, ...rest }) => ({ ...rest, nextAt: nextAt || null }));
  try {
    localStorage.setItem(KEY, JSON.stringify(plain));
  } catch {
    /* localStorage 不可用时忽略，后端仍是主存储 */
  }
  if (BACKEND) {
    invoke("save_reminders", { reminders: plain })
      .then(() => {
        // 通知倒计时窗口刷新数据
        if (TAURI.event && TAURI.event.emit) TAURI.event.emit("chrono://reminders-sync", plain);
      })
      .catch((err) => toast(I18N.t("msgSaveFailed", { err })));
  }
}

// ---------- 调度计算 ----------

function atTime(base, hm) {
  const [h = 9, m = 0, s = 0] = (hm || "09:00").split(":").map(Number);
  const d = new Date(base);
  d.setHours(h, m, s || 0, 0);
  return d;
}

function endOfDay(dateStr) {
  if (!dateStr) return null;
  const d = new Date(`${dateStr}T23:59:59`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function isPaused(r, now = Date.now()) {
  if (!r.enabled) return true;
  return !!(r.pausedUntil && r.pausedUntil > now);
}

// 返回严格晚于 from 的下一次触发时间；无后续触发则返回 null
function scheduleNext(r, from = new Date()) {
  const t = from.getTime();

  if (r.kind === "daily") {
    const d = atTime(from, r.time);
    if (d.getTime() <= t) d.setDate(d.getDate() + 1);
    return d;
  }

  if (r.kind === "once") {
    if (!r.date) return null;
    const [h = 9, m = 0, s = 0] = (r.time || "09:00").split(":").map(Number);
    const d = new Date(`${r.date}T00:00:00`);
    d.setHours(h, m, s || 0, 0);
    return !Number.isNaN(d.getTime()) && d.getTime() > t ? d : null;
  }

  if (r.kind === "weekly") {
    for (let i = 0; i < 8; i++) {
      const d = atTime(from, r.time);
      d.setDate(d.getDate() + i);
      if (d.getTime() > t && r.weekdays.includes(d.getDay())) return d;
    }
    return null;
  }

  if (r.kind === "monthly") {
    const [h = 9, m = 0, s = 0] = r.time.split(":").map(Number);
    for (let i = 0; i < 14; i++) {
      const base = new Date(from.getFullYear(), from.getMonth() + i, 1);
      const last = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
      const d = new Date(base.getFullYear(), base.getMonth(), Math.min(r.monthday, last));
      d.setHours(h, m, s || 0, 0);
      if (d.getTime() > t) return d;
    }
    return null;
  }

  if (r.kind === "every") {
    const span = r.every * (r.unit === "hour" ? 60 : 1) * MIN;
    const base = r.anchor || r.createdAt || t;
    let next = base + Math.ceil((t - base) / span) * span;
    if (next <= t) next += span;
    return new Date(next);
  }

  if (r.kind === "window") {
    const [sh, sm, ss] = r.startTime.split(":").map(Number);
    const [eh, em, es] = r.endTime.split(":").map(Number);
    const start = sh * 3600 + sm * 60 + (ss || 0);
    const end = eh * 3600 + em * 60 + (es || 0);
    if (end <= start) return null;
    const step = r.every * 60; // 间隔按分钟换算成秒
    if (step <= 0) return null;
    const day = new Date(from);
    day.setHours(0, 0, 0, 0);
    for (let offset = 0; offset < 3; offset++) {
      const base = new Date(day);
      base.setDate(base.getDate() + offset);
      for (let sec = start; sec <= end; sec += step) {
        const cand = new Date(base.getTime() + sec * 1000);
        if (cand.getTime() > t) return cand;
      }
    }
    return null;
  }

  return null;
}

// 写入内存中的下次触发时间（不持久化）
function refreshNext(r, from = new Date()) {
  const now = from.getTime();
  r.nextAt = null;
  if (!r.enabled) return;
  if (r.pausedUntil && r.pausedUntil > now) return;
  if (r.snoozeUntil && r.snoozeUntil > now) {
    r.nextAt = r.snoozeUntil;
    return;
  }
  const next = scheduleNext(r, from);
  if (!next) return;
  const limit = endOfDay(r.until);
  if (limit && next.getTime() > limit.getTime()) return;
  r.nextAt = next.getTime();
}

function refreshAll() {
  reminders.forEach((r) => refreshNext(r));
}

// ---------- 展示辅助 ----------

function relTime(delta) {
  const min = Math.round(delta / MIN);
  if (min <= 1) return "即将";
  if (min < 60) return `${min} 分钟后`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h < 24) return m ? `${h} 小时 ${m} 分后` : `${h} 小时后`;
  return `${Math.floor(h / 24)} 天后`;
}

function countdown(delta) {
  const s = Math.max(0, Math.floor(delta / 1000));
  const hh = String(Math.floor(s / 3600)).padStart(2, "0");
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

function hhmm(d) {
  const opts = { hour: "2-digit", minute: "2-digit", hour12: false };
  if (d.getSeconds()) opts.second = "2-digit";
  return d.toLocaleTimeString("zh-CN", opts);
}

function fmtHM(d) {
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}

const TAG_PALETTE = [
  { dot: "#60a5fa", bg: "rgba(96,165,250,.14)", fg: "#60a5fa" },
  { dot: "#f472b6", bg: "rgba(244,114,182,.13)", fg: "#f472b6" },
  { dot: "#a78bfa", bg: "rgba(167,139,250,.14)", fg: "#a78bfa" },
  { dot: "#2dd4bf", bg: "rgba(45,212,191,.13)", fg: "#2dd4bf" },
  { dot: "#fb923c", bg: "rgba(251,146,60,.13)", fg: "#fb923c" },
];

const TAG_COLORS = {
  健康: { dot: "#34d399", bg: "rgba(52,211,153,.12)", fg: "#34d399" },
  学习: { dot: "#8ea4ff", bg: "rgba(108,140,255,.14)", fg: "#8ea4ff" },
  工作: { dot: "#60a5fa", bg: "rgba(96,165,250,.14)", fg: "#60a5fa" },
  生活: { dot: "#fbbf24", bg: "rgba(251,191,36,.12)", fg: "#fbbf24" },
};

function tagColor(name) {
  if (TAG_COLORS[name]) return TAG_COLORS[name];
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return TAG_PALETTE[h % TAG_PALETTE.length];
}

function describe(r) {
  if (I18N.get() === "en") {
    if (r.kind === "daily") return `Daily <b>${r.time}</b>`;
    if (r.kind === "once") return `Once <b>${r.date || "--"} ${r.time || ""}</b>`;
    if (r.kind === "every") {
      const u = r.unit === "hour" ? (Number(r.every) === 1 ? "hour" : "hours") : Number(r.every) === 1 ? "minute" : "minutes";
      return `Every <b>${r.every} ${u}</b>`;
    }
    if (r.kind === "weekly") {
      const workdays = r.weekdays.length === 5 && [1, 2, 3, 4, 5].every((d) => r.weekdays.includes(d));
      const ordered = [...r.weekdays].sort((a, b) => (a === 0 ? 7 : a) - (b === 0 ? 7 : b));
      const label =
        r.weekdays.length === 7
          ? "Every day"
          : workdays
            ? "Weekdays"
            : ordered.map((d) => WD_SHORT_EN[d]).join(", ");
      return `<b>${label}</b> · ${r.time}`;
    }
    if (r.kind === "monthly") return `Monthly on day <b>${r.monthday}</b> · ${r.time}`;
    if (r.kind === "window") return `Daily <b>${r.startTime}–${r.endTime}</b> every ${r.every} min`;
    return "--";
  }

  if (r.kind === "daily") return `每天 <b>${r.time}</b>`;
  if (r.kind === "once") return `一次性 <b>${r.date || "--"} ${r.time || ""}</b>`;
  if (r.kind === "every") return `每 <b>${r.every} ${r.unit === "hour" ? "小时" : "分钟"}</b>`;
  if (r.kind === "weekly") {
    const workdays = r.weekdays.length === 5 && [1, 2, 3, 4, 5].every((d) => r.weekdays.includes(d));
    const ordered = [...r.weekdays].sort((a, b) => (a === 0 ? 7 : a) - (b === 0 ? 7 : b));
    const label = r.weekdays.length === 7 ? "每天" : workdays ? "工作日" : `周${ordered.map((d) => WEEK[d]).join("、")}`;
    return `<b>${label}</b> ${r.time}`;
  }
  if (r.kind === "monthly") return `每月 <b>${r.monthday} 号</b> ${r.time}`;
  if (r.kind === "window") return `每天 <b>${r.startTime}–${r.endTime}</b> 每 ${r.every} 分钟`;
  return "--";
}

const stripTags = (html) => html.replace(/<[^>]+>/g, "");

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function toInputValue(ts) {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

// 线性图标（24×24 / 1.75 描边 / 圆角端点），颜色跟随 currentColor
const ICONS = {
  countdown: '<circle cx="12" cy="12" r="8.25"/><path d="M12 7.5V12l3.2 1.9"/>',
  edit: '<path d="M12 20h9"/><path d="M16.6 3.6a2.1 2.1 0 0 1 3 3L7.4 18.8 3 20l1.2-4.4Z"/>',
  pause: '<path d="M9.5 5.5v13M14.5 5.5v13"/>',
  play: '<path d="M8 5.5 18.5 12 8 18.5Z"/>',
  trash: '<path d="M4 7h16"/><path d="M9.5 7V4.5h5V7"/><path d="M6.5 7l1 12.5h9L17.5 7"/>',
  dots: '<circle cx="5" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.7" fill="currentColor" stroke="none"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
};

function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
}

// ---------- 渲染 ----------

const listEl = document.getElementById("list");
const emptyEl = document.getElementById("empty");
const countEl = document.getElementById("count");
const filtersEl = document.getElementById("filters");
const toastEl = document.getElementById("toast");

function isTodayTs(ts, now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return ts >= start && ts < start + 24 * 3600 * 1000;
}

function renderFilters() {
  const own = [...new Set(reminders.map((r) => r.tag).filter(Boolean))];
  const used = [
    ...TAGS.filter((t) => own.includes(t) || customTags.includes(t)),
    ...customTags.filter((t) => !TAGS.includes(t)),
    ...own.filter((t) => !TAGS.includes(t) && !customTags.includes(t)),
  ];
  if (activeTag && !used.includes(activeTag)) activeTag = "";
  used.forEach(ensureTagOption);

  filtersEl.innerHTML = used
    .map((tag) => {
      const c = tagColor(tag);
      const n = reminders.filter((r) => r.tag === tag).length;
      const on = tag === activeTag ? " is-active" : "";
      return `<button type="button" class="filter nav__item${on}" data-tag="${escapeHtml(tag)}"><span class="nav__dot" style="background:${c.dot}"></span><span class="nav__label">${escapeHtml(I18N.tag(tag))}</span><span class="nav__count">${n}</span></button>`;
    })
    .join("");
}

function render() {
  renderFilters();

  const now = new Date();
  const todayList = reminders.filter((r) => r.enabled && r.nextAt && isTodayTs(r.nextAt, now));
  const upcomingList = reminders
    .filter((r) => r.enabled && r.nextAt)
    .sort((a, b) => a.nextAt - b.nextAt);

  document.querySelectorAll("#viewNav [data-view]").forEach((btn) => {
    btn.classList.toggle("is-active", !activeTag && btn.dataset.view === activeView);
  });
  const setNavCount = (key, val) => {
    const el = document.querySelector(`[data-count="${key}"]`);
    if (el) el.textContent = String(val);
  };
  setNavCount("all", reminders.length);
  setNavCount("today", todayList.length);
  setNavCount("upcoming", upcomingList.length);

  const titleEl = document.getElementById("viewTitle");
  if (titleEl) {
    titleEl.textContent = activeTag
      ? I18N.tag(activeTag)
      : activeView === "today"
        ? I18N.t("viewToday")
        : activeView === "upcoming"
          ? I18N.t("viewUpcoming")
          : I18N.t("viewAll");
  }

  let filtered = reminders.filter((r) => {
    if (activeTag) return r.tag === activeTag;
    if (activeView === "today") return !!(r.enabled && r.nextAt && isTodayTs(r.nextAt, now));
    if (activeView === "upcoming") return !!(r.enabled && r.nextAt);
    return true;
  });
  if (activeView === "upcoming" && !activeTag) {
    filtered = [...filtered].sort((a, b) => (a.nextAt || Infinity) - (b.nextAt || Infinity));
  }

  listEl.innerHTML = "";
  countEl.textContent = String(filtered.length);

  emptyEl.classList.toggle("is-hidden", filtered.length > 0);
  emptyEl.querySelector(".empty__sig").textContent = activeTag
    ? I18N.t("emptyTagTitle")
    : activeView === "today"
      ? I18N.t("emptyTodayTitle")
      : activeView === "upcoming"
        ? I18N.t("emptyUpcomingTitle")
        : I18N.t("emptyAllTitle");
  emptyEl.querySelector(".empty__hint").textContent = activeTag
    ? I18N.t("emptyTagHint", { tag: I18N.tag(activeTag) })
    : I18N.t("emptyHint");

  const nextId = upcomingList.length ? upcomingList[0].id : null;

  filtered.forEach((r) => {
    const paused = isPaused(r, now.getTime());
    const li = document.createElement("li");
    li.dataset.id = r.id;
    li.className =
      "item" +
      (paused ? " is-off" : "") +
      (r.id === nextId ? " is-next" : "") +
      (r.id === lastAddedId ? " is-new" : "");

    const next = r.nextAt ? new Date(r.nextAt) : null;
    let stateTxt = "";
    if (!r.enabled) stateTxt = I18N.t("paused");
    else if (r.pausedUntil && r.pausedUntil > now.getTime()) stateTxt = `${I18N.t("pausedUntil")} ${fmtHM(new Date(r.pausedUntil))}`;
    else if (!next) stateTxt = r.kind === "once" ? I18N.t("doneState") : I18N.t("endedState");
    else if (r.snoozeUntil && r.snoozeUntil > now.getTime()) stateTxt = `${I18N.t("snoozedUntil")} ${fmtHM(next)}`;

    const parts = [
      stripTags(describe(r)),
      r.until ? `${I18N.t("untilPrefix")} ${r.until}` : r.kind !== "once" ? I18N.t("longTerm") : "",
      stateTxt,
    ].filter(Boolean);

    const fallbackTime =
      r.kind === "window" ? (r.startTime || "").slice(0, 5) : (r.time || "").slice(0, 5);
    const sideTime = next ? fmtHM(next) : fallbackTime || "--:--";

    const tc = r.tag ? tagColor(r.tag) : null;
    const levelBadge =
      r.level === "important"
        ? `<span class="level-badge level-badge--important">${I18N.t("levelImportant")}</span>`
        : r.level === "critical"
          ? `<span class="level-badge level-badge--critical">${I18N.t("levelCritical")}</span>`
          : "";

    const toggleTip = paused ? I18N.t("enableReminder") : I18N.t("pauseReminder");
    li.innerHTML = `
      <button type="button" class="item__check" data-act="toggle" data-id="${escapeHtml(r.id)}" title="${toggleTip}" aria-label="${toggleTip}">${icon(paused ? "play" : "check")}</button>
      <div class="item__main">
        <div class="item__head">
          <span class="item__title">${escapeHtml(r.title)}</span>
          ${r.tag ? `<span class="item__tag" style="--tag-bg:${tc.bg};--tag-fg:${tc.fg}">${escapeHtml(I18N.tag(r.tag))}</span>` : ""}
          ${levelBadge}
        </div>
        <div class="item__meta">${escapeHtml(parts.join(" · "))}</div>
      </div>
      <div class="item__side">
        <span class="item__time">${sideTime}</span>
        <div class="item__actions">
          ${r.countdown ? `<button class="icon-btn" data-act="cd" data-id="${escapeHtml(r.id)}" type="button" title="${I18N.t("openCountdown")}" aria-label="${I18N.t("openCountdown")}">${icon("countdown")}</button>` : ""}
          ${paused ? `<button class="icon-btn icon-btn--accent" data-act="toggle" data-id="${escapeHtml(r.id)}" type="button" title="${I18N.t("enableReminder")}" aria-label="${I18N.t("enableReminder")}">${icon("play")}</button>` : ""}
          <button class="icon-btn" data-act="menu" data-id="${escapeHtml(r.id)}" type="button" title="${I18N.t("moreActions")}" aria-label="${I18N.t("moreActions")}" aria-haspopup="menu">${icon("dots")}</button>
        </div>
      </div>`;
    listEl.appendChild(li);
  });

  tickStatus();
}

function tickStatus() {
  const from = new Date();
  const valueEl = document.getElementById("nextUpValue");
  const cdEl = document.getElementById("nextCd");
  const cardEl = document.getElementById("nextCard");
  const upcoming = reminders
    .filter((r) => r.enabled && r.nextAt)
    .map((r) => ({ r, d: new Date(r.nextAt) }))
    .sort((a, b) => a.d - b.d);

  if (!upcoming.length) {
    nextBannerId = null;
    valueEl.textContent = I18N.t("noNextTrigger");
    cdEl.textContent = "--:--:--";
    cardEl.classList.remove("is-clickable");
    return;
  }

  const n = upcoming[0];
  nextBannerId = n.r.id;
  valueEl.textContent = `${n.r.title} · ${fmtHM(n.d)}`;
  cdEl.textContent = countdown(n.d - from);
  cardEl.classList.add("is-clickable");
}

const panelDateEl = document.getElementById("panelDate");
const clockEl = document.getElementById("clock");
let lastPanelDate = "";

function tickClock() {
  const d = new Date();
  const p = (v) => String(v).padStart(2, "0");
  clockEl.textContent = `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;

  const dateText =
    I18N.get() === "en"
      ? `${MONTHS_EN[d.getMonth()]} ${d.getDate()} · ${WD_SHORT_EN[d.getDay()]}`
      : `${d.getMonth() + 1}月${d.getDate()}日 周${WEEK[d.getDay()]}`;
  if (dateText !== lastPanelDate) {
    panelDateEl.textContent = dateText;
    lastPanelDate = dateText;
  }

  if (!alertLayer.classList.contains("is-hidden")) alertClockEl.textContent = hhmm(d);
}

// ---------- 列表交互与卡片菜单 ----------

const cardMenu = document.getElementById("cardMenu");
let cardMenuForId = null;

function closeCardMenu() {
  cardMenu.classList.add("is-hidden");
  cardMenuForId = null;
}

function toggleCardMenu(id, anchor) {
  const r = reminders.find((x) => x.id === id);
  if (!r || !anchor) return;
  if (cardMenuForId === id && !cardMenu.classList.contains("is-hidden")) {
    closeCardMenu();
    return;
  }

  cardMenuForId = id;
  cardMenu.innerHTML = `
    <button type="button" class="card-menu__item" data-mact="edit" role="menuitem">${icon("edit")}<span>${I18N.t("editReminder")}</span></button>
    ${r.countdown ? `<button type="button" class="card-menu__item" data-mact="cd" role="menuitem">${icon("countdown")}<span>${I18N.t("openCountdown")}</span></button>` : ""}
    <button type="button" class="card-menu__item" data-mact="toggle" role="menuitem">${icon(isPaused(r) ? "play" : "pause")}<span>${isPaused(r) ? I18N.t("enableReminder") : I18N.t("pauseReminder")}</span></button>
    <div class="card-menu__sep"></div>
    <button type="button" class="card-menu__item card-menu__item--danger" data-mact="del" role="menuitem">${icon("trash")}<span>${I18N.t("deleteReminder")}</span></button>`;
  cardMenu.classList.remove("is-hidden");

  const rect = anchor.getBoundingClientRect();
  const mw = cardMenu.offsetWidth;
  const mh = cardMenu.offsetHeight;
  const left = Math.max(8, Math.min(rect.right - mw, window.innerWidth - mw - 8));
  let top = rect.bottom + 6;
  if (top + mh > window.innerHeight - 8) top = Math.max(8, rect.top - mh - 6);
  cardMenu.style.left = `${Math.round(left)}px`;
  cardMenu.style.top = `${Math.round(top)}px`;
}

function runItemAction(act, id, sourceEl) {
  const r = reminders.find((x) => x.id === id);
  if (act === "menu") {
    toggleCardMenu(id, sourceEl);
    return;
  }
  if (act === "toggle" && r) {
    r.enabled = isPaused(r);
    r.pausedUntil = null;
    r.snoozeUntil = null;
    refreshNext(r);
    save();
    render();
  } else if (act === "cd" && r) {
    if (BACKEND) {
      invoke("open_task_countdown", { id: r.id }).catch((err) => toast(I18N.t("msgOpenCdFailed", { err })));
    } else {
      window.open(
        `countdown.html?task=${encodeURIComponent(r.id)}`,
        `chrono-cd-${r.id}`,
        "width=274,height=132"
      );
    }
  } else if (act === "edit") {
    startEdit(id);
  } else if (act === "del") {
    const li =
      (sourceEl && sourceEl.closest(".item")) ||
      listEl.querySelector(`.item[data-id="${window.CSS && CSS.escape ? CSS.escape(id) : id}"]`);
    if (li) li.classList.add("is-leaving");
    if (editingId === id) resetForm();
    setTimeout(() => {
      reminders = reminders.filter((x) => x.id !== id);
      save();
      render();
    }, 180);
  }
}

listEl.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-act]");
  if (!btn) {
    const row = e.target.closest(".item");
    if (row && row.dataset.id) startEdit(row.dataset.id);
    return;
  }
  runItemAction(btn.dataset.act, btn.dataset.id, btn);
});

cardMenu.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-mact]");
  if (!btn || !cardMenuForId) return;
  const id = cardMenuForId;
  closeCardMenu();
  runItemAction(btn.dataset.mact, id, null);
});

document.addEventListener("pointerdown", (e) => {
  if (cardMenu.classList.contains("is-hidden")) return;
  if (e.target.closest("#cardMenu") || e.target.closest('button[data-act="menu"]')) return;
  closeCardMenu();
});

window.addEventListener("resize", closeCardMenu);
window.addEventListener("scroll", closeCardMenu, true);

document.getElementById("nextCard").addEventListener("click", () => {
  if (nextBannerId) startEdit(nextBannerId);
});

document.getElementById("viewNav").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-view]");
  if (!btn) return;
  activeView = btn.dataset.view;
  activeTag = "";
  render();
});

filtersEl.addEventListener("click", (e) => {
  const btn = e.target.closest(".filter");
  if (!btn) return;
  const tag = btn.dataset.tag;
  activeTag = activeTag === tag ? "" : tag;
  if (activeTag) activeView = "all";
  render();
});

const newTagBtn = document.getElementById("newTagBtn");
const tagCreateForm = document.getElementById("tagCreateForm");
const tagCreateInput = document.getElementById("tagCreateInput");

function showTagCreate(on) {
  tagCreateForm.classList.toggle("is-hidden", !on);
  newTagBtn.classList.toggle("is-hidden", on);
  if (on) {
    tagCreateInput.value = "";
    tagCreateInput.focus();
  }
}

newTagBtn.addEventListener("click", () => showTagCreate(true));
tagCreateInput.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    e.preventDefault();
    showTagCreate(false);
  }
});
tagCreateInput.addEventListener("blur", () => {
  if (!tagCreateForm.classList.contains("is-hidden")) showTagCreate(false);
});
tagCreateForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const name = tagCreateInput.value.trim().slice(0, 12);
  showTagCreate(false);
  if (!name) return;
  if (!customTags.includes(name)) {
    customTags.push(name);
    saveCustomTags();
  }
  ensureTagOption(name);
  activeTag = name;
  activeView = "all";
  render();
});

// ---------- 表单 ----------

const form = document.getElementById("form");
const fTitle = document.getElementById("fTitle");
const fKind = document.getElementById("fKind");
const fTag = document.getElementById("fTag");
const fTime = document.getElementById("fTime");
const fDate = document.getElementById("fDate");
const fMonthday = document.getElementById("fMonthday");
const fEvery = document.getElementById("fEvery");
const fUnit = document.getElementById("fUnit");
const fStart = document.getElementById("fStart");
const fEnd = document.getElementById("fEnd");
const fWinEvery = document.getElementById("fWinEvery");
const fUntil = document.getElementById("fUntil");
const fNoUntil = document.getElementById("fNoUntil");
const fCountdown = document.getElementById("fCountdown");
const fCountUnit = document.getElementById("fCountUnit");
const fPause = document.getElementById("fPause");

// ---------- 任务等级 ----------
const levelPick = document.querySelector("#form .level-pick");
let draftLevel = "normal";

function setLevel(level) {
  draftLevel = ["normal", "important", "critical"].includes(level) ? level : "normal";
  levelPick.querySelectorAll(".level-opt").forEach((btn) => {
    const on = btn.dataset.level === draftLevel;
    btn.classList.toggle("is-on", on);
    btn.setAttribute("aria-pressed", String(on));
  });
}

levelPick.addEventListener("click", (e) => {
  const btn = e.target.closest(".level-opt");
  if (btn) setLevel(btn.dataset.level);
});
const formTitle = document.getElementById("formTitle");
const launchBtn = document.getElementById("launchBtn");
const cancelBtn = document.getElementById("cancelEdit");

const timeField = document.getElementById("timeField");
const dateField = document.getElementById("dateField");
const monthdayField = document.getElementById("monthdayField");
const everyField = document.getElementById("everyField");
const weekdayField = document.getElementById("weekdayField");
const windowField = document.getElementById("windowField");
const weekdaysEl = document.getElementById("weekdays");

const chips = [...document.querySelectorAll(".chip")];
const selectedDays = new Set([1, 2, 3, 4, 5]);

function syncWeekdays() {
  weekdaysEl.querySelectorAll(".wd").forEach((b) => {
    b.classList.toggle("is-active", selectedDays.has(Number(b.dataset.day)));
  });
}

function ensureTagOption(name) {
  if (!name) return;
  if ([...fTag.options].some((o) => o.value === name)) return;
  fTag.add(new Option(name, name));
}

function syncChips() {  chips.forEach((chip) => {
    const d = chip.dataset;
    let match = d.kind === fKind.value;
    if (match && d.time) match = d.time === fTime.value;
    if (match && d.every) match = d.every === fEvery.value && (d.unit || "min") === fUnit.value;
    if (match && d.weekdays) {
      const days = d.weekdays.split(",").map(Number).sort((a, b) => a - b);
      match = days.length === selectedDays.size && days.every((x) => selectedDays.has(x));
    }
    chip.classList.toggle("is-active", match);
  });
  syncSelectLabels();
}

function syncFields() {
  const k = fKind.value;
  timeField.classList.toggle("is-hidden", k === "every" || k === "window");
  dateField.classList.toggle("is-hidden", k !== "once");
  monthdayField.classList.toggle("is-hidden", k !== "monthly");
  everyField.classList.toggle("is-hidden", k !== "every");
  weekdayField.classList.toggle("is-hidden", k !== "weekly");
  windowField.classList.toggle("is-hidden", k !== "window");
  fDate.required = k === "once";
  fStart.required = k === "window";
  fEnd.required = k === "window";
  syncChips();
}

fKind.addEventListener("change", syncFields);
fTime.addEventListener("input", syncChips);
fEvery.addEventListener("input", syncChips);
fUnit.addEventListener("change", syncChips);

weekdaysEl.addEventListener("click", (e) => {
  const btn = e.target.closest(".wd");
  if (!btn) return;
  const day = Number(btn.dataset.day);
  if (selectedDays.has(day)) selectedDays.delete(day);
  else selectedDays.add(day);
  syncWeekdays();
  syncChips();
});

chips.forEach((chip) => {
  chip.addEventListener("click", () => {
    const { kind, time, every, unit, weekdays } = chip.dataset;
    if (kind) fKind.value = kind;
    if (time) fTime.value = time;
    if (every) fEvery.value = every;
    if (unit) fUnit.value = unit;
    if (weekdays) {
      selectedDays.clear();
      weekdays.split(",").forEach((d) => selectedDays.add(Number(d)));
      syncWeekdays();
    }
    syncFields();
  });
});

function syncUntilMode() {
  const none = fNoUntil.checked;
  if (none) fUntil.value = "";
  fUntil.classList.toggle("is-hidden", none);
}

fNoUntil.addEventListener("change", syncUntilMode);

function fillForm(r) {
  fTitle.value = r.title;
  ensureTagOption(r.tag);
  fTag.value = r.tag || "";
  fKind.value = r.kind;
  setLevel(r.level);
  fTime.value = r.time || "09:00";
  fDate.value = r.date || "";
  fMonthday.value = r.monthday;
  fEvery.value = r.every;
  fUnit.value = r.unit;
  fStart.value = r.startTime;
  fEnd.value = r.endTime;
  fWinEvery.value = r.every;
  fNoUntil.checked = !r.until;
  fUntil.value = r.until || "";
  syncUntilMode();
  fCountdown.checked = !!r.countdown;
  fCountUnit.value = r.countUnit || "day";
  fPause.value = r.pausedUntil ? toInputValue(r.pausedUntil) : "";
  selectedDays.clear();
  (r.kind === "weekly" ? r.weekdays : [1, 2, 3, 4, 5]).forEach((d) => selectedDays.add(d));
  syncWeekdays();
  syncFields();
}

const editorModal = document.getElementById("editorModal");

function openEditor() {
  closeCardMenu();
  closeSettings();
  editorModal.classList.remove("is-hidden");
}

function closeEditor() {
  editorModal.classList.add("is-hidden");
}

function syncEditorHead() {
  formTitle.textContent = editingId ? I18N.t("editReminder") : I18N.t("newReminder");
  launchBtn.querySelector("span").textContent = editingId ? I18N.t("saveChanges") : I18N.t("createReminder");
}

function startEdit(id) {
  const r = reminders.find((x) => x.id === id);
  if (!r) return;
  editingId = id;
  fillForm(r);
  syncEditorHead();
  cancelBtn.classList.remove("is-hidden");
  openEditor();
  fTitle.focus();
  fTitle.select();
}

function resetForm() {
  editingId = null;
  form.reset();
  syncUntilMode();
  fKind.value = "daily";
  setLevel("normal");
  fTag.value = "";
  selectedDays.clear();
  [1, 2, 3, 4, 5].forEach((d) => selectedDays.add(d));
  syncWeekdays();
  syncFields();
  syncEditorHead();
  cancelBtn.classList.add("is-hidden");
  closeEditor();
}

cancelBtn.addEventListener("click", () => {
  resetForm();
  document.getElementById("quickTitle").focus();
});

document.getElementById("modalClose").addEventListener("click", () => resetForm());
document.getElementById("modalBackdrop").addEventListener("click", () => resetForm());

document.getElementById("newBtn").addEventListener("click", () => {
  resetForm();
  if (activeTag) {
    ensureTagOption(activeTag);
    fTag.value = activeTag;
    syncSelectLabels();
  }
  openEditor();
  fTitle.focus();
});

const settingsModal = document.getElementById("settingsModal");

function openSettings() {
  closeCardMenu();
  closeAllSelects();
  settingsModal.classList.remove("is-hidden");
}

function closeSettings() {
  if (settingsModal) settingsModal.classList.add("is-hidden");
}

document.getElementById("settingsBtn").addEventListener("click", openSettings);
document.getElementById("settingsClose").addEventListener("click", closeSettings);
document.getElementById("settingsBackdrop").addEventListener("click", closeSettings);

document.querySelector(".lang-pick").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-lang]");
  if (btn) I18N.set(btn.dataset.lang);
});

document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (settingsModal && !settingsModal.classList.contains("is-hidden")) {
    closeSettings();
    return;
  }
  if (!cardMenu.classList.contains("is-hidden")) {
    closeCardMenu();
    return;
  }
  if (editorModal.classList.contains("is-hidden")) return;
  if (!alertLayer.classList.contains("is-hidden")) return;
  resetForm();
});

// ---------- 快速添加 ----------

const quickForm = document.getElementById("quickForm");
const quickTitle = document.getElementById("quickTitle");
const quickKind = document.getElementById("quickKind");
const quickTime = document.getElementById("quickTime");

function syncQuickMode() {
  const k = quickKind.value;
  quickTime.disabled = k === "every30" || k === "every60";
  quickTime.style.opacity = quickTime.disabled ? "0.45" : "1";
}

quickKind.addEventListener("change", syncQuickMode);
syncQuickMode();

function quickPreset() {
  const k = quickKind.value;
  const t = quickTime.value || "09:00";
  if (k === "every30") return { kind: "every", every: 30, unit: "min" };
  if (k === "every60") return { kind: "every", every: 1, unit: "hour" };
  if (k === "once") {
    const d = new Date();
    const p = (v) => String(v).padStart(2, "0");
    const date = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    return { kind: "once", date, time: t };
  }
  return { kind: "daily", time: t };
}

quickForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const title = quickTitle.value.trim();
  if (!title) {
    quickTitle.focus();
    return;
  }

  const data = quickPreset();
  if (data.kind === "once") {
    const [hh, mm, ss] = data.time.split(":").map(Number);
    const at = new Date(`${data.date}T00:00:00`);
    at.setHours(hh || 0, mm || 0, ss || 0, 0);
    if (!(at.getTime() > Date.now())) return toast(I18N.t("msgFutureTime"));
  }

  const r = normalize({ id: uid(), enabled: true, createdAt: Date.now(), title, tag: activeTag || "", ...data });
  reminders.unshift(r);
  lastAddedId = r.id;
  refreshAll();
  save();
  render();
  lastAddedId = null;
  quickTitle.value = "";
  quickTitle.focus();
});

document.getElementById("quickMore").addEventListener("click", () => {
  resetForm();
  const data = quickPreset();
  fTitle.value = quickTitle.value.trim();
  if (activeTag) fTag.value = activeTag;
  if (data.kind === "every" && data.unit === "hour") {
    fKind.value = "every";
    fEvery.value = 1;
    fUnit.value = "hour";
  } else if (data.kind === "every") {
    fKind.value = "every";
    fEvery.value = data.every;
    fUnit.value = "min";
  } else {
    fKind.value = data.kind;
    fTime.value = data.time;
    if (data.date) fDate.value = data.date;
  }
  syncFields();
  syncEditorHead();
  openEditor();
  fTitle.focus();
});

let toastTimer = 0;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add("is-on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("is-on"), 2400);
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const title = fTitle.value.trim();
  if (!title) return;

  const kind = fKind.value;
  if (kind === "weekly" && !selectedDays.size) return toast(I18N.t("msgSelectWeekday"));
  if (kind === "window" && fEnd.value <= fStart.value) return toast(I18N.t("msgEndAfterStart"));
  if (kind === "window" && !(Number(fWinEvery.value) > 0)) return toast(I18N.t("msgWinInterval"));
  if (kind === "once" && !fDate.value) return toast(I18N.t("msgSelectDate"));

  const data = {
    title,
    tag: fTag.value,
    kind,
    level: draftLevel,
    time: fTime.value || "09:00",
    date: kind === "once" ? fDate.value : "",
    weekdays: [...selectedDays].sort((a, b) => a - b),
    monthday: Math.min(31, Math.max(1, Number(fMonthday.value) || 1)),
    unit: fUnit.value,
    every: Number(kind === "window" ? fWinEvery.value : fEvery.value) || 60,
    startTime: fStart.value,
    endTime: fEnd.value,
    until: fNoUntil.checked ? "" : fUntil.value,
    countdown: fCountdown.checked,
    countUnit: fCountUnit.value,
    pausedUntil: fPause.value ? new Date(fPause.value).getTime() : null,
    anchor: Date.now(),
  };

  if (kind === "once" && !editingId) {
    const [hh, mm, ss] = data.time.split(":").map(Number);
    const at = new Date(`${data.date}T00:00:00`);
    at.setHours(hh || 0, mm || 0, ss || 0, 0);
    if (!(at.getTime() > Date.now())) return toast(I18N.t("msgFutureTime"));
  }

  if (editingId) {
    const r = reminders.find((x) => x.id === editingId);
    if (r) Object.assign(r, data, { snoozeUntil: null });
  } else {
    const r = normalize({ id: uid(), enabled: true, createdAt: Date.now(), ...data });
    reminders.unshift(r);
    lastAddedId = r.id;
  }

  refreshAll();
  save();
  render();
  lastAddedId = null;
  resetForm();
  quickTitle.focus();
});

// ---------- 页内提醒浮层 ----------

const alertLayer = document.getElementById("alertLayer");
const alertClockEl = document.getElementById("alertClock");
const alertTitleEl = document.getElementById("alertTitle");
const alertMetaEl = document.getElementById("alertMeta");
const alertDoneEl = document.getElementById("alertDone");

let alertActive = null;
const alertQueue = [];

function enqueueAlert(reminder, preview = false) {
  if (!preview) {
    if (alertActive && alertActive.reminder.id === reminder.id) return;
    if (alertQueue.some((x) => x.reminder.id === reminder.id)) return;
  }
  alertQueue.push({ reminder, preview });
  if (!alertActive) showNextAlert();
}

function showNextAlert() {
  const item = alertQueue.shift();
  if (!item) {
    alertActive = null;
    alertLayer.classList.add("is-hidden");
    return;
  }
  alertActive = item;
  const r = item.reminder;
  alertTitleEl.textContent = r.title;
  alertMetaEl.textContent = `${r.tag ? `[${I18N.tag(r.tag)}] ` : ""}${stripTags(describe(r))}${item.preview ? ` · ${I18N.t("previewTag")}` : ""}`;
  alertClockEl.textContent = hhmm(new Date());
  alertLayer.classList.remove("is-hidden");
  alertDoneEl.focus();
}

function resolveAlert(action, minutes = 10) {
  if (!alertActive) return;
  const { reminder, preview } = alertActive;

  if (!preview) {
    reminder.snoozeUntil = action === "snooze" ? Date.now() + minutes * MIN : null;
    refreshNext(reminder);
    save();
    render();
  }

  alertActive = null;
  alertLayer.classList.add("is-hidden");
  setTimeout(showNextAlert, 150);
}

alertLayer.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-snooze]");
  if (btn) resolveAlert("snooze", Number(btn.dataset.snooze));
});

alertDoneEl.addEventListener("click", () => resolveAlert("done"));

document.addEventListener("keydown", (e) => {
  if (alertLayer.classList.contains("is-hidden")) return;
  if (e.key === "Enter") {
    e.preventDefault();
    resolveAlert("done");
  } else if (e.key === "Escape") {
    resolveAlert("done");
  } else if (e.key === "s" || e.key === "S") {
    resolveAlert("snooze", 10);
  }
});

document.getElementById("testAlert").addEventListener("click", () => {
  if (BACKEND) {
    invoke("preview_alert").catch(() => {});
    return;
  }
  const r = reminders[0] ? { ...reminders[0] } : normalize({ title: I18N.t("newReminder"), kind: "daily" });
  enqueueAlert(r, true);
});

// ---------- 到期检查 ----------

function checkDue() {
  const now = Date.now();
  let dirty = false;

  reminders.forEach((r) => {
    if (r.pausedUntil && r.pausedUntil <= now) {
      r.pausedUntil = null;
      refreshNext(r);
      dirty = true;
    }
    if (!r.enabled) return;
    if (BACKEND) return; // 到期触发交给 Rust 调度线程，避免重复弹窗
    if (r.pausedUntil && r.pausedUntil > now) return;
    if (r.nextAt && r.nextAt <= now) {
      enqueueAlert(r);
      r.snoozeUntil = null;
      refreshNext(r);
      dirty = true;
    }
  });

  if (dirty) {
    save();
    render();
  }
}

// ---------- 导入 / 导出 ----------

function exportJSON() {
  const payload = {
    app: "chrono",
    version: 2,
    exportedAt: new Date().toISOString(),
    reminders: reminders.map(({ nextAt, ...rest }) => rest),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `chrono-reminders-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast(I18N.t("msgExported", { n: reminders.length }));
}

const importFile = document.getElementById("importFile");

document.getElementById("exportBtn").addEventListener("click", exportJSON);
document.getElementById("importBtn").addEventListener("click", () => importFile.click());

importFile.addEventListener("change", async () => {
  const file = importFile.files && importFile.files[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const list = Array.isArray(parsed) ? parsed : parsed.reminders;
    if (!Array.isArray(list)) throw new Error("bad format");

    const map = new Map(reminders.map((r) => [r.id, r]));
    let added = 0;
    let updated = 0;
    list.map(normalize).forEach((r) => {
      if (map.has(r.id)) updated++;
      else added++;
      map.set(r.id, r);
    });
    reminders = [...map.values()];
    refreshAll();
    save();
    render();
    toast(I18N.t("msgImportDone", { a: added, u: updated }));
  } catch {
    toast(I18N.t("msgImportFail"));
  } finally {
    importFile.value = "";
  }
});

// ---------- 自定义下拉（替换原生 select 的系统白色弹层） ----------

const selectUi = [];

// 原生 select 仍是唯一数据源，这里只同步显示文字
function syncSelectLabels() {
  document.querySelectorAll(".sel").forEach((wrap) => {
    const select = wrap.querySelector("select");
    const valueEl = wrap.querySelector(".sel__value");
    if (!select || !valueEl) return;
    const opt = select.options[select.selectedIndex];
    valueEl.textContent = opt ? opt.textContent : "";
  });
}

function closeAllSelects(except) {
  selectUi.forEach((ui) => {
    if (ui.wrap !== except) ui.close();
  });
}

function enhanceSelect(select, opts = {}) {
  if (select.dataset.custom === "1") return;
  select.dataset.custom = "1";

  const wrap = document.createElement("div");
  wrap.className = "sel";
  select.parentNode.insertBefore(wrap, select);
  wrap.appendChild(select);
  select.classList.add("sel__native");
  select.tabIndex = -1;
  select.setAttribute("aria-hidden", "true");

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "sel__trigger";
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");
  trigger.innerHTML =
    '<span class="sel__value"></span>' +
    '<svg class="sel__chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  wrap.appendChild(trigger);

  // 菜单挂在 body 上，避免被面板的 clip-path 裁切
  const menu = document.createElement("div");
  menu.className = "sel__menu";
  menu.setAttribute("role", "listbox");
  document.body.appendChild(menu);

  let items = [];
  let isOpen = false;
  let active = select.selectedIndex;

  // 选项会动态变化（如新增标签），每次打开时重建列表
  function rebuild() {
    menu.textContent = "";
    items = [...select.options].map((opt, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sel__option";
      btn.setAttribute("role", "option");
      btn.style.setProperty("--i", i);

      const label = document.createElement("span");
      label.className = "sel__option-label";
      label.textContent = opt.textContent;

      const tick = document.createElement("span");
      tick.className = "sel__tick";
      tick.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg>';

      btn.append(label, tick);
      btn.addEventListener("pointerenter", () => setActive(i));
      btn.addEventListener("click", () => commit(i));
      menu.appendChild(btn);
      return btn;
    });

    if (opts.creatable) menu.appendChild(buildCreateRow());
  }

  // 标签下拉底部的「新建标签」入口
  function buildCreateRow() {
    const box = document.createElement("div");
    box.className = "sel__create";
    box.innerHTML =
      '<button type="button" class="sel__create-btn">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>' +
      `<span>${I18N.t("newTag")}</span></button>` +
      '<div class="sel__create-row is-hidden">' +
      `<input class="sel__create-input" type="text" maxlength="12" placeholder="${I18N.t("tagInputPh")}" aria-label="${I18N.t("tagInputPh")}" />` +
      `<button type="button" class="sel__create-ok">${I18N.t("add")}</button>` +
      "</div>";

    const addBtn = box.querySelector(".sel__create-btn");
    const row = box.querySelector(".sel__create-row");
    const input = box.querySelector(".sel__create-input");
    const okBtn = box.querySelector(".sel__create-ok");

    addBtn.addEventListener("click", () => {
      addBtn.classList.add("is-hidden");
      row.classList.remove("is-hidden");
      place();
      input.focus();
    });

    function submit() {
      const name = input.value.trim().slice(0, 12);
      if (!name) {
        input.focus();
        return;
      }
      if (![...select.options].some((o) => o.value === name)) {
        select.add(new Option(name, name));
      }
      select.value = name;
      select.dispatchEvent(new Event("change", { bubbles: true }));
      syncSelectLabels();
      close();
      trigger.focus();
    }

    okBtn.addEventListener("click", submit);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submit();
      } else if (e.key === "Escape") {
        e.preventDefault();
        close();
        trigger.focus();
      }
    });

    return box;
  }

  function paint() {
    const idx = select.selectedIndex;
    items.forEach((btn, i) => {
      btn.classList.toggle("is-selected", i === idx);
      btn.setAttribute("aria-selected", i === idx ? "true" : "false");
    });
  }

  function setActive(i) {
    if (!items.length) return;
    active = (i + items.length) % items.length;
    items.forEach((btn, idx) => btn.classList.toggle("is-active", idx === active));
    items[active].scrollIntoView({ block: "nearest" });
  }

  function place() {
    const r = trigger.getBoundingClientRect();
    menu.style.width = `${r.width}px`;
    const h = menu.offsetHeight;
    const below = r.bottom + 6;
    const flip = below + h > window.innerHeight - 8 && r.top - 6 - h > 8;
    menu.style.top = `${flip ? r.top - 6 - h : below}px`;
    menu.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - r.width - 8))}px`;
    menu.classList.toggle("is-up", flip);
  }

  function open() {
    if (isOpen) return;
    closeAllSelects(wrap);
    isOpen = true;
    rebuild();
    syncSelectLabels();
    paint();
    setActive(select.selectedIndex);
    menu.classList.add("is-open");
    place();
    wrap.classList.add("is-open");
    trigger.setAttribute("aria-expanded", "true");
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    menu.classList.remove("is-open");
    wrap.classList.remove("is-open");
    trigger.setAttribute("aria-expanded", "false");
  }

  function commit(i) {
    const opt = select.options[i];
    if (!opt) return;
    if (select.value !== opt.value) {
      select.value = opt.value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    }
    syncSelectLabels();
    close();
    trigger.focus();
  }

  trigger.addEventListener("click", () => (isOpen ? close() : open()));

  trigger.addEventListener("keydown", (e) => {
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        if (isOpen) setActive(active + 1);
        else open();
        break;
      case "ArrowUp":
        e.preventDefault();
        if (isOpen) setActive(active - 1);
        else open();
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        if (isOpen) commit(active);
        else open();
        break;
      case "Escape":
        if (isOpen) {
          e.preventDefault();
          close();
        }
        break;
      case "Home":
        if (isOpen) {
          e.preventDefault();
          setActive(0);
        }
        break;
      case "End":
        if (isOpen) {
          e.preventDefault();
          setActive(items.length - 1);
        }
        break;
      case "Tab":
        close();
        break;
    }
  });

  selectUi.push({ wrap, close });
  syncSelectLabels();
}

document.addEventListener("pointerdown", (e) => {
  if (e.target.closest(".sel") || e.target.closest(".sel__menu")) return;
  closeAllSelects();
});

window.addEventListener("resize", () => closeAllSelects());
window.addEventListener(
  "scroll",
  (e) => {
    if (e.target instanceof Element && e.target.closest(".sel__menu")) return;
    closeAllSelects();
  },
  true
);

document.querySelectorAll(".form select").forEach((sel) => enhanceSelect(sel, { creatable: sel.id === "fTag" }));
syncSelectLabels();

// ---------- 开机自启开关 ----------

const autostartBtn = document.getElementById("autostartBtn");
let lastAutostartOn = true;

function paintAutostart(on) {
  lastAutostartOn = !!on;
  autostartBtn.classList.toggle("is-off", !on);
  autostartBtn.setAttribute("aria-pressed", String(on));
  autostartBtn.title = on ? I18N.t("autostartOnTip") : I18N.t("autostartOffTip");
  const state = autostartBtn.querySelector("em");
  if (state) state.textContent = on ? I18N.t("autostartOn") : I18N.t("autostartOff");
}

if (BACKEND) {
  invoke("get_autostart").then((on) => paintAutostart(!!on)).catch(() => {});

  autostartBtn.addEventListener("click", () => {
    const next = autostartBtn.classList.contains("is-off");
    invoke("set_autostart", { enabled: next })
      .then(() => {
        paintAutostart(next);
        toast(next ? I18N.t("msgAutostartOn") : I18N.t("msgAutostartOff"));
      })
      .catch((err) => toast(I18N.t("msgSettingsFailed", { err })));
  });

  if (TAURI.event && TAURI.event.listen) {
    TAURI.event.listen("chrono://autostart", (event) => paintAutostart(!!event.payload)).catch(() => {});
  }
} else {
  const row = document.getElementById("autostartRow");
  if (row) row.classList.add("is-hidden");
}

// ---------- 缩放窗口时降级：暂停动画与阴影，减少整屏重绘 ----------

let resizeIdle = 0;
window.addEventListener(
  "resize",
  () => {
    const root = document.documentElement;
    root.classList.add("is-resizing");
    clearTimeout(resizeIdle);
    resizeIdle = setTimeout(() => root.classList.remove("is-resizing"), 180);
  },
  { passive: true }
);

// ---------- 启动 ----------

function bindBackend() {
  if (!BACKEND || !TAURI.event || !TAURI.event.listen) return;

  // 到期：独立弹窗由 Rust 创建，这里只推进队列状态
  TAURI.event
    .listen("chrono://due", (event) => {
      const payload = (event && event.payload) || {};
      const r = reminders.find((x) => x.id === payload.id);
      if (!r) return;
      r.snoozeUntil = null;
      refreshNext(r);
      save();
      render();
    })
    .catch(() => {});

  // 弹窗里点击「稍后 / 完成」后回写调度
  TAURI.event
    .listen("chrono://resolved", (event) => {
      const { id, action, minutes } = (event && event.payload) || {};
      const r = reminders.find((x) => x.id === id);
      if (!r) return;
      r.snoozeUntil = action === "snooze" ? Date.now() + (Number(minutes) || 10) * MIN : null;
      refreshNext(r);
      save();
      render();
    })
    .catch(() => {});
}

function applyLanguageUI() {
  const lang = I18N.get();
  document.title = I18N.t("docTitle");

  document.querySelectorAll(".lang-pick [data-lang]").forEach((btn) => {
    const on = btn.dataset.lang === lang;
    btn.classList.toggle("is-on", on);
    btn.setAttribute("aria-pressed", String(on));
  });

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = I18N.t(el.dataset.i18n);
  });
  document.querySelectorAll("[data-i18n-ph]").forEach((el) => {
    el.setAttribute("placeholder", I18N.t(el.dataset.i18nPh));
  });
  document.querySelectorAll("[data-i18n-title]").forEach((el) => {
    el.setAttribute("title", I18N.t(el.dataset.i18nTitle));
  });
  document.querySelectorAll("[data-i18n-aria]").forEach((el) => {
    el.setAttribute("aria-label", I18N.t(el.dataset.i18nAria));
  });

  document.querySelectorAll("#weekdays .wd").forEach((btn) => {
    const d = Number(btn.dataset.day);
    btn.textContent = lang === "en" ? WD_SHORT_EN[d] : WEEK[d];
  });

  document.querySelectorAll("[data-snooze]").forEach((btn) => {
    const m = btn.dataset.snooze;
    btn.textContent = lang === "en" ? `Snooze ${m}m` : `稍后 ${m} 分`;
  });

  closeAllSelects();
  syncSelectLabels();
  syncEditorHead();
  paintAutostart(lastAutostartOn);
  lastPanelDate = "";
  tickClock();
  render();
  tickUptime();
}

I18N.onChange(applyLanguageUI);

async function init() {
  if (BACKEND) {
    try {
      const remote = await invoke("load_reminders");
      if (Array.isArray(remote)) {
        reminders = remote.map(normalize);
      } else {
        // 首次运行：把浏览器 localStorage 里的旧数据迁移到 Rust 存储
        reminders = load();
        save();
      }
    } catch (err) {
      reminders = load();
      toast(I18N.t("msgLoadFailed", { err }));
    }
  } else {
    reminders = load();
  }

  refreshAll();
  applyLanguageUI();
  if (BACKEND) save();
  syncFields();
  bindBackend();
}

const t0 = Date.now();
function tickUptime() {
  const s = Math.floor((Date.now() - t0) / 1000);
  const hh = String(Math.floor(s / 3600)).padStart(2, "0");
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  document.getElementById("uptime").textContent = I18N.t("uptime", { t: `${hh}:${mm}:${ss}` });
}

init();

setInterval(() => {
  tickClock();
  checkDue();
  tickStatus();
}, 1000);

setInterval(tickUptime, 1000);
