import { displayValue, sensorTone } from '../services/format';

export const HOUR = 3600000;
const mix = (a, b, t) => a + (b - a) * t;
const mixRange = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
const emptyScale = { range: [0, 1], ticks: [] };

function scheduledInterval(points) {
  const steps = points.slice(1).map((point, index) => point.time - points[index].time);
  if (steps.length < 3) return null;
  const median = steps.slice().sort((a, b) => a - b)[Math.floor(steps.length / 2)];
  return steps.filter(step => Math.abs(step - median) <= median * .1).length >= steps.length * .6
    ? median : null;
}

export function toSeries(data) {
  const points = data.items.map(point => ({
    time: Date.parse(point.measured_at),
    value: point.value === null ? null : displayValue(data.sensor.type, point.value),
    demo: point.is_test,
  }));
  const interval = data.total > points.length ? null : scheduledInterval(points);
  const runs = [];
  let run;
  for (const point of points) {
    if (point.value === null) {
      run = undefined;
      continue;
    }
    if (!run || (interval && point.time - run.at(-1).time > interval * 1.5)) {
      run = [];
      runs.push(run);
    }
    run.push(point);
  }
  return {
    sensor: data.sensor, total: data.total, points, runs, interval,
    topology: runs.map(segment => segment.map(point => point.time).join(',')).join('|'),
    tone: { water: 'var(--water-ink)', air: 'var(--air-ink)', neutral: 'var(--chart-line)' }[sensorTone(data.sensor.type)],
  };
}

function scale(values, temperature) {
  if (!values.length) return emptyScale;
  const low = Math.min(...values);
  const high = Math.max(...values);
  const span = (high - low) / 5 || Math.abs(high) * .05;
  const distance = Math.max(temperature ? .5 : 1e-9, span);
  const power = 10 ** Math.floor(Math.log10(distance));
  const step = [1, 2, 5, 10].find(factor => factor * power >= distance) * power;
  const pad = low === high ? 1 : 0;
  const start = Math.floor(low / step) - pad;
  const end = Math.ceil(high / step) + pad;
  const ticks = Array.from({ length: end - start + 1 }, (_, index) => (start + index) * step);
  return { range: [ticks[0], ticks.at(-1)], ticks };
}

export function chartScene(series, hours, window) {
  const first = series.points[0]?.time;
  const last = series.points.at(-1)?.time;
  const x = window || (last === undefined ? [0, 1] : hours ? [last - hours * HOUR, last]
    : first === last ? [first - HOUR / 2, last + HOUR / 2] : [first, last]);
  // The station chart uses the same day scale for all three main periods.
  const scaleStart = hours ? last - Math.max(24, hours) * HOUR : x[0];
  const visible = series.runs.flat().filter(point => point.time >= x[0] && point.time <= x[1]);
  const fullScale = window ? visible : series.runs.flat().filter(point => point.time >= scaleStart);
  const axis = scale(fullScale.map(point => point.value), series.sensor.type.unit === '°C');
  return {
    x, y: axis.range, ticks: axis.ticks, visible, series,
    layers: series.runs.length ? [{ runs: series.runs, topology: series.topology, tone: series.tone, opacity: 1 }] : [],
  };
}

export function chartTransition(from, to) {
  const matching = from.layers.find(layer => layer.topology === to.series.topology);
  const outgoing = from.layers.filter(layer => layer !== matching);
  const duration = from.series.sensor.id === to.series.sensor.id ? 350 : 220;
  return {
    duration,
    draw(progress) {
      const t = 1 - (1 - progress) ** 3;
      const layers = outgoing.map(layer => ({ ...layer, opacity: layer.opacity * (1 - t) }));
      if (to.layers.length) {
        const [target] = to.layers;
        layers.push(matching ? {
          ...target,
          opacity: mix(matching.opacity, 1, t),
          tone: matching.tone === target.tone ? target.tone
            : `color-mix(in srgb, ${matching.tone} ${(1 - t) * 100}%, ${target.tone})`,
          runs: target.runs === matching.runs ? target.runs : target.runs.map((run, r) =>
            run.map((point, i) => ({ ...point, value: mix(matching.runs[r][i].value, point.value, t) }))),
        } : { ...target, opacity: t });
      }
      return {
        ...to, x: mixRange(from.x, to.x, t), y: mixRange(from.y, to.y, t), layers,
        grid: [...new Set([...from.ticks, ...to.ticks])].map(value => ({
          value,
          opacity: from.ticks.includes(value) && to.ticks.includes(value) ? 1 : to.ticks.includes(value) ? t : 1 - t,
        })),
      };
    },
  };
}

// Monotone cubic from main. The tangents stay within adjacent measured values.
export function tracePath(points) {
  const slopes = points.slice(1).map((point, index) => (point.y - points[index].y) / (point.x - points[index].x));
  const tangents = points.map((_, index) => {
    if (!index) return slopes[0];
    if (index === points.length - 1) return slopes[index - 1];
    const before = slopes[index - 1], after = slopes[index];
    return before * after > 0 ? 2 * before * after / (before + after) : 0;
  });
  let path = `M${points[0].x.toFixed(2)},${points[0].y.toFixed(2)}`;
  for (let index = 1; index < points.length; index += 1) {
    const prev = points[index - 1], next = points[index];
    const step = (next.x - prev.x) / 3;
    path += ` C${(prev.x + step).toFixed(2)},${(prev.y + step * tangents[index - 1]).toFixed(2)} ${(next.x - step).toFixed(2)},${(next.y - step * tangents[index]).toFixed(2)} ${next.x.toFixed(2)},${next.y.toFixed(2)}`;
  }
  return path;
}

export function nearestPoint(points, time) {
  let left = 0, right = points.length - 1;
  while (left < right) {
    const middle = Math.floor((left + right) / 2);
    if (points[middle].time < time) left = middle + 1;
    else right = middle;
  }
  if (left > 0 && time - points[left - 1].time < points[left].time - time) left -= 1;
  return points[left];
}
