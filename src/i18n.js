// Chrono 多语言模块（简体中文 / English），主窗口、提醒弹窗、倒计时窗共享并实时同步
(function () {
  const LANG_KEY = "chrono.lang";
  const TAURI = typeof window !== "undefined" ? window.__TAURI__ : null;

  const DICT = {
    zh: {
      docTitle: "Chrono // 提醒终端",
      viewGroup: "视图",
      viewAll: "全部提醒",
      viewToday: "今天",
      viewUpcoming: "即将触发",
      tagGroup: "标签",
      newTag: "新建标签",
      tagNamePh: "标签名称，回车确认",
      tagInputPh: "标签名称",
      settings: "设置",
      close: "关闭",
      localRunning: "本地调度运行中",
      uptime: "运行时长 {t}",
      newReminder: "新建提醒",
      editReminder: "编辑提醒",
      nextLabel: "下一次触发",
      noNextTrigger: "暂无待触发提醒",

      quickPh: "快速输入任务名称，回车创建…",
      qDaily: "每天",
      qEvery30: "每 30 分",
      qEvery60: "每 1 小时",
      qOnce: "今天",
      add: "添加",
      moreSetup: "按当前设置详细配置",

      emptyTagTitle: "该标签下暂无提醒",
      emptyTodayTitle: "今天暂无待触发提醒",
      emptyUpcomingTitle: "暂无即将触发的提醒",
      emptyAllTitle: "暂无提醒",
      emptyTagHint: "标签「{tag}」下暂无任务，新建任务会自动归入此标签",
      emptyHint: "点击右上角「新建提醒」或在下方输入任务名称快速创建",

      paused: "已暂停",
      pausedUntil: "暂停至",
      doneState: "已完成",
      endedState: "已结束",
      snoozedUntil: "稍后至",
      untilPrefix: "至",
      longTerm: "长期有效",
      enableReminder: "启用提醒",
      pauseReminder: "暂停提醒",
      openCountdown: "打开倒计时窗口",
      moreActions: "更多操作",
      deleteReminder: "删除提醒",
      levelNormal: "普通",
      levelImportant: "重要",
      levelCritical: "非常重要",

      kindOnce: "一次性",
      kindDaily: "每天",
      kindWeekly: "每周",
      kindMonthly: "每月",
      kindEvery: "固定间隔",
      kindWindow: "时段内重复",

      modalSub: "配置触发时间、重复规则与提醒行为",
      fTitle: "标题",
      fTitlePh: "例如：喝水、站立拉伸、提交周报",
      fKind: "重复模式",
      fTag: "标签",
      noTag: "无标签",
      fTime: "时间",
      fDate: "日期",
      fMonthday: "每月几号",
      fEvery: "间隔",
      fWeekday: "星期",
      fStart: "开始",
      fEnd: "结束",
      fWinEvery: "间隔（分钟）",
      chipEvery30: "每 30 分钟",
      chipEvery60: "每 1 小时",
      chipDaily9: "每天 09:00",
      chipDaily21: "每天 21:00",
      chipWorkdays: "工作日 09:00",
      advanced: "高级选项",
      advancedHint: "等级 / 截止 / 暂停 / 倒计时",
      levelLabel: "等级",
      untilLabel: "截止日期",
      noUntil: "无截止日期",
      pauseUntilLabel: "暂停至",
      cdLabel: "倒计时",
      showCountdown: "显示倒计时",
      maxUnit: "最大单位",
      unitMonth: "月",
      unitDay: "天",
      unitHour: "小时",
      unitMinute: "分钟",
      cancel: "取消",
      createReminder: "建立提醒",
      saveChanges: "保存修改",

      settingsSub: "通用偏好与数据管理",
      langLabel: "语言",
      langDesc: "选择界面显示语言",
      autostart: "开机自启",
      autostartDesc: "登录系统后自动在后台运行",
      autostartOn: "已开启",
      autostartOff: "已关闭",
      autostartOnTip: "开机自启已开启，点击关闭",
      autostartOffTip: "开机自启已关闭，点击开启",
      testAlertTitle: "提醒弹窗预览",
      testAlertDesc: "预览到点弹出的独立提醒窗口",
      testAlertBtn: "预览",
      dataLabel: "数据备份",
      dataDesc: "将提醒导出为 JSON，或从备份文件恢复",
      exportBtn: "导出 JSON",
      importBtn: "导入 JSON",

      msgSaveFailed: "保存失败：{err}",
      msgOpenCdFailed: "打开倒计时失败：{err}",
      msgFutureTime: "提醒时间需晚于当前时间",
      msgSelectWeekday: "请至少选择一个星期",
      msgEndAfterStart: "结束时间需晚于开始时间",
      msgWinInterval: "时段间隔需大于 0 分钟",
      msgSelectDate: "请选择提醒日期",
      msgExported: "已导出 {n} 条提醒",
      msgImportDone: "导入完成：新增 {a} 条，覆盖 {u} 条",
      msgImportFail: "导入失败：文件格式不正确",
      msgAutostartOn: "已开启开机自启",
      msgAutostartOff: "已关闭开机自启",
      msgSettingsFailed: "设置失败：{err}",
      msgLoadFailed: "读取本地数据失败：{err}",
      previewTag: "界面预览",
      alertBadge: "到点提醒",

      "tag_工作": "工作",
      "tag_健康": "健康",
      "tag_学习": "学习",
      "tag_生活": "生活",

      aTagHead: "提醒系统",
      aIncoming: "信号接入",
      aLocalTime: "本地时间",
      aTagLabel: "标签",
      aModeLabel: "模式",
      aSnooze: "稍后 10 分钟",
      aDone: "完成确认",
      aSerial: "编号",
      aSnoozed: "已推迟 ▸ +{m} 分钟",
      aConfirmed: "信号已确认",
      aDaily: "每日",
      aInterval: "间隔",
      aWindow: "时段",
      aNoTag: "无标签",

      cdEmptySig: "暂无倒计时",
      cdEmptyHint: "在任务的高级选项里开启",
      cdEmptyTaskSig: "未开启倒计时",
      cdEmptyTaskHint: "在该任务的高级选项里开启",
      cdPaused: "已暂停",
      cdPausing: "暂停中",
      cdResume: "恢复",
      cdNone: "无排期",
      cdNext: "下次",
      cdMo: "个月",
      cdDay: "天",
      cdHour: "小时",
      cdMinFull: "分钟",
      cdMin: "分",
      cdSec: "秒",
    },
    en: {
      docTitle: "Chrono",
      viewGroup: "VIEWS",
      viewAll: "All",
      viewToday: "Today",
      viewUpcoming: "Upcoming",
      tagGroup: "TAGS",
      newTag: "New Tag",
      tagNamePh: "Tag name, Enter to add",
      tagInputPh: "Tag name",
      settings: "Settings",
      close: "Close",
      localRunning: "Local scheduler active",
      uptime: "Uptime {t}",
      newReminder: "New Reminder",
      editReminder: "Edit Reminder",
      nextLabel: "NEXT TRIGGER",
      noNextTrigger: "No upcoming reminders",

      quickPh: "Quick add a task, press Enter…",
      qDaily: "Daily",
      qEvery30: "Every 30m",
      qEvery60: "Every 1h",
      qOnce: "Today",
      add: "Add",
      moreSetup: "Configure with more options",

      emptyTagTitle: "No reminders under this tag",
      emptyTodayTitle: "Nothing scheduled today",
      emptyUpcomingTitle: "No upcoming reminders",
      emptyAllTitle: "No reminders yet",
      emptyTagHint: 'No tasks in "{tag}". New tasks will be added to this tag.',
      emptyHint: 'Click "New Reminder" at top right, or type below to add quickly',

      paused: "Paused",
      pausedUntil: "Paused until",
      doneState: "Done",
      endedState: "Ended",
      snoozedUntil: "Snoozed until",
      untilPrefix: "Until",
      longTerm: "No end date",
      enableReminder: "Enable reminder",
      pauseReminder: "Pause reminder",
      openCountdown: "Open countdown window",
      moreActions: "More actions",
      deleteReminder: "Delete reminder",
      levelNormal: "Normal",
      levelImportant: "Important",
      levelCritical: "Critical",

      kindOnce: "Once",
      kindDaily: "Daily",
      kindWeekly: "Weekly",
      kindMonthly: "Monthly",
      kindEvery: "Interval",
      kindWindow: "Time window",

      modalSub: "Configure schedule, repeat rules and behavior",
      fTitle: "Title",
      fTitlePh: "e.g. Drink water, Stretch, Weekly report",
      fKind: "Repeat",
      fTag: "Tag",
      noTag: "No tag",
      fTime: "Time",
      fDate: "Date",
      fMonthday: "Day of month",
      fEvery: "Interval",
      fWeekday: "Weekdays",
      fStart: "Start",
      fEnd: "End",
      fWinEvery: "Every (min)",
      chipEvery30: "Every 30 min",
      chipEvery60: "Every 1 hour",
      chipDaily9: "Daily 09:00",
      chipDaily21: "Daily 21:00",
      chipWorkdays: "Weekdays 09:00",
      advanced: "Advanced",
      advancedHint: "Level / Due / Pause / Countdown",
      levelLabel: "Level",
      untilLabel: "Due date",
      noUntil: "No due date",
      pauseUntilLabel: "Pause until",
      cdLabel: "Countdown",
      showCountdown: "Show countdown",
      maxUnit: "Max unit",
      unitMonth: "Month",
      unitDay: "Day",
      unitHour: "Hour",
      unitMinute: "Minute",
      cancel: "Cancel",
      createReminder: "Create",
      saveChanges: "Save Changes",

      settingsSub: "Preferences and data management",
      langLabel: "Language",
      langDesc: "Interface display language",
      autostart: "Launch at startup",
      autostartDesc: "Run automatically in the background after login",
      autostartOn: "On",
      autostartOff: "Off",
      autostartOnTip: "Autostart is on, click to turn off",
      autostartOffTip: "Autostart is off, click to turn on",
      testAlertTitle: "Alert preview",
      testAlertDesc: "Preview the standalone window shown at trigger time",
      testAlertBtn: "Preview",
      dataLabel: "Data backup",
      dataDesc: "Export reminders to JSON or restore from a backup file",
      exportBtn: "Export JSON",
      importBtn: "Import JSON",

      msgSaveFailed: "Save failed: {err}",
      msgOpenCdFailed: "Failed to open countdown: {err}",
      msgFutureTime: "Reminder time must be later than now",
      msgSelectWeekday: "Select at least one weekday",
      msgEndAfterStart: "End time must be after start time",
      msgWinInterval: "Interval must be greater than 0 minutes",
      msgSelectDate: "Please choose a date",
      msgExported: "Exported {n} reminders",
      msgImportDone: "Import complete: {a} added, {u} updated",
      msgImportFail: "Import failed: invalid file format",
      msgAutostartOn: "Autostart enabled",
      msgAutostartOff: "Autostart disabled",
      msgSettingsFailed: "Setting failed: {err}",
      msgLoadFailed: "Failed to read local data: {err}",
      previewTag: "Preview",
      alertBadge: "Reminder",

      "tag_工作": "Work",
      "tag_健康": "Health",
      "tag_学习": "Study",
      "tag_生活": "Life",

      aTagHead: "REMINDER",
      aIncoming: "INCOMING",
      aLocalTime: "LOCAL TIME",
      aTagLabel: "TAG",
      aModeLabel: "MODE",
      aSnooze: "Snooze 10 min",
      aDone: "Done",
      aSerial: "ID",
      aSnoozed: "Snoozed +{m} min",
      aConfirmed: "Confirmed",
      aDaily: "Daily",
      aInterval: "Every",
      aWindow: "Window",
      aNoTag: "No tag",

      cdEmptySig: "No countdowns",
      cdEmptyHint: "Enable countdown in task advanced options",
      cdEmptyTaskSig: "Countdown off",
      cdEmptyTaskHint: "Enable it in this task's advanced options",
      cdPaused: "Paused",
      cdPausing: "Paused",
      cdResume: "Resumes",
      cdNone: "Unscheduled",
      cdNext: "Next",
      cdMo: "mo",
      cdDay: "d",
      cdHour: "h",
      cdMinFull: "min",
      cdMin: "m",
      cdSec: "s",
    },
  };

  let current = readStored();
  const listeners = new Set();

  function readStored() {
    try {
      return localStorage.getItem(LANG_KEY) === "en" ? "en" : "zh";
    } catch {
      return "zh";
    }
  }

  function t(key, vars) {
    const table = DICT[current] || DICT.zh;
    let s = table[key] != null ? table[key] : DICT.zh[key] != null ? DICT.zh[key] : key;
    if (vars) {
      Object.keys(vars).forEach((k) => {
        s = s.split(`{${k}}`).join(String(vars[k]));
      });
    }
    return s;
  }

  function tag(name) {
    if (!name) return t("noTag");
    const key = `tag_${name}`;
    return (DICT.zh[key] && t(key)) || name;
  }

  function notify() {
    document.documentElement.lang = current === "en" ? "en" : "zh-CN";
    listeners.forEach((fn) => {
      try {
        fn(current);
      } catch (e) {
        console.error(e);
      }
    });
  }

  function set(next) {
    next = next === "en" ? "en" : "zh";
    try {
      localStorage.setItem(LANG_KEY, next);
    } catch {
      /* 忽略存储异常 */
    }
    current = next;
    if (TAURI && TAURI.event && TAURI.event.emit) {
      TAURI.event.emit("chrono://lang-change", next).catch(() => {});
    }
    notify();
  }

  function applyExternal(next) {
    next = next === "en" ? "en" : "zh";
    if (next === current) return;
    current = next;
    notify();
  }

  function onChange(fn) {
    listeners.add(fn);
  }

  window.addEventListener("storage", (e) => {
    if (e.key === LANG_KEY) applyExternal(e.newValue);
  });

  if (TAURI && TAURI.event && TAURI.event.listen) {
    TAURI.event.listen("chrono://lang-change", (ev) => {
      const v = ev && ev.payload;
      if (v === "en" || v === "zh") applyExternal(v);
    }).catch(() => {});
  }

  document.documentElement.lang = current === "en" ? "en" : "zh-CN";

  window.ChronoI18n = { get: () => current, set, t, tag, onChange };
})();
