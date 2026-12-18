import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('../..', import.meta.url));
const python = process.env.LAB_PYTHON || join(root, process.platform === 'win32'
  ? '.venv/Scripts/python.exe' : '.venv/bin/python');
const password = 'browser-check-demo-only!';
const snapshots = process.env.LAB_SCREENSHOTS;
const tempRoot = realpathSync(tmpdir());
const temporary = mkdtempSync(join(tempRoot, 'farvater-browser-'));
const listener = createServer();
const port = await new Promise((resolve, reject) => {
  listener.once('error', reject);
  listener.listen(0, '127.0.0.1', () => {
    const available = listener.address().port;
    listener.close(() => resolve(available));
  });
});
const baseURL = 'http://127.0.0.1:' + port;
const env = {
  ...process.env, PUBLIC_HTTPS: '0', PUBLIC_HOSTS: '', DATABASE_URL: '',
  DATABASE_PATH: join(temporary, 'browser.sqlite3'),
  SECRET_KEY: randomBytes(32).toString('hex'), BACKEND_PORT: String(port), PYTHONIOENCODING: 'utf-8',
};

function cli(args, input = '') {
  const command = [
    'import sys',
    'from backend.main import create_app',
    'result = create_app().test_cli_runner().invoke(args=sys.argv[1:], input=sys.stdin.read())',
    'print(result.output)',
    'sys.exit(result.exit_code)',
  ].join('\n');
  const result = spawnSync(python, ['-c', command, ...args], {
    cwd: root, env, input, encoding: 'utf8', windowsHide: true, timeout: 20000,
  });
  assert.equal(result.status, 0, String(result.error || result.stderr || result.stdout));
}

async function open(page, path, title) {
  await page.goto(path);
  await page.getByRole('heading', { name: title, exact: true }).waitFor();
}

async function signIn(page, email, secret, target) {
  await open(page, '/login', 'Вход в лабораторию');
  await page.getByLabel('Электронная почта').fill(email);
  await page.getByLabel('Пароль', { exact: true }).fill(secret);
  await page.locator('form').getByRole('button', { name: 'Войти', exact: true }).click();
  await page.waitForURL(target);
}

async function adaptive(page, touch) {
  const size = await page.evaluate(() => ({
    actual: document.documentElement.scrollWidth, viewport: innerWidth,
  }));
  assert.ok(size.actual <= size.viewport, 'Horizontal overflow on ' + page.url());
  if (touch) {
    const controls = '.choice-rail button:visible, .nav a:visible, .top-actions .button:visible, '
      + '.main .button:visible, .main .icon-btn:visible';
    for (const rect of await page.locator(controls).evaluateAll(elements =>
      elements.map(element => ({ width: element.offsetWidth, height: element.offsetHeight, text: element.textContent })))) {
      assert.ok(rect.width >= 44 && rect.height >= 44,
        `Small touch target on ${page.url()}: ${rect.text} ${rect.width}×${rect.height}`);
    }
  }
  for (const badge of await page.locator('.measurement-table .status-demo').evaluateAll(elements =>
    elements.map(element => ({
      actual: element.getBoundingClientRect().right,
      cell: element.closest('td').getBoundingClientRect().right,
      whiteSpace: getComputedStyle(element).whiteSpace,
    })))) {
    assert.ok(badge.actual <= badge.cell && badge.whiteSpace === 'nowrap', 'Demo badge breaks the source column');
  }
}

async function checkThemeContrast(page) {
  const { colors, tabColor } = await page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    const roles = [
      'background', 'surface', 'quiet', 'ink', 'muted', 'action', 'on-action', 'selected',
      'water-ink', 'air-ink', 'ring', 'input-border', 'chrome', 'chrome-ink', 'chrome-muted',
      'info-ink', 'info-bg', 'control-surface', 'floating', 'chart-focus', 'select-border',
    ];
    return {
      colors: Object.fromEntries(roles.map(role => [role, root.getPropertyValue('--' + role).trim()])),
      tabColor: [...document.querySelectorAll('meta[name="theme-color"]')]
        .find(meta => matchMedia(meta.media).matches)?.content,
    };
  });
  assert.equal(tabColor, colors.background);
  const luminance = color => {
    const channels = color.slice(1).match(/.{2}/g).map(channel => {
      const linear = Number.parseInt(channel, 16) / 255;
      return linear <= .04045 ? linear / 12.92 : ((linear + .055) / 1.055) ** 2.4;
    });
    return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
  };
  const pairs = [
    ['ink', 'surface', 4.5], ['muted', 'background', 4.5], ['muted', 'quiet', 4.5],
    ['action', 'on-action', 4.5], ['action', 'selected', 4.5],
    ['water-ink', 'surface', 4.5], ['air-ink', 'surface', 4.5],
    ['chrome-ink', 'chrome', 4.5], ['chrome-muted', 'chrome', 4.5], ['info-ink', 'info-bg', 4.5],
    ['ring', 'surface', 3], ['input-border', 'surface', 3],
    ['input-border', 'control-surface', 3], ['muted', 'floating', 4.5],
    ['select-border', 'control-surface', 3], ['select-border', 'quiet', 3],
    ['chart-focus', 'control-surface', 3],
    ['water-ink', 'selected', 4.5], ['air-ink', 'selected', 4.5],
  ];
  for (const [first, second, minimum] of pairs) {
    const a = luminance(colors[first]), b = luminance(colors[second]);
    assert.ok((Math.max(a, b) + .05) / (Math.min(a, b) + .05) >= minimum,
      `Contrast below ${minimum} for ${first}/${second}`);
  }
}

