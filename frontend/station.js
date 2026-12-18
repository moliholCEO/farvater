(function riverStation() {
  "use strict";

  const id = (name) => document.getElementById(name);
  const hourMs = 3600000;
  const noData = "Нет данных";
  const byTime = new Map();
  for (const sample of stationData.readings) {
    if (Number.isFinite(sample?.time)) byTime.set(sample.time, sample);
  }
  const readings = Array.from(byTime.values()).sort((a, b) => a.time - b.time);
  const latest = readings.at(-1);
  const formatDate = (options) => new Intl.DateTimeFormat("ru-RU", { timeZone: "Europe/Moscow", ...options });
  const hourFormat = formatDate({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const dayFormat = formatDate({ day: "numeric", month: "long" });
  const reportFormat = formatDate({ day: "numeric", month: "long", year: "numeric" });
  const numberFormat = new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const mmHgPerHpa = 0.75006;
  const decimal = (n) => numberFormat.format(n);
  const tempText = (n) => Number.isFinite(n) ? `${decimal(n)} °C` : noData;
  const reportDate = (time) => reportFormat.format(time).replace(/\s*г\.$/u, "");

  function setText(key, value) {
    id(key).textContent = value;
  }

  function renderTemperature(key, value) {
    const element = id(key);
    const missing = !Number.isFinite(value);
    element.textContent = missing ? noData : decimal(value);
    element.parentElement.querySelector(".unit").hidden = missing;
    element.parentElement.classList.toggle("no-reading", missing);
  }

  function renderMetrics() {
    id("demo-label").hidden = stationData.mode !== "demo";
    renderTemperature("water-value", latest?.temperature);
    renderTemperature("air-value", latest?.airTemperature);
    setText("pressure-value", Number.isFinite(latest?.pressure) ? decimal(latest.pressure * mmHgPerHpa) : noData);
    id("pressure-value").nextElementSibling.hidden = !Number.isFinite(latest?.pressure);
    id("pressure-value").parentElement.classList.toggle("no-reading", !Number.isFinite(latest?.pressure));
    const previous = latest && byTime.get(latest.time - hourMs);
    renderHourlyChange(id("hourly-change"), latest?.temperature, previous?.temperature);
    renderHourlyChange(id("air-hourly-change"), latest?.airTemperature, previous?.airTemperature);
    if (!latest) return;
    const timeLabel = `${reportDate(latest.time)}, ${hourFormat.format(latest.time)} МСК`;
    setText("last-time", timeLabel);
    id("last-time").dateTime = new Date(latest.time).toISOString();
  }

  function setupExtraReadings() {
    const units = { currentSpeed: "м/с", ph: "", tds: "мг/л", humidity: "%" };
    const formatter = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 6 });
    const toggle = id("extra-readings-toggle");
    const panel = id("extra-readings-panel");
    for (const output of panel.querySelectorAll("[data-reading]")) {
      const key = output.dataset.reading;
      const sample = readings.findLast((reading) => Number.isFinite(reading[key]));
      output.toggleAttribute("data-missing", !sample);
      if (!sample) continue;
      const unit = key === "turbidity"
        ? sample.turbidityUnit || stationData.units?.turbidity
        : units[key];
      output.textContent = unit
        ? `${formatter.format(sample[key])} ${unit}`
        : formatter.format(sample[key]);
    }

    toggle.addEventListener("click", () => {
      const expanded = toggle.getAttribute("aria-expanded") === "false";
      toggle.setAttribute("aria-expanded", String(expanded));
      toggle.firstElementChild.textContent = expanded ? "Свернуть" : "Все показания";
      panel.inert = !expanded;
    });
  }

  function renderHourlyChange(note, current, previous) {
    const hasPair = Number.isFinite(current) && Number.isFinite(previous);
    const value = note.querySelector(".change-value");
    value.hidden = !hasPair;
    note.lastElementChild.textContent = hasPair ? "за час" : "Нет данных за час";
    if (!hasPair) return;
    const delta = Math.round((current - previous) * 10) / 10;
    note.classList.toggle("rising", delta > 0);
    value.querySelector("use").setAttribute("href", delta === 0 ? "#i-flat" : "#i-down");
    const sign = delta < 0 ? "−" : delta > 0 ? "+" : "";
    value.lastElementChild.textContent = sign + tempText(Math.abs(delta));
  }

  // Split on an explicit missing value or a skipped scheduled measurement.
  function measurementRuns(samples, sensor) {
    const runs = [];
    let run = null;
    for (const sample of samples) {
      if (!Number.isFinite(sample[sensor])) {
        run = null;
        continue;
      }
      if (!run || sample.time - run.at(-1).time > stationData.intervalMs * 1.5) {
        run = [];
        runs.push(run);
      }
      run.push(sample);
    }
    return runs;
  }

  function projectRuns(runs, sensor, x, y) {
    return runs.map((run) => run.map((sample) => ({ x: x(sample.time), y: y(sample[sensor]) })));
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

  function curveMarkup(runs, bottom, fillId, color, thickness) {
    return runs.map((run) => {
      const first = run[0], end = run.at(-1);
      if (run.length === 1) return `<circle class="single-sample" cx="${first.x}" cy="${first.y}" r="${thickness}" fill="${color}"/>`;
      const path = linePath(run);
      return `<path d="${path} L${end.x},${bottom} L${first.x},${bottom} Z" fill="url(#${fillId})"/>
        <path class="series-line" d="${path}" fill="none" stroke="${color}" stroke-width="${thickness}" stroke-linejoin="round" stroke-linecap="round"/>`;
    }).join("");
  }

  const stage = id("chart-stage");
  const chart = id("chart");
  const tooltip = id("tooltip");
  const sensorNames = { temperature: "воды", airTemperature: "воздуха" };
  const sensorButtons = Array.from(document.querySelectorAll("[data-sensor]"));
  const periodButtons = Array.from(document.querySelectorAll("[data-hours]"));
  let sensor = "temperature";
  let hours = 24;
  let startTime, axisLeft, axisRight;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const daySamples = readings.filter((sample) => sample.time >= latest.time - 24 * hourMs);
  let seriesRuns = [], seriesSamples = [], visibleReadings = [], points = [];
  let displayHours = hours;
  let zoomFrame = 0;
  let selection = null;

  const groups = document.querySelectorAll(".chart-controls .periods");
  function alignIndicators() {
    for (const group of groups) {
      const button = group.querySelector('[aria-pressed="true"]');
      if (!button.offsetWidth) continue;
      group.style.setProperty("--indicator-x", button.offsetLeft + "px");
      group.style.setProperty("--indicator-width", button.offsetWidth + "px");
    }
  }
  const controlSizes = new ResizeObserver(alignIndicators);
  for (const button of [...sensorButtons, ...periodButtons]) controlSizes.observe(button);

  function periodLabel(start, end) {
    const firstDay = dayFormat.format(start), lastDay = dayFormat.format(end);
    const firstHour = hourFormat.format(start), lastHour = hourFormat.format(end);
    return firstDay === lastDay
      ? `${lastDay} · ${firstHour}–${lastHour} МСК`
      : `${firstDay}, ${firstHour} — ${lastDay}, ${lastHour} МСК`;
  }

  function setChart(nextSensor, nextHours) {
    const sensorChanged = nextSensor !== sensor;
    const outgoing = sensorChanged && !reducedMotion.matches ? chart.querySelector(".series-current") : null;
    if (outgoing) outgoing.style.setProperty("--series", getComputedStyle(stage).getPropertyValue("--series"));
    cancelAnimationFrame(zoomFrame);
    sensor = nextSensor;
    stage.dataset.sensor = sensor;
    hours = nextHours;
    startTime = latest ? latest.time - hours * hourMs : null;
    seriesRuns = measurementRuns(daySamples, sensor);
    seriesSamples = seriesRuns.flat();
    visibleReadings = seriesSamples.filter((sample) => sample.time >= startTime);
    points = [];
    selection = null;
    tooltip.hidden = true;
    sensorButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.sensor === sensor)));
    periodButtons.forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.hours) === hours)));
    alignIndicators();
    setText("chart-title", `Температура ${sensorNames[sensor]} ${hours === 24 ? "за сутки" : `за ${hours} часов`}`);
    setText("chart-date", latest ? periodLabel(startTime, latest.time) : "");
    const values = visibleReadings.map((r) => r[sensor]);
    setText("chart-min", tempText(Math.min(...values)));
    setText("chart-max", tempText(Math.max(...values)));
    setText("chart-mean", tempText(values.reduce((sum, v) => sum + v, 0) / values.length));
    stage.hidden = values.length === 0;
    id("chart-empty").hidden = values.length > 0;
    if (stage.hidden) {
      displayHours = hours;
      chart.replaceChildren();
      return;
    }
    stage.setAttribute("aria-label", `Замер температуры ${sensorNames[sensor]}`);
    stage.setAttribute("aria-valuemax", String(values.length));
    if (!sensorChanged && displayHours !== hours && !reducedMotion.matches) {
      const from = displayHours;
      const started = performance.now();
      function animate(now) {
        const progress = reducedMotion.matches ? 1 : Math.min(1, (now - started) / 350);
        displayHours = hours + (from - hours) * (1 - progress) ** 3;
        drawChart();
        if (progress < 1) zoomFrame = requestAnimationFrame(animate);
      }
      animate(started);
      return;
    }
    displayHours = hours;
    drawChart();
    if (outgoing) {
      // Only the traces overlap. Axes, cursor and statistics use the new selection immediately.
      outgoing.querySelectorAll('path[fill^="url"]').forEach((area) => area.remove());
      outgoing.setAttribute("class", "series-out");
      const incoming = chart.querySelector(".series-current");
      incoming.before(outgoing);
      incoming.classList.add("series-in");
      outgoing.addEventListener("animationend", () => outgoing.remove(), { once: true });
    }
  }

  function drawChart() {
    const width = stage.clientWidth, height = stage.clientHeight;
    if (!width || !height || !visibleReadings.length) return;
    const values = seriesSamples.map((r) => r[sensor]);
    const min = Math.min(...values), max = Math.max(...values);
    const scale = Math.max(.5, (max - min) / 5);
    const power = 10 ** Math.floor(Math.log10(scale));
    const step = [1, 2, 5, 10].find((n) => n * power >= scale) * power;
    const floor = Math.floor(min / step) * step - (min === max ? step : 0);
    const ceiling = Math.ceil(max / step) * step + (min === max ? step : 0);
    const top = 11, bottom = height - 27;
    axisLeft = step < 1 || floor < 0 ? 41 : 28;
    axisRight = width - 24;
    const x = (time) => axisRight + (time - latest.time) * (axisRight - axisLeft) / (displayHours * hourMs);
    const y = (value) => bottom - (value - floor) * (bottom - top) / (ceiling - floor);
    const runs = projectRuns(seriesRuns, sensor, x, y);
    points = visibleReadings.map((sample) => ({ x: x(sample.time), y: y(sample[sensor]) }));
    const grid = [];
    for (let value = floor; value <= ceiling; value += step) {
      const position = y(value);
      const label = Number.isInteger(value) ? String(value) : decimal(value);
      grid.push(`<path d="M${axisLeft},${position}H${axisRight}" fill="none" stroke="var(--input)" stroke-dasharray="3 4"/>
        <text x="${axisLeft - 8}" y="${position}" text-anchor="end" dy=".33em">${label}</text>`);
    }
    const intervals = width < 510 ? 3 : 6;
    for (let i = 0; i <= intervals; i++) {
      const time = latest.time - (1 - i / intervals) * displayHours * hourMs;
      const position = x(time);
      grid.push(`<path d="M${position},${top}V${bottom}" fill="none" stroke="var(--border)" stroke-dasharray="2 5"/>
        <text x="${position}" y="${height - 5}" text-anchor="middle">${hourFormat.format(time)}</text>`);
    }
    const end = points.at(-1);
    chart.setAttribute("viewBox", `0 0 ${width} ${height}`);
    chart.innerHTML = `
      <defs><linearGradient id="water-fill" x1="0" x2="0" y1="0" y2="1">
        <stop stop-color="var(--series)" stop-opacity=".25"/><stop offset="1" stop-color="var(--series)" stop-opacity=".035"/>
      </linearGradient><clipPath id="plot-clip"><rect x="${axisLeft}" y="0" width="${axisRight - axisLeft + 8}" height="${bottom + 8}"/></clipPath></defs>
      ${grid.join("")}
      <g class="series-current" clip-path="url(#plot-clip)">
      ${curveMarkup(runs, bottom, "water-fill", "var(--series)", 3)}
      <circle cx="${end.x}" cy="${end.y}" r="6.8" fill="var(--series)" opacity=".13"/>
      <circle cx="${end.x}" cy="${end.y}" r="4" fill="var(--series)" stroke="var(--card)" stroke-width="1.7"/>
      </g>
      <g id="chart-cursor" visibility="hidden">
        <line x1="0" x2="0" y1="${top}" y2="${bottom}" stroke="var(--series)" stroke-width="1.2" stroke-dasharray="4 3"/>
        <circle r="8" fill="var(--series)" opacity=".18"/><circle r="4.6" fill="var(--card)" stroke="var(--series)" stroke-width="2.6"/>
      </g>`;
    showSelection(selection);
  }

  function showSelection(index) {
    selection = index;
    if (!points.length) return;
    const active = index ?? visibleReadings.length - 1;
    const sample = visibleReadings[active];
    const label = `${dayFormat.format(sample.time)} · ${hourFormat.format(sample.time)} МСК`;
    stage.setAttribute("aria-valuenow", String(active + 1));
    stage.setAttribute("aria-valuetext", `${label}, ${tempText(sample[sensor])}`);
    const cursor = id("chart-cursor");
    if (index === null || points[index].x < axisLeft) {
      tooltip.hidden = true;
      cursor.setAttribute("visibility", "hidden");
      return;
    }
    const point = points[index];
    cursor.setAttribute("visibility", "visible");
    cursor.setAttribute("transform", `translate(${point.x},0)`);
    cursor.querySelectorAll("circle").forEach((circle) => circle.setAttribute("cy", String(point.y)));
    setText("tip-time", label);
    setText("tip-temp", tempText(sample[sensor]));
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
    const fraction = Math.max(0, Math.min(1, (pointerX - axisLeft) / (axisRight - axisLeft)));
    const time = latest.time - (1 - fraction) * displayHours * hourMs;
    let nearest = 0;
    for (let i = 1; i < visibleReadings.length; i++) {
      if (Math.abs(visibleReadings[i].time - time) < Math.abs(visibleReadings[nearest].time - time)) nearest = i;
    }
    showSelection(Math.abs(visibleReadings[nearest].time - time) <= stationData.intervalMs / 2 ? nearest : null);
  }

  stage.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "touch" || event.buttons) selectAtPointer(event);
  });
  stage.addEventListener("pointerdown", selectAtPointer);
  stage.addEventListener("pointerleave", (event) => {
    if (event.pointerType !== "touch") showSelection(null);
  });
  stage.addEventListener("pointercancel", () => showSelection(null));
  stage.addEventListener("focus", () => {
    if (stage.matches(":focus-visible") && points.length) showSelection(selection ?? points.length - 1);
  });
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
  periodButtons.forEach((button) => button.addEventListener("click", () => {
    if (Number(button.dataset.hours) !== hours) setChart(sensor, Number(button.dataset.hours));
  }));
  sensorButtons.forEach((button) => button.addEventListener("click", () => {
    if (button.dataset.sensor !== sensor) setChart(button.dataset.sensor, hours);
  }));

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
    ink.addColorStop(0, "rgba(102, 137, 200, .03)");
    ink.addColorStop(.24, "rgba(102, 137, 200, .045)");
    ink.addColorStop(.50, "rgba(102, 137, 200, .18)");
    ink.addColorStop(.78, "rgba(102, 137, 200, .24)");
    ink.addColorStop(1, "rgba(102, 137, 200, .14)");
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
    id("pokazaniya").hidden = about;
    id("readings-intro").hidden = about;
    id("about").hidden = !about;
    id("about-intro").hidden = !about;
    id("buoy-caption").hidden = !about;
    id("buoy-image").alt = about ? "Оранжевый речной буй с белым поплавком, короткой антенной и чёрной крыльчаткой снизу" : "";
    tabs.forEach((tab) => {
      const selected = tab.getAttribute("aria-controls") === (about ? "about" : "pokazaniya");
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
    });
    document.title = `${about ? "О проекте" : "Условия на пляже"} · Фарватер`;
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
  id("history-link").addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey ||
        event.ctrlKey || event.shiftKey || event.altKey || reducedMotion.matches) return;
    event.preventDefault();
    const hash = event.currentTarget.hash;
    if (location.hash !== hash) history.pushState(history.state, "", hash);
    const target = id(hash.slice(1));
    target.focus({ preventScroll: true });
    target.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  document.querySelector(".skip-link").addEventListener("click", (event) => {
    event.preventDefault();
    id("main").focus();
    id("main").scrollIntoView({ block: "start" });
  });
  window.addEventListener("hashchange", () => syncView(true));
  if (latest) setText("period-guide", periodLabel(latest.time - 24 * hourMs, latest.time));
  renderMetrics();
  setupExtraReadings();
  setChart(sensor, hours);
  syncView();
  new ResizeObserver(drawChart).observe(stage);
  new ResizeObserver(drawCurrents).observe(id("currents"));
})();
