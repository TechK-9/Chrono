// 倒计时窗口：读取任务数据，按每个任务设定的最大单位实时显示下次触发倒计时。

const TAURI = typeof window !== "undefined" ? window.__TAURI__ : null;
const invoke = TAURI && TAURI.core && TAURI.core.invoke ? TAURI.core.invoke.bind(TAURI.core) : null;
const BACKEND = !!invoke;

const I18N = window.ChronoI18n;
const KEY = "chrono.reminders";
const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

const CARD_W = 236;
const CARD_GAP = 8;
const WINDOW_PAD = 38;
const WINDOW_H = 132;
const MAX_VISIBLE = 3;

const listEl = document.getElementById("cdList");
const emptyEl = document.getElementById("cdEmpty");

// 单任务窗口：从窗口标签 countdown-<id> 或 URL ?task=<id> 识别
function detectTaskId() {
  const fromQuery = new URLSearchParams(location.search).get("task");
  if (fromQuery) return fromQuery;
  if (BACKEND && TAURI.window && TAURI.window.getCurrentWindow) {
    try {
      const label = TAURI.window.getCurrentWindow().label || "";
      if (label.startsWith("countdown-")) return label.slice("countdown-".length);
    } catch {
      /* 忽略 */
    }
  }
  return "";
}

const taskId = detectTaskId();

let items = [];
let rows = [];
let lastWidth = 0;

const pad = (v) => String(v).padStart(2, "0");

function hhmm(d) {
  return d.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false });
}

function modeText(r) {
  if (I18N.get() === "en") {
    if (r.kind === "daily") return `Daily ${r.time || "09:00"}`;
    if (r.kind === "once") return `Once ${r.date || "--"} ${r.time || ""}`.trim();
    if (r.kind === "every") {
      const n = r.every || 60;
      const u = r.unit === "hour" ? (n === 1 ? "hr" : "hrs") : "min";
      return `Every ${n} ${u}`;
    }
    if (r.kind === "weekly") return `Weekly ${r.time || "09:00"}`;
    if (r.kind === "monthly") return `Monthly day ${r.monthday || 1} ${r.time || "09:00"}`;
    if (r.kind === "window") return `${r.startTime || "09:00"}–${r.endTime || "18:00"} every ${r.every || 60}m`;
    return "Reminder";
  }

  if (r.kind === "daily") return `每天 ${r.time || "09:00"}`;
  if (r.kind === "once") return `一次性 ${r.date || "--"} ${r.time || ""}`.trim();
  if (r.kind === "every") return `每 ${r.every || 60} ${r.unit === "hour" ? "小时" : "分钟"}`;
  if (r.kind === "weekly") return `每周 ${r.time || "09:00"}`;
  if (r.kind === "monthly") return `每月 ${r.monthday || 1} 号 ${r.time || "09:00"}`;
  if (r.kind === "window") return `每天 ${r.startTime || "09:00"}–${r.endTime || "18:00"} 每 ${r.every || 60} 分`;
  return "提醒";
}

// 按自然月计算整月数，剩余毫秒用于显示天数
function monthsBetween(fromMs, toMs) {
  const from = new Date(fromMs);
  const to = new Date(toMs);
  let months = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
  const anchor = new Date(fromMs);
  anchor.setMonth(anchor.getMonth() + months);
  if (anchor.getTime() > toMs) {
    months -= 1;
    anchor.setMonth(anchor.getMonth() - 1);
  }
  return { months: Math.max(0, months), rest: Math.max(0, toMs - anchor.getTime()) };
}

