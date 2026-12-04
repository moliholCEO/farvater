(function riverStation() {
  "use strict";

  const id = (name) => document.getElementById(name);
  const halfHour = 30 * 60 * 1000;
  const firstTime = Date.UTC(2026, 5, 17, 13);
  // One fixed demonstration series, sampled every half hour, including both endpoints.
  const readings = [
    [17.6, 12.7], [17.8, 12.7], [18.0, 12.7], [18.1, 12.7], [18.0, 12.7],
    [17.9, 12.7], [17.7, 12.7], [17.6, 12.7], [17.4, 12.6], [17.3, 12.6],
    [17.0, 12.6], [16.9, 12.6], [16.8, 12.6], [16.7, 12.6], [16.5, 12.6],
    [16.6, 12.5], [16.5, 12.5], [16.4, 12.5], [16.4, 12.5], [16.3, 12.5],
    [16.1, 12.5], [16.0, 12.5], [15.9, 12.5], [16.0, 12.4], [15.9, 12.4],
    [15.8, 12.4], [15.8, 12.4], [15.9, 12.4], [16.0, 12.4], [16.1, 12.5],
    [16.3, 12.5], [16.4, 12.5], [16.7, 12.5], [17.0, 12.6], [17.1, 12.6],
    [17.3, 12.6], [17.6, 12.6], [17.7, 12.6], [18.0, 12.7], [18.2, 12.7],
    [18.4, 12.7], [18.7, 12.7], [18.8, 12.8], [19.0, 12.8], [19.1, 12.8],
    [19.0, 12.8], [18.9, 12.7], [18.7, 12.7], [18.6, 12.7]
  ].map(([temperature, voltage], index) => ({ time: firstTime + halfHour * index, temperature, voltage }));

  const formatDate = (options) => new Intl.DateTimeFormat("ru-RU", { timeZone: "Europe/Moscow", ...options });
  const hourFormat = formatDate({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const dayFormat = formatDate({ day: "numeric", month: "long" });
  const reportFormat = formatDate({ day: "numeric", month: "long", year: "numeric" });
  const numberFormat = new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const decimal = (n) => numberFormat.format(n);
  const tempText = (n) => `${decimal(n)} °C`;
  const reportDate = (time) => reportFormat.format(time).replace(/\s*г\.$/u, "");
  const latest = readings[readings.length - 1];

  function setText(key, value) {
    id(key).textContent = value;
  }

  function renderMetrics() {
    const change = latest.temperature - readings[readings.length - 3].temperature;
    const voltages = readings.map((r) => r.voltage);
    setText("water-value", decimal(latest.temperature));
    setText("battery-value", decimal(latest.voltage));
    setText("last-time", hourFormat.format(latest.time));
    setText("report-date", reportDate(latest.time));
    id("last-time").dateTime = new Date(latest.time).toISOString();
    id("report-date").dateTime = new Date(latest.time).toISOString().slice(0, 10);
    setText("water-change", `${change < 0 ? "−" : "+"}${tempText(Math.abs(change))}`);
    setText("battery-range", `${decimal(Math.min(...voltages))}–${decimal(Math.max(...voltages))} В`);
    drawSparkline();
  }

  // Bounded tangents keep the curve within the two adjacent measured values.
  function linePath(points) {
    const slopes = points.slice(1).map((point, i) => (point.y - points[i].y) / (point.x - points[i].x));
    const tangents = points.map((_, i) => {
      if (i === 0) return slopes[0];
      if (i === points.length - 1) return slopes[i - 1];
      const a = slopes[i - 1], b = slopes[i];
      return a * b > 0 ? 2 * a * b / (a + b) : 0;
    });
    let path = `M${points[0].x.toFixed(2)},${points[0].y.toFixed(2)}`;
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1], next = points[i];
      const dx = (next.x - prev.x) / 3;
      path += ` C${(prev.x + dx).toFixed(2)},${(prev.y + dx * tangents[i - 1]).toFixed(2)} ${(next.x - dx).toFixed(2)},${(next.y - dx * tangents[i]).toFixed(2)} ${next.x.toFixed(2)},${next.y.toFixed(2)}`;
    }
    return path;
  }

  function drawSparkline() {
    const samples = readings.slice(-17);
    const values = samples.map((s) => s.temperature);
    const min = Math.min(...values), span = Math.max(...values) - min || 1;
    const points = values.map((value, i) => ({ x: 2 + i * 113 / (values.length - 1), y: 37 - (value - min) * 29 / span }));
    const path = linePath(points);
    const end = points[points.length - 1];
    id("sparkline").innerHTML = `
      <defs><linearGradient id="spark-fill" x2="0" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#5abcb1" stop-opacity=".2"/><stop offset="1" stop-color="#5abcb1" stop-opacity=".015"/></linearGradient></defs>
      <path d="${path} L115,45 L2,45 Z" fill="url(#spark-fill)"/>
      <path d="${path}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <circle cx="${end.x}" cy="${end.y}" r="2.6" fill="#309e99"/>`;
  }

  const stage = id("chart-stage");
  const chart = id("chart");
  const tooltip = id("tooltip");
  const periodButtons = Array.from(document.querySelectorAll("[data-hours]"));
  let visibleReadings = readings;
  let points = [];
  let selection = null;

  function setPeriod(hours) {
    visibleReadings = readings.filter((r) => r.time >= latest.time - hours * 3600000);
    selection = null;
    periodButtons.forEach((button) => button.setAttribute("aria-pressed", String(Number(button.dataset.hours) === hours)));
    setText("chart-title", hours === 24 ? "Температура за сутки" : `Температура за ${hours} часов`);
    const first = visibleReadings[0].time;
    let dateLabel = reportDate(first);
    if (dayFormat.format(first) !== dayFormat.format(latest.time)) {
      dateLabel = reportFormat.formatRange(first, latest.time).replace(/\s*г\.$/u, "");
    }
    setText("chart-date", dateLabel);
    const values = visibleReadings.map((r) => r.temperature);
    setText("chart-min", tempText(Math.min(...values)));
    setText("chart-max", tempText(Math.max(...values)));
    setText("chart-mean", tempText(values.reduce((sum, value) => sum + value, 0) / values.length));
    stage.setAttribute("aria-valuemax", String(visibleReadings.length));
    drawChart();
  }

  function drawChart() {
    const width = stage.clientWidth, height = stage.clientHeight;
    if (!width || !height) return;
    const values = visibleReadings.map((r) => r.temperature);
    const min = Math.min(...values), max = Math.max(...values);
    const step = max - min < 2 ? .5 : 1;
    const floor = Math.floor(min / step) * step;
    const ceiling = Math.max(floor + step, Math.ceil(max / step) * step);
    const top = 11, bottom = height - 27;
    const left = step < 1 ? 39 : 28, right = width - 24;
    const y = (value) => bottom - (value - floor) * (bottom - top) / (ceiling - floor);
    points = values.map((value, i) => ({ x: left + (right - left) * i / (values.length - 1), y: y(value) }));
    const grid = [];
    for (let value = floor; value <= ceiling; value += step) {
      const position = y(value);
      const label = Number.isInteger(value) ? String(value) : decimal(value);
      grid.push(`<path d="M${left},${position}H${right}" fill="none" stroke="#dbe4e8" stroke-dasharray="3 4"/>
        <text x="${left - 8}" y="${position}" text-anchor="end" dy=".33em">${label}</text>`);
    }
    const intervals = width < 510 ? 3 : 6;
    for (let i = 0; i <= intervals; i++) {
      const index = Math.round(i * (values.length - 1) / intervals);
      const x = points[index].x;
      grid.push(`<path d="M${x},${top}V${bottom}" fill="none" stroke="#eaf0f2" stroke-dasharray="2 5"/>
        <text x="${x}" y="${height - 5}" text-anchor="middle">${hourFormat.format(visibleReadings[index].time)}</text>`);
    }
    const path = linePath(points);
    const end = points[points.length - 1];
    chart.setAttribute("viewBox", `0 0 ${width} ${height}`);
    chart.innerHTML = `
      <defs><linearGradient id="water-fill" x1="0" x2="0" y1="0" y2="1" gradientUnits="objectBoundingBox">
        <stop stop-color="#41b9b1" stop-opacity=".25"/><stop offset="1" stop-color="#60c5c0" stop-opacity=".035"/>
      </linearGradient></defs>
      ${grid.join("")}
      <path d="${path} L${right},${bottom} L${left},${bottom} Z" fill="url(#water-fill)"/>
      <path d="${path}" fill="none" stroke="#078f91" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="${end.x}" cy="${end.y}" r="6.8" fill="#078f91" opacity=".13"/>
      <circle cx="${end.x}" cy="${end.y}" r="4" fill="#078b8e" stroke="white" stroke-width="1.7"/>
      <g id="chart-cursor" visibility="hidden">
        <line x1="0" x2="0" y1="${top}" y2="${bottom}" stroke="#3b9299" stroke-width="1.2" stroke-dasharray="4 3"/>
        <circle r="8" fill="#189a9c" opacity=".18"/><circle r="4.6" fill="white" stroke="#007e84" stroke-width="2.6"/>
      </g>`;
    showSelection(selection);
  }

  function showSelection(index) {
    selection = index;
    const active = index ?? visibleReadings.length - 1;
    const sample = visibleReadings[active];
    const label = `${dayFormat.format(sample.time)} · ${hourFormat.format(sample.time)}`;
    stage.setAttribute("aria-valuenow", String(active + 1));
    stage.setAttribute("aria-valuetext", `${label} МСК, ${tempText(sample.temperature)}`);
    const cursor = id("chart-cursor");
    if (index === null || !cursor) {
      tooltip.hidden = true;
      if (cursor) cursor.setAttribute("visibility", "hidden");
      return;
    }
    const point = points[index];
    cursor.setAttribute("visibility", "visible");
    cursor.setAttribute("transform", `translate(${point.x},0)`);
    cursor.querySelectorAll("circle").forEach((circle) => circle.setAttribute("cy", String(point.y)));
    setText("tip-time", label);
    setText("tip-temp", tempText(sample.temperature));
    tooltip.hidden = false;
    const left = Math.min(stage.clientWidth - tooltip.offsetWidth - 3, Math.max(3, point.x - tooltip.offsetWidth / 2));
    const above = point.y - tooltip.offsetHeight - 12;
    const top = above >= 0 ? above : Math.min(stage.clientHeight - tooltip.offsetHeight, point.y + 12);
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
  }

  function selectAtPointer(event) {
    if (!points.length) return;
    const pointerX = event.clientX - stage.getBoundingClientRect().left;
    const first = points[0].x, last = points[points.length - 1].x;
    const ratio = Math.max(0, Math.min(1, (pointerX - first) / (last - first)));
    showSelection(Math.round(ratio * (points.length - 1)));
  }

  stage.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "touch" || event.buttons) selectAtPointer(event);
  });
  stage.addEventListener("pointerdown", selectAtPointer);
  stage.addEventListener("pointerleave", (event) => {
    if (event.pointerType !== "touch") showSelection(null);
  });
  stage.addEventListener("pointercancel", () => showSelection(null));
  stage.addEventListener("focus", () => showSelection(selection ?? visibleReadings.length - 1));
  stage.addEventListener("blur", () => showSelection(null));
  document.addEventListener("pointerdown", (event) => {
    if (selection !== null && !stage.contains(event.target)) showSelection(null);
  });
  stage.addEventListener("keydown", (event) => {
    const last = visibleReadings.length - 1;
    const current = selection ?? last;
    const positions = {
      ArrowLeft: current - 1, ArrowDown: current - 1,
      ArrowRight: current + 1, ArrowUp: current + 1,
      Home: 0, End: last
    };
    if (event.key === "Escape") showSelection(null);
    if (!Object.hasOwn(positions, event.key)) return;
    event.preventDefault();
    showSelection(Math.max(0, Math.min(last, positions[event.key])));
  });
  periodButtons.forEach((button) => button.addEventListener("click", () => setPeriod(Number(button.dataset.hours))));

  const newestFirst = readings.slice().reverse();
  const pageSize = 6;
  let shown = pageSize;
  function renderJournal() {
    id("records").innerHTML = newestFirst.slice(0, shown).map((r) => {
      const date = dayFormat.format(r.time);
      return `<tr>
        <td class="date-column">${reportDate(r.time)}</td>
        <td class="numeric"><time datetime="${new Date(r.time).toISOString()}">${hourFormat.format(r.time)}</time><span class="mobile-date">${date}</span></td>
        <td class="numeric temp-cell">${tempText(r.temperature)}</td>
        <td class="numeric">${decimal(r.voltage)} В</td>
      </tr>`;
    }).join("");
    setText("journal-count", `${readings.length} записей`);
    setText("shown-count", `Показано ${shown} из ${readings.length}`);
    setText("more-records", shown === readings.length ? "Свернуть" : "Показать ещё");
  }
  id("more-records").addEventListener("click", () => {
    const collapse = shown === readings.length;
    shown = collapse ? pageSize : Math.min(shown + pageSize, readings.length);
    renderJournal();
    if (collapse) id("journal-title").scrollIntoView({ block: "start" });
  });

  function drawCurrents() {
    const canvas = id("currents");
    const width = canvas.clientWidth, height = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx || !width || !height) return;
    ctx.scale(dpr, dpr);
    const ink = ctx.createLinearGradient(0, 0, width, 0);
    ink.addColorStop(0, "rgba(130, 213, 207, .03)");
    ink.addColorStop(.24, "rgba(130, 213, 207, .045)");
    ink.addColorStop(.50, "rgba(130, 213, 207, .18)");
    ink.addColorStop(.78, "rgba(130, 213, 207, .24)");
    ink.addColorStop(1, "rgba(130, 213, 207, .14)");
    ctx.strokeStyle = ink;
    const spacing = height > 240 ? 12 : 9.5;
    const count = Math.ceil(height * 2.3 / spacing);
    // Flow lines fan around bends and converge into two narrow channels.
    for (let band = -count; band <= count; band++) {
      const offset = band * spacing;
      ctx.beginPath();
      for (let x = -6; x <= width + 6; x += 5) {
        const u = x / width;
        const bend = .52 + .26 * Math.sin(u * 7.4 + .1) + .24 * Math.sin(u * 12.2 - .8)
          - .42 * Math.exp(-Math.pow((u - .63) / .16, 2));
        const spread = .77 + .25 * Math.cos(u * 9.5 - .7);
        const y = height * bend + offset * spread
          + height * .11 * Math.sin(u * 11 + band * .13) + 10 * Math.sin(u * 21 - band * .07);
        if (x === -6) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.lineWidth = band % 6 === 0 ? 1.05 : .72;
      ctx.stroke();
    }
  }

  const tabs = [id("tab-readings"), id("tab-about")];
  function syncView(scroll = false) {
    const about = location.hash === "#o-proekte";
    const view = about ? "about" : "readings";
    const changed = document.body.dataset.view !== view;
    document.body.dataset.view = view;
    id("readings").hidden = about;
    id("readings-intro").hidden = about;
    id("about").hidden = !about;
    id("about-intro").hidden = !about;
    id("buoy-caption").hidden = !about;
    id("buoy-image").alt = about ? "Эскиз измерительного буя с оранжевым поплавком и антенной на мачте" : "";
    tabs.forEach((tab) => {
      const selected = tab.getAttribute("aria-controls") === view;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
    });
    document.title = `${about ? "О проекте" : "Показания"} · Фарватер`;
    if (changed && scroll) window.scrollTo(0, 0);
    if (!about) drawChart();
  }
  tabs.forEach((tab, index) => tab.addEventListener("keydown", (event) => {
    let next;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") next = 1 - index;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = 1;
    else return;
    event.preventDefault();
    tabs[next].focus();
    location.hash = tabs[next].hash;
  }));
  document.querySelector(".skip-link").addEventListener("click", (event) => {
    event.preventDefault();
    id("main").focus();
    id("main").scrollIntoView({ block: "start" });
  });
  window.addEventListener("hashchange", () => syncView(true));
  renderMetrics();
  renderJournal();
  setPeriod(24);
  syncView();
  new ResizeObserver(drawChart).observe(stage);
  new ResizeObserver(drawCurrents).observe(id("currents"));
})();
