import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useData } from '../hooks/useData';
import { useChartViewport } from '../hooks/useChartViewport';
import { query } from '../services/api';
import { displayUnit, formatClock, formatDate, formatDay, numeric } from '../services/format';
import { chartScene, chartTransition, HOUR, nearestPoint, toSeries, tracePath } from './chartGeometry';

function useChartFrame(scene, clear, direct) {
  const [frame, setFrame] = useState(null);
  const current = useRef(null);
  const request = useRef(null);
  useLayoutEffect(() => () => cancelAnimationFrame(request.current), []);
  useLayoutEffect(() => {
    if (!scene && !clear) return;
    cancelAnimationFrame(request.current);
    function show(next) {
      current.current = next;
      setFrame(next);
    }
    if (!scene) {
      if (clear) show(null);
      return;
    }
    const from = current.current;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    if (direct || !from || !from.series.points.length || motion.matches) {
      show(scene);
      return;
    }
    const end = scene.series.points.length ? scene : { ...scene, x: from.x, y: from.y };
    const transition = chartTransition(from, end);
    let started;
    function draw(now) {
      started ??= now;
      const progress = motion.matches ? 1 : Math.min(1, (now - started) / transition.duration);
      show(progress === 1 ? scene : transition.draw(progress));
      if (progress < 1) request.current = requestAnimationFrame(draw);
    }
    request.current = requestAnimationFrame(draw);
  }, [scene, clear, direct]);
  return frame;
}

function Trace({ layer, x, y, bottom, end }) {
  return <g style={{ color: layer.tone }} opacity={layer.opacity}>
    {layer.runs.map(run => {
      const points = run.map(point => ({ x: x(point.time), y: y(point.value) }));
      const first = points[0], last = points.at(-1);
      if (points.length === 1) return <circle key={run[0].time} cx={first.x} cy={first.y} r="2.8" fill="currentColor" />;
      const path = tracePath(points);
      return <g key={run[0].time}>
        <path className="plot-area" d={`${path} L${last.x},${bottom} L${first.x},${bottom} Z`} />
        <path className="plot-trace" d={path} />
      </g>;
    })}
    {end && <circle className="plot-end" cx={x(end.time)} cy={y(end.value)} r="3.5" />}
  </g>;
}

function valueText(value, unit, digits = 3) {
  return value == null ? 'Нет данных' : [numeric(value, digits), unit].filter(Boolean).join(' ');
}

function periodText([first, last]) {
  const a = formatDay(first), b = formatDay(last);
  return a === b ? `${b} · ${formatClock(first)}–${formatClock(last)}`
    : `${a}, ${formatClock(first)} — ${b}, ${formatClock(last)}`;
}