// 按「最大单位」向下取两级，数字与单位分开返回，保证同一行同样大小
function formatCountdown(targetMs, unit, nowMs) {
  const ms = targetMs - nowMs;
  if (!(ms > 0)) {
    return { value: "00", unit: I18N.t("cdSec"), extraValue: "", extraUnit: "", due: true };
  }

  if (unit === "month") {
    const { months, rest } = monthsBetween(nowMs, targetMs);
    if (months > 0) {
      const days = Math.floor(rest / DAY);
      const hours = Math.floor(rest / HOUR);
      return {
        value: pad(months),
        unit: I18N.t("cdMo"),
        extraValue: pad(days > 0 ? days : hours),
        extraUnit: days > 0 ? I18N.t("cdDay") : I18N.t("cdHour"),
      };
    }
  }

  if (unit === "month" || unit === "day") {
    const days = Math.floor(ms / DAY);
    if (days > 0) {
      return {
        value: pad(days),
        unit: I18N.t("cdDay"),
        extraValue: pad(Math.floor((ms % DAY) / HOUR)),
        extraUnit: I18N.t("cdHour"),
      };
    }
  }

  if (unit !== "minute") {
    const hours = Math.floor(ms / HOUR);
    if (hours > 0) {
      return {
        value: pad(hours),
        unit: I18N.t("cdHour"),
        extraValue: pad(Math.floor((ms % HOUR) / MIN)),
        extraUnit: I18N.t("cdMin"),
      };
    }
  }

  const mins = Math.floor(ms / MIN);
  if (mins > 0) {
    return {
      value: pad(mins),
      unit: I18N.t("cdMinFull"),
      extraValue: pad(Math.floor((ms % MIN) / SEC)),
      extraUnit: I18N.t("cdSec"),
    };
  }

  return { value: pad(Math.floor(ms / SEC)), unit: I18N.t("cdSec"), extraValue: "", extraUnit: "" };
}

function buildRow(r) {
  const li = document.createElement("li");
  li.className =
    "cd-item" +
    (r.level === "important" ? " level-important" : r.level === "critical" ? " level-critical" : "");

  const top = document.createElement("div");
  top.className = "cd-item__top";
  const title = document.createElement("span");
  title.className = "cd-item__title";
  title.textContent = r.title || "提醒";
  top.appendChild(title);
  if (r.tag) {
    const tag = document.createElement("span");
    tag.className = "cd-item__tag";
    tag.textContent = r.tag;
    top.appendChild(tag);
  }

  const mid = document.createElement("div");
  mid.className = "cd-item__mid";
  const value = document.createElement("span");
  value.className = "cd-item__value";
  const unit = document.createElement("span");
  unit.className = "cd-item__unit";
  const extraValue = document.createElement("span");
  extraValue.className = "cd-item__extra-value";
  const extraUnit = document.createElement("span");
  extraUnit.className = "cd-item__extra-unit";
  mid.append(value, unit, extraValue, extraUnit);

  const bottom = document.createElement("div");
  bottom.className = "cd-item__bottom";
  bottom.textContent = modeText(r);

  li.append(top, mid, bottom);
  listEl.appendChild(li);

  return { r, li, value, unit, extraValue, extraUnit, bottom };
}

// 窗口宽度随任务数量收缩，避免大片空白
function applyWindowSize(count) {
  if (!BACKEND) return;
  let width;
  if (taskId) {
    width = CARD_W + WINDOW_PAD;
  } else if (count === 0) {
    width = 320;
  } else {
    const visible = Math.min(count, MAX_VISIBLE);
    width = visible * CARD_W + (visible - 1) * CARD_GAP + WINDOW_PAD;
  }
  if (Math.abs(width - lastWidth) < 1) return;
  lastWidth = width;
  invoke("set_countdown_size", { width, height: WINDOW_H }).catch(() => {});
}

function build() {
  const source = taskId ? items.filter((r) => r.id === taskId) : items;
  const active = source
    .filter((r) => r && r.countdown === true)
    .sort((a, b) => (Number(a.nextAt) || Infinity) - (Number(b.nextAt) || Infinity));

  listEl.textContent = "";
  rows = active.map(buildRow);

  emptyEl.classList.toggle("is-hidden", active.length > 0);
  if (taskId) {
    document.body.dataset.level = (rows[0] && rows[0].r.level) || "normal";
  }
  applyWindowSize(active.length);

  tick();
}

