(() => {
  const preference = matchMedia("(prefers-color-scheme: dark)");
  const key = "farvater.theme";
  let choice;
  try { choice = localStorage.getItem(key); } catch {}
  function apply() {
    const dark = choice === "dark" || (choice !== "light" && preference.matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.querySelector('meta[name="theme-color"]').content = dark ? "#000000" : "#fafafa";
    const button = document.getElementById("theme-toggle");
    if (button) {
      button.setAttribute("aria-pressed", String(dark));
      button.title = dark ? "Включить светлую тему" : "Включить тёмную тему";
      button.querySelector("use").setAttribute("href", dark ? "#i-sun" : "#i-moon");
    }
  }
  apply();
  preference.addEventListener("change", apply);
  document.addEventListener("DOMContentLoaded", () => {
    apply();
    document.getElementById("theme-toggle").addEventListener("click", () => {
      choice = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      try { localStorage.setItem(key, choice); } catch {}
      apply();
    });
  });
})();