async function checkType(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  try {
    const { root } = await cdp.send('DOM.getDocument');
    const specimens = [
      ['Manrope', '550 38px "Manrope Variable"', 'Обзор Ёж Kyiv ІЇ', 'main h1'],
      ['Manrope', '650 16px "Manrope Variable"', 'Фарватер Farvater', '.brand'],
      ['Manrope', '600 24px "Manrope Variable"', 'Показания Sensors', '#latest-title'],
      ['Inter', '400 14px "Inter Variable"', 'Обзор Ёж Farvater', '.page-description'],
      ['Inter', '500 26px "Inter Variable"', 'Показания 18,6 °C', '.metric-value'],
      ['IBM Plex Mono', '400 12px "IBM Plex Mono"', 'Серия Ёж FVT-01', '.station-figure code'],
      ['IBM Plex Mono', '400 13px "IBM Plex Mono"', '18 июн. 2026 г., 16:00', '.timestamp time'],
    ];
    for (const [family, font, text, selector] of specimens) {
      await page.locator(selector).first().waitFor();
      const loaded = await page.evaluate(async ([font, text]) => (await document.fonts.load(font, text)).length, [font, text]);
      assert.ok(loaded >= 2, 'Missing Cyrillic or Latin font: ' + family);
      const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
      const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
      assert.ok(fonts.length && fonts.every(font => font.isCustomFont && font.familyName.startsWith(family)),
        'Fallback typeface on ' + selector + ': ' + JSON.stringify(fonts));
    }
  } finally {
    await cdp.detach();
  }
}