export function SeriesPlot({ state, hours, sensors = [], summary = false, interactive = false,
  empty = 'За этот период нет показаний для графика.' }) {
  const id = useId();
  const stage = useRef(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [selectedTime, setSelectedTime] = useState(null);
  const series = useMemo(() => state.data && toSeries(state.data), [state.data]);
  const base = useMemo(() => series && chartScene(series, hours), [hours, series]);
  const { width, height } = size;
  const left = width < 410 ? 44 : 56;
  const right = Math.max(left + 1, width - (width < 410 ? 19 : 26));
  const top = 11, bottom = Math.max(top + 1, height - 23);
  const domain = interactive && series?.points.length > 1 && series.runs.length ? base.x : null;
  // Keep enough time in view for adjacent samples, including when the API thins a long period.
  const minimumSpan = domain ? Math.max(1000, 2 * (series.interval ||
    (series.points.at(-1).time - series.points[0].time) / (series.points.length - 1))) : 0;
  const viewport = useChartViewport(stage, domain, minimumSpan, left, right - left, setSelectedTime);
  const scene = useMemo(() => viewport.active ? chartScene(series, hours, viewport.active) : base,
    [base, hours, series, viewport.active]);
  const frame = useChartFrame(scene, !state.loading && !state.error && !state.data, Boolean(viewport.active));
  const [startTime, endTime] = frame?.x || [0, 1];
  const [low, high] = frame?.y || [0, 1];
  const x = time => left + (time - startTime) * (right - left) / (endTime - startTime);
  const y = value => bottom - (value - low) * (bottom - top) / (high - low);
  const moving = Boolean(frame?.grid);
  const visible = frame?.visible || [];
  const selected = moving ? null : visible.find(point => point.time === selectedTime);
  const active = selected || visible.at(-1);
  const unit = displayUnit(frame?.series.sensor.type);
  const plotName = frame?.series.sensor.name;
  const showAxes = Boolean(width && frame && (visible.length || moving || viewport.active));
  const intervals = width < 460 ? 3 : 6;
  const labelTime = endTime - startTime > 30 * HOUR ? formatDay : formatClock;
  const range = visible.map(point => point.value);
  const stats = range.length ? [Math.min(...range), range.reduce((sum, value) => sum + value, 0) / range.length,
    Math.max(...range)] : [];
  const cursorX = selected ? x(selected.time) : 0;
  const cursorY = selected ? y(selected.value) : 0;

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) setSize({ width, height });
    });
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    function clearOutside(event) {
      if (!stage.current?.contains(event.target)) setSelectedTime(null);
    }
    document.addEventListener('pointerdown', clearOutside);
    return () => document.removeEventListener('pointerdown', clearOutside);
  }, []);

  function chooseAtPointer(event) {
    if (moving || !visible.length) return;
    const fraction = Math.max(0, Math.min(1,
      (event.clientX - stage.current.getBoundingClientRect().left - left) / (right - left)));
    const time = startTime + fraction * (endTime - startTime);
    const closest = nearestPoint(frame.series.points, time);
    const inside = closest && closest.time >= startTime && closest.time <= endTime;
    const near = inside && (!frame.series.interval || Math.abs(closest.time - time) <= frame.series.interval / 2);
    setSelectedTime(near && closest.value !== null ? closest.time : null);
  }

  function stepSelection(event) {
    if (viewport.key(event)) return;
    if (event.key === 'Escape') {
      setSelectedTime(null);
      return;
    }
    const last = visible.length - 1;
    const index = selected ? visible.indexOf(selected) : last;
    const positions = { ArrowLeft: index - 1, ArrowDown: index - 1, ArrowRight: index + 1,
      ArrowUp: index + 1, Home: 0, End: last };
    if (!visible.length || !Object.hasOwn(positions, event.key)) return;
    event.preventDefault();
    setSelectedTime(visible[Math.max(0, Math.min(last, positions[event.key]))].time);
  }

  return <div className="series-plot" aria-busy={state.loading || undefined}
    data-moving={moving || undefined} style={{ '--series-ink': frame?.series.tone }}>
    <div className="plot-meta">
      <div className="plot-title">
        <span key={plotName} className={plotName ? 'plot-current plot-label-update' : undefined}>
          {plotName}{plotName && unit ? `, ${unit}` : ''}
        </span>
        {sensors.map(sensor => <span className="plot-guide" key={sensor.id} aria-hidden="true">
          {sensor.name}, {displayUnit(sensor.type)}
        </span>)}
      </div>
      <span className="plot-range">{state.loading && frame ? 'Обновление…'
        : frame?.series.points.length && !state.error ? periodText(frame.x) : ''}</span>
    </div>
    {interactive && <div className="plot-zoom-tools">
      {domain && <p className="muted plot-zoom-hint"><span>Ctrl + колесо меняет масштаб. Перетаскивание сдвигает шкалу.</span>
        <span>Сведите или разведите два пальца для изменения масштаба.</span></p>}
      {viewport.active && <button className="button ghost" type="button" onClick={() => {
        viewport.reset();
        stage.current.focus();
      }}>Сбросить масштаб</button>}
    </div>}
    <div className="plot-stage" ref={stage} data-interactive={domain ? '' : undefined}
      data-zoomed={viewport.active ? '' : undefined}
      role={visible.length ? 'slider' : domain ? 'region' : undefined} tabIndex={visible.length || domain ? 0 : undefined}
      aria-label={visible.length || domain ? `Замеры · ${plotName}` : undefined}
      aria-describedby={visible.length || domain ? id + '-keys' : undefined}
      aria-valuemin={visible.length ? 1 : undefined} aria-valuemax={visible.length || undefined}
      aria-valuenow={active ? visible.indexOf(active) + 1 : undefined}
      aria-valuetext={active ? `${formatDate(active.time)} · ${valueText(active.value, unit)}${active.demo ? ' · Демо' : ''}` : undefined}
      onPointerMove={event => {
        if (!viewport.move(event) && (event.pointerType !== 'touch' || event.buttons)) chooseAtPointer(event);
      }}
      onPointerDown={event => { if (!viewport.down(event)) chooseAtPointer(event); }}
      onPointerUp={viewport.up}
      onLostPointerCapture={viewport.up}
      onPointerLeave={event => { if (event.pointerType !== 'touch') setSelectedTime(null); }}
      onPointerCancel={event => { viewport.up(event); setSelectedTime(null); }}
      onFocus={event => { if (event.currentTarget.matches(':focus-visible')) setSelectedTime(active?.time ?? null); }}
      onBlur={() => setSelectedTime(null)}
      onKeyDown={stepSelection}>
      <svg className="plot-svg" viewBox={`0 0 ${width || 1} ${height || 1}`} aria-hidden="true">
        <defs><clipPath id={id + '-clip'}><rect x={left} y={top - 4} width={right - left + 4} height={bottom - top + 8} /></clipPath></defs>
        {showAxes && <>
          {(frame.grid || frame.ticks.map(value => ({ value, opacity: 1 }))).filter(tick =>
            tick.value >= low - 1e-8 && tick.value <= high + 1e-8
          ).map(({ value, opacity }) => <g key={value} opacity={opacity}>
            <path className="plot-grid" d={`M${left} ${y(value)}H${right}`} />
            <text x={left - 7} y={y(value)} textAnchor="end" dy=".33em">{numeric(value, 3)}</text>
          </g>)}
          {Array.from({ length: intervals + 1 }, (_, index) => {
            const time = startTime + index / intervals * (endTime - startTime);
            return <g key={index}>
              <path className="plot-grid plot-grid-x" d={`M${x(time)} ${top}V${bottom}`} />
              <text data-time={time} x={x(time)} y={height - 5} textAnchor="middle">{labelTime(time)}</text>
            </g>;
          })}
          <g clipPath={`url(#${id}-clip)`}>
            {frame.layers.map((layer, index) => <Trace key={layer.topology} layer={layer} x={x} y={y}
              bottom={bottom} end={!moving && index === frame.layers.length - 1 ? visible.at(-1) : null} />)}
            {selected && <g className="plot-cursor" style={{ color: frame.series.tone }}>
              <line x1={cursorX} x2={cursorX} y1={top} y2={bottom} />
              <circle cx={cursorX} cy={cursorY} r="4.5" />
            </g>}
          </g>
        </>}
      </svg>
      {!visible.length && !moving && <p className="plot-placeholder" role={state.error ? 'alert' : 'status'}>
        {state.error || (state.loading ? 'Загрузка графика…' : empty)}
      </p>}
      {selected && <div className="chart-tooltip" aria-hidden="true"
        style={{ '--cursor-x': cursorX + 'px', top: cursorY > 80 ? cursorY - 10 : cursorY + 10,
          transform: cursorY > 80 ? 'translateY(-100%)' : undefined }}>
        <div className="plot-tooltip-meta">
          <time dateTime={new Date(selected.time).toISOString()}>{formatDate(selected.time)}</time>
          {selected.demo && <span className="plot-demo">Демо</span>}
        </div>
        <p className="plot-tooltip-value">{numeric(selected.value, 3)} <span className="plot-unit">{unit}</span></p>
      </div>}
    </div>
    <span className="sr-only" id={id + '-keys'}>Стрелки выбирают замер. Home и End переходят к началу и концу периода.
      {domain && ' Плюс и минус меняют масштаб. Shift со стрелками сдвигает диапазон. Ноль сбрасывает масштаб.'}
    </span>
    {(state.error && visible.length > 0) && <p className="plot-feedback" role="alert">{state.error}</p>}
    {summary && <dl className="plot-summary" aria-label="Статистика за период">
      {['Минимум', 'Средняя', 'Максимум'].map((label, index) => <div key={label}>
        <dt>{label}</dt><dd><span className="plot-label-update" key={(stats[index] ?? '') + (unit || '')}>
          {stats[index] == null ? 'Нет данных' : <>{numeric(stats[index], unit === '°C' ? 1 : 3)}
            {' '}<span className="plot-unit">{unit}</span></>}
        </span></dd>
      </div>)}
    </dl>}
    {frame?.series.total > frame?.series.points.length && <p className="muted chart-note">
      График показывает {frame.series.points.length} из {frame.series.total} точек.
    </p>}
  </div>;
}

export default function MeasurementChart({ sensorId, hours, from, to, waiting, sensors, empty, summary, interactive }) {
  const state = useData(sensorId ? query('/measurements/series', {
    sensor_id: sensorId, hours, from, to,
  }) : null);
  return <SeriesPlot state={waiting ? { ...state, loading: true } : state}
    hours={hours} sensors={sensors} empty={empty} summary={summary} interactive={interactive} />;
}