function tick() {
  const now = Date.now();

  rows.forEach(({ r, li, value, unit, extraValue, extraUnit, bottom }) => {
    li.classList.remove("is-due");
    const nextAt = Number(r.nextAt) || 0;

    const render = (v, u, ev, eu, sub) => {
      value.textContent = v;
      unit.textContent = u;
      extraValue.textContent = ev;
      extraUnit.textContent = eu;
      extraValue.hidden = !ev;
      extraUnit.hidden = !eu;
      bottom.textContent = sub;
    };

    if (!r.enabled) {
      li.classList.add("is-off");
      render("—", I18N.t("cdPaused"), "", "", modeText(r));
      return;
    }

    if (r.pausedUntil && r.pausedUntil > now) {
      li.classList.add("is-off");
      render("—", I18N.t("cdPausing"), "", "", `${I18N.t("cdResume")} ${hhmm(new Date(r.pausedUntil))} · ${modeText(r)}`);
      return;
    }

    li.classList.remove("is-off");

    if (!nextAt) {
      render("—", I18N.t("cdNone"), "", "", modeText(r));
      return;
    }

    const fmt = formatCountdown(nextAt, r.countUnit || "day", now);
    if (fmt.due) li.classList.add("is-due");
    render(fmt.value, fmt.unit, fmt.extraValue, fmt.extraUnit, `${I18N.t("cdNext")} ${hhmm(new Date(nextAt))} · ${modeText(r)}`);
  });
}

async function load() {
  if (BACKEND) {
    try {
      const list = await invoke("load_reminders");
      if (Array.isArray(list)) items = list;
    } catch {
      items = [];
    }
  } else {
    try {
      const raw = localStorage.getItem(KEY);
      items = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(items)) items = [];
    } catch {
      items = [];
    }
  }
  build();
}

document.getElementById("closeBtn").addEventListener("click", () => {
  if (BACKEND) {
    invoke("close_countdown_window").catch(() => {});
  } else {
    window.close();
  }
});

// 整块窗口都可拖动，关闭按钮除外
const dragBar = document.querySelector(".cd");
if (dragBar) {
  dragBar.addEventListener("mousedown", (e) => {
    if (e.button !== 0 || e.target.closest("#closeBtn")) return;
    if (BACKEND && TAURI.window && TAURI.window.getCurrentWindow) {
      TAURI.window.getCurrentWindow().startDragging().catch(() => {});
    }
  });
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (BACKEND) invoke("close_countdown_window").catch(() => {});
    else window.close();
  }
});

// 主窗口保存后广播最新数据
if (BACKEND && TAURI.event && TAURI.event.listen) {
  TAURI.event
    .listen("chrono://reminders-sync", (event) => {
      const list = event && event.payload;
      if (Array.isArray(list)) {
        items = list;
        build();
      }
    })
    .catch(() => {});

  // 兜底：窗口打开期间每 5 秒拉一次，避免漏掉事件
  setInterval(() => {
    invoke("load_reminders")
      .then((list) => {
        if (!Array.isArray(list)) return;
        const before = JSON.stringify(items.map((r) => [r.id, r.nextAt, r.countdown, r.countUnit, r.enabled, r.pausedUntil]));
        const after = JSON.stringify(list.map((r) => [r.id, r.nextAt, r.countdown, r.countUnit, r.enabled, r.pausedUntil]));
        if (before !== after) {
          items = list;
          build();
        }
      })
      .catch(() => {});
  }, 5000);
} else {
  window.addEventListener("storage", (e) => {
    if (e.key === KEY) load();
  });
}

setInterval(tick, 1000);

function applyCdStatic() {
  const sig = emptyEl.querySelector(".cd__empty-sig");
  const hint = emptyEl.querySelector(".cd__empty-hint");
  if (sig) sig.textContent = I18N.t(taskId ? "cdEmptyTaskSig" : "cdEmptySig");
  if (hint) hint.textContent = I18N.t(taskId ? "cdEmptyTaskHint" : "cdEmptyHint");
  document.title = I18N.get() === "en" ? "Chrono // Countdown" : "Chrono // 倒计时";
}

I18N.onChange(() => {
  applyCdStatic();
  build();
});
applyCdStatic();

load();
