// Настройки объявления. Даты указываются с московским смещением +03:00.
const announcement = {
  enabled: true,
  text: "Восточный вход временно закрыт. Пройти к пляжу можно через главный вход",
  publishedAt: "2026-12-05T09:00:00+03:00",
  expiresAt: "2027-01-01T00:00:00+03:00", // null — показывать без ограничения срока
  demo: true
};

(() => {
  const banner = document.getElementById("admin-notice");
  const start = Date.parse(announcement.publishedAt);
  const end = announcement.expiresAt === null ? Infinity : Date.parse(announcement.expiresAt);
  const text = announcement.text.trim();
  if (!announcement.enabled || !text || !Number.isFinite(start) || !(end > start)) return;

  const stamp = banner.querySelector("time");
  stamp.dateTime = announcement.publishedAt;
  stamp.textContent = new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Europe/Moscow", day: "numeric", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).format(start) + " МСК";
  banner.querySelector(".notice-text").textContent = text;
  banner.querySelector(".demo").hidden = !announcement.demo;

  let timer;
  function updateVisibility() {
    clearTimeout(timer);
    const now = Date.now();
    banner.hidden = now < start || now >= end;
    const next = now < start ? start : end;
    if (Number.isFinite(next) && next > now) {
      timer = setTimeout(updateVisibility, Math.min(next - now, 2147483647));
    }
  }
  updateVisibility();
  window.addEventListener("pageshow", updateVisibility);
  document.addEventListener("visibilitychange", updateVisibility);
})();