async function checkOverviewLayout(page, viewport) {
  const plot = page.locator('#history .plot-trace').first();
  await plot.waitFor();
  const layout = await page.evaluate(async () => {
    const shell = document.querySelector('.main');
    const frame = shell.getBoundingClientRect();
    const body = document.body.getBoundingClientRect();
    const photo = shell.querySelector('.station-figure img');
    await photo.decode();
    const canvas = document.createElement('canvas');
    canvas.width = photo.naturalWidth;
    canvas.height = photo.naturalHeight;
    const context = canvas.getContext('2d');
    context.drawImage(photo, 0, 0);
    const heading = shell.querySelector('.station-copy[data-active="true"] h1');
    const header = document.querySelector('.topbar');
    const toolbar = shell.querySelector('.chart-controls');
    const chart = getComputedStyle(toolbar.closest('.station-chart'));
    const readings = getComputedStyle(shell.querySelector('.measurement-block'));
    const disclosure = shell.querySelector('.sensor-disclosure');
    const disclosureStyle = getComputedStyle(disclosure);
    const decorativeEffects = [toolbar, ...toolbar.querySelectorAll('*')].flatMap(element =>
      [null, '::before', '::after'].flatMap(pseudo => {
        const style = getComputedStyle(element, pseudo);
        return [style.boxShadow, style.filter, style.backdropFilter];
      }));
    return {
      gutter: frame.left - body.left, width: frame.width, oppositeGutter: body.right - frame.right,
      headingGap: heading.getBoundingClientRect().top - header.getBoundingClientRect().bottom,
      photoWidth: photo.offsetWidth, background: context.getImageData(0, 0, 1, 1).data[3],
      hull: context.getImageData(641, 171, 1, 1).data[3],
      photoGap: photo.parentElement.querySelector('figcaption').getBoundingClientRect().left - photo.getBoundingClientRect().right,
      photoBacking: getComputedStyle(photo.parentElement, '::before').content,
      toolbarBackground: getComputedStyle(toolbar).backgroundColor,
      chartFrame: [chart.backgroundColor, chart.borderTopWidth, chart.borderRadius, chart.boxShadow, chart.paddingLeft],
      readingsFrame: [readings.backgroundColor, readings.borderTopWidth, readings.borderRadius],
      disclosureFrame: [disclosureStyle.backgroundColor, disclosureStyle.borderTopWidth],
      disclosureSize: [disclosure.offsetWidth, disclosure.offsetHeight],
      readingsWidth: shell.querySelector('.measurement-block').offsetWidth,
      visibleSelects: [...shell.querySelectorAll('select')].filter(select => select.offsetHeight).length,
      decorativeEffects,
      cutout: getComputedStyle(header.querySelector('.topbar-inner'), '::before').maskImage,
      topbarMatchesCanvas: getComputedStyle(header.querySelector('.topbar-inner')).backgroundColor
        === getComputedStyle(document.documentElement).backgroundColor,
      controlHeights: [...toolbar.querySelectorAll('button')].map(control => control.offsetHeight),
    };
  });
  const sideGutter = viewport.width <= 700 ? 16 : viewport.width <= 1024 ? 24 : 32;
  assert.ok(layout.width <= 1280 && layout.gutter >= sideGutter - .5 && Math.abs(layout.gutter - layout.oppositeGutter) <= 1,
    'Unexpected content width or gutters at ' + viewport.width + ' px: ' + JSON.stringify(layout));
  if (viewport.width >= 1440) assert.ok(layout.photoWidth >= 332 && layout.photoWidth <= 340);
  assert.equal(layout.background, 0);
  assert.equal(layout.hull, 255);
  assert.equal(layout.photoBacking, 'none');
  assert.ok(layout.photoGap >= 8 && layout.photoGap <= 16.25);
  assert.match(layout.cutout, /^radial-gradient\(/);
  assert.equal(layout.topbarMatchesCanvas, true);
  assert.ok(layout.headingGap >= (viewport.width <= 700 ? 32 : 42), 'Page title too close to the header');
  assert.equal(new Set(layout.controlHeights).size, 1, 'Uneven chart controls');
  assert.equal(layout.toolbarBackground, 'rgba(0, 0, 0, 0)');
  assert.deepEqual(layout.chartFrame, ['rgba(0, 0, 0, 0)', '0px', '0px', 'none', '0px']);
  assert.deepEqual(layout.readingsFrame, ['rgba(0, 0, 0, 0)', '0px', '0px']);
  assert.deepEqual(layout.disclosureFrame, ['rgba(0, 0, 0, 0)', '0px']);
  assert.ok(layout.disclosureSize[0] < layout.readingsWidth && layout.disclosureSize[1] >= 44);
  assert.equal(layout.visibleSelects, 0, 'Unwanted selector on the public overview');
  assert.ok(layout.decorativeEffects.every(effect => effect === 'none'), 'Shadows or blur on chart controls');
}

async function checkLiveTheme(page) {
  const plot = page.locator('.plot-svg');
  const trace = plot.locator('.plot-trace').first();
  await page.waitForLoadState('networkidle');
  const instance = await plot.elementHandle();
  const darkStroke = await trace.evaluate(element => getComputedStyle(element).stroke);
  const apiRequests = [];
  const onRequest = request => {
    if (new URL(request.url()).pathname.startsWith('/api/')) apiRequests.push(request.url());
  };
  page.on('request', onRequest);
  await page.emulateMedia({ colorScheme: 'light' });
  await checkThemeContrast(page);
  assert.notEqual(await trace.evaluate(element => getComputedStyle(element).stroke), darkStroke);
  await page.emulateMedia({ colorScheme: 'dark' });
  await checkThemeContrast(page);
  assert.equal(await trace.evaluate(element => getComputedStyle(element).stroke), darkStroke);
  assert.equal(await plot.evaluate((element, original) => element === original, instance), true);
  assert.equal(await page.getByRole('button', { name: 'Воздух', exact: true }).getAttribute('aria-pressed'), 'true');
  assert.equal(await page.getByRole('button', { name: 'За 6 часов', exact: true }).getAttribute('aria-pressed'), 'true');
  assert.equal(await page.getByRole('button', { name: 'Свернуть' }).getAttribute('aria-expanded'), 'true');
  assert.equal(await page.getByRole('button', { name: /Включить .*тему/ }).count(), 0);
  assert.deepEqual(apiRequests, []);
  page.off('request', onRequest);
  await instance.dispose();
}

async function checkMotion(page) {
  await page.addInitScript(() => {
    window.overviewStarts = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      const animation = animate.apply(this, args);
      const scheduledAt = performance.now() + animation.effect.getTiming().delay;
      queueMicrotask(() => {
        if (animation.id.startsWith('overview-reveal-')) {
          window.overviewStarts.push({ id: animation.id, scheduledAt, duration: animation.effect.getTiming().duration });
        }
      });
      return animation;
    };
  });
  await open(page, '/', 'Обзор станции');
  const overviewUrl = page.url();
  for (let visit = 0; visit < 4; visit++) {
    if (visit) await page.reload();
    await page.waitForFunction(() => window.overviewStarts?.some(entry => entry.id === 'overview-reveal-buoy'));
    const entries = await page.evaluate(() => window.overviewStarts);
    const times = Object.fromEntries(entries.map(({ id, scheduledAt }) => [id, scheduledAt]));
    assert.ok(times['overview-reveal-title'] < times['overview-reveal-description']);
    assert.ok(times['overview-reveal-description'] < times['overview-reveal-buoy']);
    assert.equal(entries.find(entry => entry.id === 'overview-reveal-title').duration, 540);
    assert.equal(await page.evaluate(() => scrollY), 0);
    if (visit === 3) break;

    const before = await page.evaluate(() => {
      window.historyScrollEnded = false;
      document.addEventListener('scrollend', () => { window.historyScrollEnded = true; }, { once: true });
      return history.length;
    });
    await page.locator('.station-history').click();
    await page.waitForFunction(() => document.activeElement?.id === 'history');
    await page.waitForFunction(() => window.historyScrollEnded && scrollY > 0);
    assert.ok(await page.locator('#history').evaluate(section => section.getBoundingClientRect().top < 280));
    await page.mouse.move(5, 200);
    await page.mouse.wheel(0, -2000);
    await page.waitForFunction(() => scrollY === 0);
    assert.equal(page.url(), overviewUrl);
    assert.equal(await page.evaluate(() => history.length), before);
    assert.equal(await page.evaluate(() => window.overviewStarts.filter(entry => entry.id === 'overview-reveal-title').length), 1);
  }
  const topbar = page.locator('.topbar-inner');
  const header = await topbar.boundingBox();
  await page.evaluate(() => window.scrollTo(0, 180));
  await page.locator('.topbar[data-scrolled]').waitFor();
  await page.waitForFunction(() =>
    getComputedStyle(document.querySelector('.topbar-inner')).backdropFilter === 'blur(20px) saturate(1.4)');
  assert.deepEqual(await topbar.boundingBox(), header);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.locator('.topbar:not([data-scrolled])').waitFor();
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.topbar-inner')).backdropFilter === 'none');
  const section = page.locator('#history');
  const plot = section.locator('.plot-stage');
  const svg = section.locator('.plot-svg');
  const moving = section.locator('.series-plot[data-moving="true"]');
  const trace = svg.locator('.plot-trace').first();
  await trace.waitFor();
  const before = await section.boundingBox();
  const yLabels = svg.locator('.plot-grid:not(.plot-grid-x) + text');
  const originalY = await yLabels.allTextContents();
  const times = svg.locator('[data-time]');
  const first = async () => Number(await times.first().getAttribute('data-time'));
  const last = Number(await times.last().getAttribute('data-time'));
  const initialTime = await first();
  await svg.evaluate(element => { element.dataset.qaInstance = 'mounted'; });
  const period = page.getByRole('group', { name: 'Период графика' });
  assert.equal(await period.getByRole('button').count(), 3);
  const shortPeriod = period.getByRole('button', { name: 'За 6 часов' });
  assert.equal(await period.evaluate(element => getComputedStyle(element).borderRadius), '9999px');
  await page.keyboard.press('Tab');
  await shortPeriod.focus();
  assert.deepEqual(await shortPeriod.evaluate(control => {
    const style = getComputedStyle(control);
    return [style.outlineStyle, style.outlineWidth, style.outlineOffset, style.boxShadow];
  }), ['solid', '2px', '-2px', 'none']);
  const indicator = () => period.evaluate(element => getComputedStyle(element, '::before').transform);
  const initialIndicator = await indicator();
  await shortPeriod.click();
  await moving.waitFor();
  await page.waitForFunction(() => document.querySelector('.period-rail').getAnimations({ subtree: true })
    .some(animation => animation.transitionProperty === 'transform' && animation.playState === 'running'));
  const endTime = last - 6 * 3600000;
  await page.waitForFunction(([from, to]) => {
    const time = Number(document.querySelector('#history [data-time]')?.getAttribute('data-time'));
    return time > from && time < to;
  }, [initialTime, endTime]);
  assert.equal(Number(await times.last().getAttribute('data-time')), last);
  await moving.waitFor({ state: 'hidden' });
  assert.equal(await first(), endTime);
  assert.equal(await page.evaluate(() => window.overviewStarts.filter(entry => entry.id === 'overview-reveal-chart').length), 1);
  assert.deepEqual(await yLabels.allTextContents(), originalY);
  await page.waitForFunction(() => {
    const rail = document.querySelector('.period-rail');
    return !rail.getAnimations({ subtree: true }).some(animation => animation.playState === 'running');
  });
  assert.notEqual(await indicator(), initialIndicator);
  const waterPath = await trace.getAttribute('d');
  await page.getByRole('button', { name: 'Воздух', exact: true }).click();
  await moving.waitFor();
  const interpolated = await page.waitForFunction(path => {
    const graph = document.querySelector('#history .series-plot[data-moving="true"]');
    const next = graph?.querySelector('.plot-trace')?.getAttribute('d');
    return next && next !== path ? next : false;
  }, waterPath);
  const middlePath = await interpolated.jsonValue();
  await moving.waitFor({ state: 'hidden' });
  assert.notEqual(await trace.getAttribute('d'), middlePath);
  assert.equal(await svg.getAttribute('data-qa-instance'), 'mounted');
  assert.ok(Math.abs((await section.boundingBox()).height - before.height) < .25);

  // Interrupt a zoom twice before 350 ms and confirm its final frame.
  await period.getByRole('button', { name: 'За 24 часа' }).evaluate(button => button.click());
  await moving.waitFor();
  await period.getByRole('button', { name: 'За 12 часов' }).evaluate(button => button.click());
  await moving.waitFor({ state: 'hidden' });
  assert.equal(await first(), last - 12 * 3600000);
  await plot.focus();
  await page.keyboard.press('Home');
  assert.equal(await plot.getAttribute('aria-valuenow'), '1');
  await section.locator('.chart-tooltip').waitFor();
  await section.locator('.chart-tooltip time').waitFor();
  await section.locator('.chart-tooltip .plot-unit').waitFor();
  await section.locator('.chart-tooltip .plot-demo').waitFor();
  await page.keyboard.press('Escape');
  await section.locator('.chart-tooltip').waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'История замеров' }).press('Enter');
  await page.waitForFunction(() => document.activeElement?.id === 'history');
  await page.waitForFunction(() => document.querySelector('#history').getBoundingClientRect().top < 280);
  await page.evaluate(() => window.scrollTo(0, 0));
  const image = page.locator('.station-figure');
  await image.evaluate(element => { element.dataset.qaInstance = 'mounted'; });
  const imageGeometry = () => image.evaluate(element => {
    const rect = element.getBoundingClientRect();
    return { left: rect.left, width: rect.width };
  });
  const imagePosition = await imageGeometry();
  await page.getByRole('link', { name: 'Обзор', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForURL('/about');
  await page.waitForFunction(() => document.querySelector('.nav').getAnimations({ subtree: true })
    .some(animation => animation.transitionProperty === 'transform' && animation.playState === 'running'));
  await page.getByRole('heading', { name: 'Как работает станция' }).waitFor();
  await page.getByRole('heading', { name: 'Ход разработки' }).waitFor();
  assert.equal(await image.getAttribute('data-qa-instance'), 'mounted');
  const afterImage = await imageGeometry();
  for (const property of Object.keys(imagePosition)) assert.ok(Math.abs(afterImage[property] - imagePosition[property]) < .25);
  await page.goBack();
  await page.getByRole('heading', { name: 'Последние показания' }).waitFor();
  assert.equal(await period.getByRole('button', { name: 'За 12 часов' }).getAttribute('aria-pressed'), 'true');
  await page.getByRole('link', { name: 'История измерений', exact: true }).click();
  await page.waitForURL('/history');
  await page.getByRole('heading', { name: 'История измерений' }).waitFor();
  await open(page, '/#history', 'Обзор станции');
  await page.waitForFunction(() => document.activeElement?.id === 'history');
}

async function checkPendingSeries(page) {
  await open(page, '/', 'Обзор станции');
  const station = page.locator('#history');
  const plot = station.locator('.plot-stage');
  const trace = plot.locator('.plot-trace').first();
  await trace.waitFor();
  const selector = page.getByLabel('Другой датчик');
  assert.equal(await selector.isVisible(), false);
  const chooseHiddenSensor = label => selector.evaluate((select, label) => {
    select.value = [...select.options].find(option => option.label === label).value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }, label);
  const code = await selector.locator('option').filter({ hasText: /^pH$/ }).getAttribute('value');
  await page.route('**/api/measurements/series?*', async route => {
    if (new URL(route.request().url()).searchParams.get('sensor_id') === code) await delay(350);
    await route.continue();
  });
  const before = await plot.boundingBox();
  const initialTrace = await trace.getAttribute('d');
  await chooseHiddenSensor('pH');
  await station.getByText('Обновление…').waitFor();
  assert.equal(await trace.getAttribute('d'), initialTrace);
  await station.getByText('За этот период нет показаний для графика.').waitFor();
  assert.ok(Math.abs((await plot.boundingBox()).height - before.height) < .25);
  await chooseHiddenSensor('Атмосферное давление');
  await page.waitForFunction(() => {
    const series = document.querySelector('#history .series-plot');
    return !series.dataset.moving && series.style.getPropertyValue('--series-ink') === 'var(--chart-line)'
      && series.querySelector('.plot-trace');
  });
  const pressure = page.locator('.metric', { hasText: 'Атмосферное давление' });
  assert.ok(await pressure.evaluate(element => element.classList.contains('metric-neutral')));
  await page.getByRole('button', { name: 'Вода', exact: true }).click();
  await trace.waitFor();
  await page.unroute('**/api/measurements/series?*');
}

async function checkHourlyPressure(page) {
  const { batch, items } = await (await page.request.get('/api/measurements/latest')).json();
  const pressure = items.find(reading => reading.sensor.type.code === 'pressure');
  const hourAgo = new Date(Date.parse(batch.measured_at) - 3600000).toISOString();
  const params = { sensor_id: pressure.sensor.id, from: hourAgo, to: hourAgo, per_page: 1 };
  const { items: [earlier] } = await (await page.request.get('/api/measurements', { params })).json();
  const delta = Math.round((pressure.value - earlier.value) * .750061683 * 10) / 10;
  const sign = delta < 0 ? '−' : delta > 0 ? '+' : '';
  const value = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(Math.abs(delta));
  const card = page.locator('.metric', { hasText: 'Атмосферное давление' });
  await card.getByText(sign + value + ' мм рт. ст.', { exact: true }).waitFor();

  const path = '**/api/measurements?*';
  let exactQuery = false;
  await page.route(path, route => {
    const query = new URL(route.request().url()).searchParams;
    if (query.get('sensor_id') !== String(pressure.sensor.id)) return route.continue();
    exactQuery = query.get('from') === hourAgo && query.get('to') === hourAgo;
    return route.fulfill({ json: { items: [] } });
  });
  try {
    await page.reload();
    await page.waitForLoadState('networkidle');
    assert.ok(exactQuery, 'Pressure must compare against an exact hour');
    assert.equal(await card.locator('.metric-change').textContent(), 'Нет данных за час');
  } finally {
    await page.unroute(path);
  }
}

async function checkAdditionalReadings(page) {
  const latestPath = '**/api/measurements/latest?*';
  const archivePath = '**/api/measurements?*';
  let tdsId;
  await page.route(latestPath, async route => {
    const response = await route.fetch();
    const latest = await response.json();
    for (const reading of latest.items) {
      switch (reading.sensor.type.code) {
        case 'humidity':
          reading.sensor.name = 'Относительная влажность атмосферного воздуха над поверхностью реки';
          reading.value = 0;
          break;
        case 'current_speed':
          reading.value = .125;
          break;
        case 'tds':
          reading.value = null;
          tdsId = reading.sensor.id;
          break;
      }
    }
    await route.fulfill({ response, json: latest });
  });
  await page.route(archivePath, route => {
    const sensor = new URL(route.request().url()).searchParams.get('sensor_id');
    return sensor === String(tdsId)
      ? route.fulfill({ json: { items: [{ value: 143.5, measured_at: '2026-06-18T16:00:00Z' }] } })
      : route.continue();
  });
  try {
    await open(page, '/', 'Обзор станции');
    await page.getByRole('button', { name: 'Все показания' }).click();
    const panel = page.locator('#extra-sensors');
    await page.waitForFunction(() => document.getElementById('extra-sensors').getAnimations()
      .some(animation => animation.transitionProperty === 'grid-template-rows'));
    await panel.getByText(/^Архив/).waitFor();
    assert.equal(await panel.locator('.extra-metric').filter({ hasText: 'pH' }).locator('.metric-empty').textContent(), 'Нет данных');
    const values = await panel.locator('.metric-value').evaluateAll(nodes => nodes.map(node => ({
      top: node.getBoundingClientRect().top,
      labelHeight: node.previousElementSibling.getBoundingClientRect().height,
      text: node.textContent,
    })));
    assert.ok(values.some(value => /^0\s*%/.test(value.text)) && values.some(value => value.text.includes('143,5')));
    assert.ok(values.every(value => Math.abs(value.top - values[0].top) < 1));
    assert.ok(new Set(values.map(value => value.labelHeight)).size > 1, 'Fixture must wrap at least one label');
    await page.getByRole('button', { name: 'Свернуть' }).click();
    assert.equal(await panel.getAttribute('inert'), '');
    await panel.waitFor({ state: 'hidden' });
  } finally {
    await page.unroute(latestPath);
    await page.unroute(archivePath);
  }
}

async function checkChartTouch(page) {
  const plot = page.locator('#history .plot-stage');
  await plot.locator('.plot-trace').first().waitFor();
  const before = await plot.boundingBox();
  await page.getByRole('button', { name: 'Воздух', exact: true }).tap();
  await page.getByRole('button', { name: 'За 12 часов' }).tap();
  await page.waitForFunction(() => {
    const plot = document.querySelector('#history .series-plot');
    const times = [...plot.querySelectorAll('[data-time]')];
    return !plot.dataset.moving && times.length > 1
      && Number(times.at(-1).dataset.time) - Number(times[0].dataset.time) === 43200000;
  });
  await plot.tap({ position: { x: before.width * .52, y: 60 } });
  await plot.locator('.chart-tooltip').waitFor();
  await page.locator('#trend-title').tap();
  await plot.locator('.chart-tooltip').waitFor({ state: 'hidden' });
  assert.ok(Math.abs((await plot.boundingBox()).height - before.height) < .25);
}

async function checkHistoryZoom(page, touch = false) {
  const plot = page.locator('.public-history .plot-stage');
  const svg = plot.locator('svg');
  const reset = page.getByRole('button', { name: 'Сбросить масштаб' });
  await plot.locator('.plot-trace').first().waitFor();
  await plot.scrollIntoViewIfNeeded();
  const box = await plot.boundingBox();
  const x = Math.round(box.x + box.width / 2), y = Math.round(box.y + box.height / 2);
  const initial = await svg.locator('[data-time]').first().getAttribute('data-time');
  const scale = () => svg.locator('.plot-grid:not(.plot-grid-x) + text').allTextContents();
  const initialScale = await scale();
  await svg.evaluate(element => { element.dataset.qaInstance = 'mounted'; });
  if (touch) {
    const cdp = await page.context().newCDPSession(page);
    const touchEvent = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    try {
      await touchEvent('touchStart', [{ x: x - 30, y, id: 1 }, { x: x + 30, y, id: 2 }]);
      await touchEvent('touchMove', [{ x: x - 115, y, id: 1 }, { x: x + 115, y, id: 2 }]);
      await touchEvent('touchEnd', []);
      await reset.waitFor();
      const zoomed = await svg.locator('[data-time]').first().getAttribute('data-time');
      await touchEvent('touchStart', [{ x, y, id: 3 }]);
      await touchEvent('touchMove', [{ x: x - 85, y, id: 3 }]);
      await touchEvent('touchEnd', []);
      assert.notEqual(await svg.locator('[data-time]').first().getAttribute('data-time'), zoomed);
      const beforeScroll = await page.evaluate(() => scrollY);
      await touchEvent('touchStart', [{ x, y, id: 4 }]);
      await touchEvent('touchMove', [{ x, y: y - 100, id: 4 }]);
      await touchEvent('touchEnd', []);
      await page.waitForFunction(before => scrollY > before, beforeScroll);
    } finally { await cdp.detach(); }
  } else {
    await page.mouse.move(x, y);
    await page.keyboard.down('Control');
    try { await page.mouse.wheel(0, -235); } finally { await page.keyboard.up('Control'); }
    await reset.waitFor();
    const zoomed = await svg.locator('[data-time]').first().getAttribute('data-time');
    assert.ok(Number(zoomed) > Number(initial));
    assert.notDeepEqual(await scale(), initialScale);
    await page.mouse.down();
    await page.mouse.move(x - 70, y, { steps: 4 });
    await page.mouse.up();
    const dragged = await svg.locator('[data-time]').first().getAttribute('data-time');
    assert.ok(Number(dragged) > Number(zoomed));
    await page.mouse.wheel(-90, 0);
    await page.waitForFunction(start => Number(document.querySelector('.public-history [data-time]').dataset.time) < Number(start), dragged);
  }
  assert.equal(await svg.getAttribute('data-qa-instance'), 'mounted');
  await reset.click();
  await reset.waitFor({ state: 'hidden' });
  await page.waitForFunction(start => document.querySelector('.public-history [data-time]').dataset.time === start, initial);
}

async function checkMeasurementGap(page, deviceName) {
  const { csrf_token } = await (await page.request.get('/api/auth/me')).json();
  const devices = await (await page.request.get('/api/devices')).json();
  const device = devices.items.find(item => item.name === deviceName);
  const sensors = await (await page.request.get(`/api/devices/${device.id}/sensors`)).json();
  const types = await (await page.request.get('/api/sensor-types')).json();
  const headers = { 'X-CSRF-Token': csrf_token };
  const added = await page.request.post(`/api/devices/${device.id}/sensors`, { headers, data: {
    name: 'Температура воздуха тестовой станции',
    sensor_type_id: types.items.find(type => type.code === 'air_temperature').id,
  } });
  assert.equal(added.status(), 201);
  const air = await added.json();
  const water = sensors.items[0];
  const now = Date.now();
  for (const [minutes, sensor, value] of [[90, water, 18], [60, air, 20], [30, water, 19]]) {
    const saved = await page.request.post('/api/measurements', { headers, data: {
      device_id: device.id, measured_at: new Date(now - minutes * 60000).toISOString(),
      values: [{ sensor_id: sensor.id, value }],
    } });
    assert.equal(saved.status(), 201);
  }
  await open(page, '/?device=' + device.id, 'Обзор станции');
  await page.locator('.station-identity').getByText(deviceName, { exact: true }).waitFor();
  assert.equal(await page.getByRole('link', { name: 'Журнал измерений' }).getAttribute('href'), '/history?device=' + device.id);
  await page.locator('#history .plot-title').getByText(water.name, { exact: false }).filter({ visible: true }).waitFor();
  const chart = page.locator('#history .plot-svg');
  await chart.locator('.plot-trace').first().waitFor();
  await page.locator('#history .series-plot[data-moving="true"]').waitFor({ state: 'hidden' });
  assert.equal(await chart.locator('.plot-trace').count(), 1);
  assert.equal(await chart.locator('circle[r="2.8"]').count(), 1, 'Isolated point across missing batch');
  await page.getByRole('link', { name: 'Журнал измерений' }).click();
  await page.waitForURL('/history?device=' + device.id);
  await page.locator('.public-history .page-description').getByText(deviceName, { exact: true }).waitFor();
  await page.getByLabel('Датчик', { exact: true }).selectOption(String(air.id));
  await page.locator('.measurement-table tbody td[data-label="Датчик"]').getByText(air.name, { exact: true }).waitFor();
  assert.deepEqual(await page.locator('.measurement-table tbody td[data-label="Устройство"]').allTextContents(), [deviceName]);
}

let server;
let browser;
try {
  assert.ok(existsSync(join(root, 'dist/index.html')), 'Run node build.cjs first');
  cli(['db-upgrade']);
  cli(['seed-demo']);
  cli(['create-admin', '--username', 'Оператор браузера', '--email', 'browser-admin@example.test'],
    password + '\n' + password + '\n');
  server = spawn(python, ['-m', 'backend.main'], { cwd: root, env, stdio: 'ignore', windowsHide: true });
  let ready = false;
  for (let attempt = 0; attempt < 30 && !ready; attempt += 1) {
    await delay(150);
    ready = await fetch(baseURL + '/api/auth/me').then(response => response.ok, () => false);
  }
  assert.ok(ready, 'Test server did not start');
  browser = await chromium.launch({
    headless: true, channel: process.env.LAB_BROWSER || (process.platform === 'win32' ? 'msedge' : undefined),
  });
  const errors = [];
  function watch(page) {
    page.setDefaultTimeout(12000);
    page.setDefaultNavigationTimeout(16000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error' && /Content Security Policy/.test(message.text())) errors.push(message.text());
    });
  }

  const motion = await browser.newContext({ baseURL, viewport: { width: 1024, height: 768 } });
  const animated = await motion.newPage();
  watch(animated);
  await checkMotion(animated);
  await checkPendingSeries(animated);
  await checkHourlyPressure(animated);
  await checkAdditionalReadings(animated);
  await open(animated, '/history', 'История измерений');
  await checkHistoryZoom(animated);
  await motion.close();
  console.log('Геометрия графика, прерывание зума, клавиатура и переходы проверены.');

  const reader = await browser.newContext({ baseURL, colorScheme: 'dark', reducedMotion: 'reduce' });
  const user = await reader.newPage();
  watch(user);
  await reader.addInitScript(() => localStorage.setItem('farvater.theme', 'light'));
  await open(user, '/', 'Обзор станции');
  assert.equal(await user.locator('html').evaluate(node => getComputedStyle(node).colorScheme), 'dark');
  await checkThemeContrast(user);
  assert.equal(await user.evaluate(() => document.getAnimations().some(animation => animation.id.startsWith('overview-reveal-'))), false);
  await user.keyboard.press('Tab');
  assert.equal(await user.locator(':focus').textContent(), 'К содержанию');
  await user.getByRole('button', { name: 'Все показания' }).click();
  await user.getByText('Относительная влажность воздуха', { exact: true }).first().waitFor();
  await user.getByRole('button', { name: 'Воздух', exact: true }).click();
  await user.getByRole('button', { name: 'За 6 часов', exact: true }).click();
  await user.locator('.plot-trace').first().waitFor();
  assert.equal(await user.locator('.series-plot[data-moving="true"]').count(), 0);
  await checkType(user);
  await checkLiveTheme(user);
  await open(user, '/history', 'История измерений');
  await user.getByRole('button', { name: 'Следующая страница' }).click();
  await user.getByText(/Страница 2 из/).waitFor();
  assert.equal(await user.locator('.public-history select').count(), 2);
  await user.getByRole('button', { name: '7 дней' }).click();
  await user.getByRole('button', { name: '30 дней' }).click();
  await user.getByRole('button', { name: 'Всё время' }).click();
  await user.getByRole('button', { name: 'Свой период' }).click();
  await user.getByLabel('Период с').fill('2001-01-01');
  await user.getByLabel('Период по').fill('2001-01-02');
  await user.getByText('Измерений по выбранным фильтрам нет.').waitFor();
  console.log('Обзор, график и история проверены.');
  await open(user, '/register', 'Создать аккаунт');
  await user.getByLabel('Имя пользователя').fill('Новый наблюдатель');
  await user.getByLabel('Электронная почта').fill('browser-user@example.test');
  await user.getByLabel('Пароль', { exact: true }).fill(password);
  await user.getByLabel('Подтверждение пароля').fill(password);
  await user.getByRole('button', { name: 'Показать пароль' }).first().click();
  assert.equal(await user.getByLabel('Пароль', { exact: true }).getAttribute('type'), 'text');
  await user.getByRole('button', { name: 'Создать аккаунт' }).click();
  await user.getByText('Аккаунт создан. Теперь можно войти.').waitFor();
  await signIn(user, 'browser-user@example.test', password, '/');
  await open(user, '/account', 'Личный кабинет');
  await user.getByLabel('Имя пользователя').fill('Наблюдатель станции');
  await user.getByRole('button', { name: 'Сохранить имя' }).click();
  await user.getByText('Имя сохранено.').waitFor();
  await user.getByLabel('Текущий пароль').fill(password);
  const newPassword = password + '2';
  await user.getByLabel('Новый пароль').fill(newPassword);
  await user.getByLabel('Подтверждение пароля').fill(newPassword);
  await user.getByRole('button', { name: 'Изменить пароль' }).click();
  await user.getByText('Пароль изменён.').waitFor();
  await open(user, '/admin', 'Доступ ограничен');
  await open(user, '/account', 'Личный кабинет');
  await user.getByRole('button', { name: 'Выйти из аккаунта' }).click();
  await user.waitForURL('/');
  await reader.close();
  console.log('Регистрация и личный кабинет проверены.');

  const operator = await browser.newContext({ baseURL });
  const admin = await operator.newPage();
  watch(admin);
  await signIn(admin, 'browser-admin@example.test', password, '/');
  const accountMenu = admin.getByRole('button', { name: 'Меню аккаунта' });
  await accountMenu.click();
  await admin.getByRole('link', { name: 'Управление', exact: true }).waitFor();
  await admin.keyboard.press('Escape');
  await admin.getByRole('link', { name: 'Управление', exact: true }).waitFor({ state: 'hidden' });
  assert.equal(await accountMenu.evaluate(button => button === document.activeElement), true);
  await open(admin, '/admin/posts', 'Управление станцией');
  await admin.getByRole('button', { name: 'Создать объявление' }).click();
  await admin.getByLabel('Заголовок').fill('Проверка публикации');
  await admin.getByLabel('Текст').fill('<b>Объявление видит посетитель</b>');
  await admin.getByRole('button', { name: 'Сохранить объявление' }).click();
  await admin.getByText('Объявление сохранено.').waitFor();
  let notice = admin.locator('article').filter({ hasText: 'Проверка публикации' });
  await notice.getByText('Черновик', { exact: false }).waitFor();
  await notice.getByRole('button', { name: 'Редактировать' }).click();
  await admin.getByLabel('Опубликовать на главной').check();
  await admin.getByRole('button', { name: 'Сохранить объявление' }).click();
  await notice.getByText('Опубликовано', { exact: false }).waitFor();
  await open(admin, '/', 'Обзор станции');
  await admin.getByText('<b>Объявление видит посетитель</b>', { exact: true }).waitFor();
  await open(admin, '/admin/posts', 'Управление станцией');
  notice = admin.locator('article').filter({ hasText: 'Проверка публикации' });
  const deleteButton = notice.getByRole('button', { name: 'Удалить' });
  await deleteButton.click();
  await admin.getByRole('dialog').waitFor();
  await admin.keyboard.press('Escape');
  await admin.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.equal(await deleteButton.evaluate(button => button === document.activeElement), true);
  await deleteButton.click();
  await admin.getByRole('dialog').getByRole('button', { name: 'Удалить' }).click();
  await admin.getByText('Объявление удалено.').waitFor();

  const deviceName = 'Вспомогательная учебная станция с длинным названием';
  await open(admin, '/admin/devices', 'Управление станцией');
  await admin.getByRole('button', { name: 'Добавить устройство' }).click();
  await admin.getByLabel('Название устройства').fill(deviceName);
  await admin.getByLabel('Серийный номер').fill('UI-TEST-02');
  await admin.getByRole('button', { name: 'Сохранить устройство' }).click();
  await admin.getByText('Устройство сохранено.').waitFor();
  await admin.getByRole('button', { name: 'Добавить датчик' }).click();
  await admin.getByLabel('Название датчика').fill('Датчик воды для проверки');
  await admin.getByLabel('Тип датчика', { exact: true }).selectOption({ label: 'Температура воды (°C)' });
  await admin.getByRole('button', { name: 'Сохранить датчик' }).click();
  await admin.getByText('Датчик сохранён.').waitFor();
  await open(admin, '/admin/readings', 'Управление станцией');
  await admin.getByLabel('Устройство').selectOption({ label: deviceName });
  await admin.getByLabel('Датчик воды для проверки, °C').fill('21.4');
  await admin.getByRole('button', { name: 'Сохранить измерения' }).click();
  await admin.getByText('Тестовый сеанс сохранён.').waitFor();
  await open(admin, '/admin/history', 'Управление станцией');
  await admin.getByLabel('Устройство', { exact: true }).selectOption({ label: deviceName });
  await admin.getByRole('cell', { name: 'Датчик воды для проверки' }).waitFor();
  await checkMeasurementGap(admin, deviceName);
  const adminState = await operator.storageState();
  await operator.close();
  console.log('Управление объявлениями, устройствами, датчиками и измерениями проверено.');

  if (snapshots) mkdirSync(snapshots, { recursive: true });
  for (const [colorScheme, canvas] of [['light', 'rgb(245, 245, 248)'], ['dark', 'rgb(10, 10, 10)']]) {
    const context = await browser.newContext({ baseURL, colorScheme, javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto('/');
    assert.deepEqual(await page.locator('html').evaluate(node => {
      const style = getComputedStyle(node);
      return [style.colorScheme, style.backgroundColor];
    }), [colorScheme, canvas]);
    await context.close();
  }
  const screens = [{ width: 320, height: 780 }, { width: 390, height: 844 },
    { width: 768, height: 1024 }, { width: 1024, height: 768 },
    { width: 1440, height: 960 }, { width: 1920, height: 1080 }];
  const routes = [
    ['/', 'Обзор станции'], ['/about', 'Речной буй «Фарватер»'], ['/history', 'История измерений'],
    ['/admin', 'Управление станцией'], ['/admin/posts', 'Управление станцией'],
    ['/admin/devices', 'Управление станцией'], ['/admin/readings', 'Управление станцией'],
    ['/admin/history', 'Управление станцией'], ['/admin/users', 'Управление станцией'],
    ['/account', 'Личный кабинет'],
  ];
  for (const viewport of screens) {
    for (const colorScheme of ['light', 'dark']) {
      const hasTouch = viewport.width <= 1024;
      const context = await browser.newContext({ baseURL, viewport, colorScheme, hasTouch, storageState: adminState });
      const page = await context.newPage();
      watch(page);
      for (const [path, title] of routes) {
        await open(page, path, title);
        await page.locator('.loading').first().waitFor({ state: 'hidden' });
        await adaptive(page, hasTouch);
        assert.equal(await page.locator('html').evaluate(node => getComputedStyle(node).colorScheme), colorScheme);
        if (path === '/') await checkOverviewLayout(page, viewport);
        if (snapshots && path === '/' && [390, 768, 1024, 1440].includes(viewport.width)) {
          await page.screenshot({ path: join(snapshots, 'lab-' + viewport.width + '-' + colorScheme + '.png'), fullPage: true, animations: 'disabled' });
        }
        if (snapshots && viewport.width === 1440 && ['/history', '/admin/users'].includes(path)) {
          await page.screenshot({ path: join(snapshots, 'lab' + path.replaceAll('/', '-') + '-' + colorScheme + '.png'), fullPage: true, animations: 'disabled' });
        }
        if (path === '/' && [390, 768, 1024].includes(viewport.width)) await checkChartTouch(page);
        if (path === '/history' && [768, 1024].includes(viewport.width)) await checkHistoryZoom(page, true);
      }
      await context.clearCookies();
      for (const [path, title] of [['/login', 'Вход в лабораторию'], ['/register', 'Создать аккаунт']]) {
        await open(page, path, title);
        await adaptive(page, hasTouch);
      }
      await context.close();
    }
  }
  assert.deepEqual(errors, [], 'Browser rendering or CSP errors');
  console.log('Browser OK: registration, session, profile, publication, device, sensor, measurement, keyboard, 6 viewport sizes and both themes.');
} finally {
  if (browser) await browser.close();
  if (server && server.exitCode === null) {
    if (process.platform === 'win32') {
      spawnSync('taskkill.exe', ['/PID', String(server.pid), '/T', '/F'], { windowsHide: true });
    } else {
      server.kill();
    }
    await delay(500);
  }
  // Only the SQLite directory created by this run is removed.
  const resolved = realpathSync(temporary);
  assert.ok(dirname(resolved) === tempRoot && basename(resolved).startsWith('farvater-browser-'));
  rmSync(resolved, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
}
