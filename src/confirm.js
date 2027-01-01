// 关闭确认：取消 / 隐藏到托盘 / 退出主程序

const invoke =
  window.__TAURI__ && window.__TAURI__.core && window.__TAURI__.core.invoke
    ? window.__TAURI__.core.invoke.bind(window.__TAURI__.core)
    : null;

let done = false;

function choose(choice) {
  if (done) return;
  done = true;
  if (invoke) {
    invoke("close_choice", { choice }).catch(() => {
      done = false;
    });
  }
}

document.querySelectorAll("[data-choice]").forEach((btn) => {
  btn.addEventListener("click", () => choose(btn.dataset.choice));
});

document.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (event.key === "Escape") choose("cancel");
  else if (key === "m") choose("minimize");
  else if (key === "q") choose("exit");
});
