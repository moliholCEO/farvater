import { useLayoutEffect, useState } from 'react';
import {
  ArrowDown, ArrowDownRight, ArrowUpRight, ChevronDown, Clock3,
  Droplets, FlaskConical, Gauge, Megaphone, Minus, Sun, Thermometer, Waves, Wind,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import buoy from '../../assets/buoy-transparent.png';
import { ChoiceRail } from '../components/ChoiceRail';
import { SeriesPlot } from '../components/MeasurementChart';
import { HOUR } from '../components/chartGeometry';
import { LoadState, PageHeading, Pagination, SelectField } from '../components/UI';
import { useData } from '../hooks/useData';
import { useOverviewReveal } from '../hooks/useOverviewReveal';
import { query } from '../services/api';
import { displayUnit, displayValue, formatDate, numeric, sensorMedium, sensorTone } from '../services/format';
import { AboutStation } from './AboutStation';

const WATER = 'water_temperature', AIR = 'air_temperature', PRESSURE = 'pressure';
const icons = {
  [WATER]: Waves, [AIR]: Sun, [PRESSURE]: Gauge, humidity: Wind,
  current_speed: Waves, turbidity: Droplets, ph: FlaskConical, tds: Gauge,
};
const statuses = { demo: 'Демонстрационные данные', recent: 'Есть свежие данные', stale: 'Давно не обновлялась', empty: 'Нет замеров' };
const periods = [6, 12, 24].map(value => ({ value, label: value + ' ч',
  name: value === 24 ? 'За 24 часа' : `За ${value} часов` }));

function useOverviewSeries(id) {
  return useData(id ? query('/measurements/series', { sensor_id: id, hours: 48 }) : null);
}

function usePreviousPressure(reading, measuredAt) {
  const timestamp = Date.parse(measuredAt) - HOUR;
  // Preserve any sub-millisecond digits for the API's exact timestamp filter.
  const suffix = measuredAt?.match(/\.\d{3}(\d+)Z$/)?.[1] ?? '';
  const hourAgo = Number.isFinite(timestamp) ? new Date(timestamp).toISOString().replace('Z', suffix + 'Z') : null;
  const { data } = useData(hourAgo && reading?.value != null ? query('/measurements', {
    sensor_id: reading.sensor.id, from: hourAgo, to: hourAgo, per_page: 1,
  }) : null);
  return data?.items[0]?.value;
}

function HourlyChange({ value, previous, type }) {
  if (value == null || previous == null) return <p className="metric-change muted">Нет данных за час</p>;
  const delta = Math.round(displayValue(type, value - previous) * 10) / 10;
  const Icon = delta > 0 ? ArrowUpRight : delta < 0 ? ArrowDownRight : Minus;
  return <p className={'metric-change trend-' + sensorTone(type)}>
    <Icon size={14} aria-hidden="true" />
    <strong>{delta > 0 ? '+' : delta < 0 ? '−' : ''}{numeric(Math.abs(delta))} <span className="trend-unit">{displayUnit(type)}</span></strong>
    <span>за час</span>
  </p>;
}

function Readout({ sensor, value, compact }) {
  if (value == null) return <p className="metric-empty">Нет данных</p>;
  return <p className="metric-value">
    {numeric(displayValue(sensor.type, value), compact ? 6 : 1)}
    <span>{displayUnit(sensor.type)}</span>
  </p>;
}

function Metric({ reading, previous, index }) {
  const { sensor, value } = reading;
  const Icon = icons[sensor.type.code] || Gauge;
  const color = sensorTone(sensor.type);
  const showHourly = [WATER, AIR, PRESSURE].includes(sensor.type.code);
  return <article className={'metric metric-' + color} data-overview-reveal={'metric' + index}>
    <h3 className="metric-label"><Icon size={17} aria-hidden="true" />{sensor.name}</h3>
    <Readout sensor={sensor} value={value} />
    {showHourly && <HourlyChange value={value} previous={previous} type={sensor.type} />}
  </article>;
}

function ExtraMetric({ reading, fetchArchive, groupLabel }) {
  const { sensor, value } = reading;
  const archive = useData(fetchArchive && value === null
    ? query('/measurements', { sensor_id: sensor.id, per_page: 1 }) : null);
  const previous = archive.data?.items[0];
  const Icon = icons[sensor.type.code] || Gauge;
  const color = sensorTone(sensor.type);
  return <div className={'extra-metric metric-' + color}>
    {groupLabel && <h3 className="sensor-group-label">{groupLabel}</h3>}
    <h4 className="metric-label"><Icon size={15} aria-hidden="true" />{sensor.name}</h4>
    <Readout sensor={sensor} value={value ?? previous?.value ?? null} compact />
    {previous && <p className="metric-history">Архив · <time dateTime={previous.measured_at}>
      {formatDate(previous.measured_at)}
    </time></p>}
  </div>;
}

function ExtraReadings({ readings, open, onToggle, fetchArchive }) {
  const areas = [['Вода', 'water'], ['Воздух', 'air'], ['Другие датчики', 'neutral']]
    .map(([label, medium]) => [label, readings.filter(({ sensor }) => sensorMedium(sensor.type) === medium)]);
  return <>
    <button className="button sensor-disclosure" type="button" aria-expanded={open} data-overview-reveal="extraReadings"
      aria-controls="extra-sensors" onClick={onToggle}>
      {open ? 'Свернуть' : 'Все показания'}<ChevronDown size={16} aria-hidden="true" />
    </button>
    <div id="extra-sensors" className="sensor-reveal" data-open={open} inert={!open}>
      <div>
        <div className="sensor-groups">
          {areas.filter(([, items]) => items.length).map(([label, items]) => <section key={label} className="sensor-group" aria-label={label}>
            {items.map((reading, index) => <ExtraMetric key={reading.sensor.id} reading={reading} fetchArchive={fetchArchive}
              groupLabel={index === 0 ? label : undefined} />)}
          </section>)}
        </div>
      </div>
    </div>
  </>;
}

function Announcements() {
  const [page, setPage] = useState(1);
  const posts = useData(query('/posts', { page, per_page: 5 }));
  const shown = posts.data || posts.previousData;
  if (!shown?.items.length && !posts.error) return null;
  return <aside className="announcement" aria-label="Объявления" aria-busy={posts.loading || undefined}
    data-overview-reveal="announcement">
    <Megaphone size={16} aria-hidden="true" />
    <div className="announcement-body">
      <LoadState state={{ ...posts, loading: !shown && posts.loading }}>
        {(shown?.items || []).map(post => <article key={post.id} className="announcement-item">
          <div className="section-head">
            <h3>{post.title}</h3><time dateTime={post.published_at}>{formatDate(post.published_at)}</time>
          </div>
          <p>{post.content}</p>
        </article>)}
        {shown?.pages > 1 && <Pagination result={shown} page={shown.page} onChange={setPage} />}
      </LoadState>
    </div>
  </aside>;
}

export function Home() {
  const { search } = useLocation();
  const deviceId = new URLSearchParams(search).get('device');
  return <StationOverview key={deviceId} deviceId={deviceId} />;
}

function scrollToOverviewSection(id) {
  const target = document.getElementById(id);
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({
    block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  });
}

function StationOverview({ deviceId }) {
  const { pathname, hash, key } = useLocation();
  const about = pathname === '/about' || hash === '#o-proekte';
  const reveal = useOverviewReveal(!about);
  const projectReveal = useOverviewReveal(about);
  const devices = useData('/devices', { all: true });
  const [hours, setHours] = useState(24);
  const [selectedSensor, setSelectedSensor] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [opened, setOpened] = useState(false);
  const station = deviceId == null ? devices.data?.[0] : devices.data?.find(entry => String(entry.id) === deviceId);
  const active = station?.id;
  const overview = query('/', { device: deviceId });
  const latest = useData(active ? query('/measurements/latest', { device_id: active }) : null);
  const displayed = latest.data || latest.previousData;
  const device = displayed?.device || station;
  const readings = displayed?.items || [];
  const named = [WATER, AIR, PRESSURE].map(code => readings.find(item => item.sensor.type.code === code));
  const metrics = named.some(Boolean) ? named.filter(Boolean) : readings.slice(0, 3);
  const extras = readings.filter(item => !metrics.includes(item));
  const [water, air, pressure] = named;
  const waterSeries = useOverviewSeries(water?.sensor.id);
  const airSeries = useOverviewSeries(air?.sensor.id);
  const measuredAt = displayed?.batch?.measured_at;
  const hourAgo = Date.parse(measuredAt) - HOUR;
  const atPreviousHour = point => Date.parse(point.measured_at) === hourAgo;
  const previousValues = {
    [WATER]: waterSeries.data?.items.find(atPreviousHour)?.value,
    [AIR]: airSeries.data?.items.find(atPreviousHour)?.value,
    [PRESSURE]: usePreviousPressure(pressure, measuredAt),
  };
  const temperatureChoices = [water, air].filter(Boolean).map(({ sensor }) => ({
    value: sensor.id, label: sensor.type.code === WATER ? 'Вода' : 'Воздух',
  }));
  const additional = readings.filter(({ sensor }) => !temperatureChoices.some(choice => choice.value === sensor.id));
  const sensor = readings.find(item => item.sensor.id === Number(selectedSensor))?.sensor
    || water?.sensor || air?.sensor || readings.find(item => item.value !== null)?.sensor || readings[0]?.sensor;
  const tempSelected = temperatureChoices.some(choice => choice.value === sensor?.id);
  const otherSeries = useOverviewSeries(tempSelected ? undefined : sensor?.id);
  const chartState = sensor?.id === water?.sensor.id && water ? waterSeries
    : sensor?.id === air?.sensor.id && air ? airSeries : otherSeries;

  useLayoutEffect(() => {
    if (about || !['#history', '#pokazaniya'].includes(hash)) return;
    const request = requestAnimationFrame(() => scrollToOverviewSection(hash.slice(1)));
    return () => cancelAnimationFrame(request);
  }, [about, hash, key]);

  return <div ref={about ? projectReveal : reveal}>
    <section className={'hero station-intro' + (about ? ' project-intro' : '')}>
      <div className="station-copy" data-active={!about} inert={about} aria-hidden={about || undefined}>
        <PageHeading title="Обзор станции" reveal
          description="Показания воды и воздуха у речного буя «Фарватер».">
          <button type="button" className="button primary station-history" data-overview-reveal="historyLink"
            onClick={() => scrollToOverviewSection('history')}>
            История замеров <ArrowDown size={16} />
          </button>
        </PageHeading>
      </div>
      <div className="station-copy" data-active={about} inert={!about} aria-hidden={!about || undefined}>
        <PageHeading title="Речной буй «Фарватер»" reveal="about"
          description="«Фарватер» — проект мониторинга водоёмов. Он помогает увидеть, как меняются условия у одной точки наблюдения, и проследить путь замера от датчика до открытого журнала." />
      </div>
      <figure className="station-figure" data-overview-reveal={about ? 'aboutBuoy' : 'buoy'}>
        <img src={buoy} alt="Оранжевый измерительный буй «Фарватер»" width="1280" height="720" />
        <figcaption>
          <div className="station-identity">
            <strong>{device?.name || 'Измерительный буй'}</strong>
            {device?.serial_number && <code>{device.serial_number}</code>}
          </div>
          {device?.description && <span>{device.description}</span>}
        </figcaption>
      </figure>
    </section>
    {about && <AboutStation overview={overview} />}
    <div className="station-section" hidden={about}>
      <section id="pokazaniya" tabIndex={-1} aria-labelledby="latest-title" className="dashboard-section"
        aria-busy={latest.loading || undefined}>
        <div className="section-head">
          <div className="section-title">
            <h2 id="latest-title" data-overview-reveal="readingsTitle">Последние показания</h2>
            {device && <span className={'status status-' + device.status} data-overview-reveal="source">
              <i aria-hidden="true" />{statuses[device.status]}</span>}
          </div>
          <span className="timestamp" data-overview-reveal="time"><Clock3 size={15} aria-hidden="true" />
            {displayed?.batch ? <time dateTime={displayed.batch.measured_at}>{formatDate(displayed.batch.measured_at)}</time>
              : 'Нет времени замера'}</span>
        </div>
        <LoadState state={devices} empty={!station && (deviceId == null ? 'Устройства ещё не добавлены.' : 'Станция не найдена.')}>
          <LoadState state={{ ...latest, loading: latest.loading && !displayed }}
            empty={!readings.length && 'У устройства ещё нет датчиков.'}>
            <div className="measurement-block measurement-block--flat">
              <div className="metric-strip">
                {metrics.map((reading, index) => <Metric reading={reading} key={reading.sensor.id} index={index}
                  previous={previousValues[reading.sensor.type.code]} />)}
              </div>
              {extras.length > 0 && <ExtraReadings readings={extras} open={expanded} fetchArchive={opened}
                onToggle={() => { setExpanded(!expanded); setOpened(true); }} />}
            </div>
          </LoadState>
        </LoadState>
      </section>
      <Announcements />
      <section id="history" tabIndex={-1} className="station-chart" aria-labelledby="trend-title">
        <div className="section-head" data-overview-reveal="chartTitle">
          <h2 id="trend-title">Динамика показаний</h2>
          <Link className="button ghost text-link" to={query('/history', { device: active })}>
            Журнал измерений <ArrowUpRight size={16} />
          </Link>
        </div>
        <div className="chart-controls" role="group" aria-label="Настройки графика" data-overview-reveal="chartControls">
          {temperatureChoices.length > 0 && <ChoiceRail label="Датчик температуры" className="sensor-rail"
            options={temperatureChoices} value={sensor?.id} onChange={setSelectedSensor} />}
          <ChoiceRail label="Период графика" className="period-rail" options={periods} value={hours} onChange={setHours} />
          {/* Keep the additional-sensor control available for later restoration. */}
          {additional.length > 0 && <div hidden><SelectField label={temperatureChoices.length ? 'Другой датчик' : 'Датчик'}
            value={tempSelected ? '' : sensor?.id || ''} onChange={event => setSelectedSensor(event.target.value)}>
            {!!temperatureChoices.length && <option value="" disabled>Другой датчик</option>}
            {additional.map(({ sensor: item }) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </SelectField></div>}
        </div>
        <div data-overview-reveal="chart">
          <SeriesPlot state={{ ...chartState, loading: devices.loading || latest.loading || chartState.loading }}
            hours={hours} sensors={readings.map(item => item.sensor)} summary />
        </div>
      </section>
    </div>
  </div>;
}
