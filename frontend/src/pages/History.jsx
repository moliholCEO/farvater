import { useState } from 'react';
import { FlaskConical } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import MeasurementChart from '../components/MeasurementChart';
import { ChoiceRail } from '../components/ChoiceRail';
import { HOUR } from '../components/chartGeometry';
import { Field, LoadState, Message, PageHeading, Pagination, SelectField } from '../components/UI';
import { useData } from '../hooks/useData';
import { useOverviewReveal } from '../hooks/useOverviewReveal';
import { query } from '../services/api';
import { displayUnit, displayValue, formatDate, numeric } from '../services/format';

function timeBoundary(date, end = false) {
  if (!date) return undefined;
  return new Date(date + (end ? 'T23:59:59.999' : 'T00:00:00')).toISOString();
}

const periods = [
  { value: '24', label: '24 ч', name: 'За 24 часа' }, { value: '168', label: '7 дней' },
  { value: '720', label: '30 дней' }, { value: 'all', label: 'Всё время' },
];

export function History({ embedded = false }) {
  const [params] = useSearchParams();
  if (embedded) return <AdminHistory />;
  const device = params.get('device');
  const kind = params.get('type');
  return <PublicHistory key={`${device}:${kind}`} device={device} kind={kind} />;
}

function PublicHistory({ device, kind }) {
  const reveal = useOverviewReveal(true);
  const [selected, setSelected] = useState('');
  const [period, setPeriod] = useState('24');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [sort, setSort] = useState('desc');
  const [page, setPage] = useState(1);
  const devices = useData('/devices', { all: true });
  const station = device == null ? devices.data?.[0] : devices.data?.find(item => String(item.id) === device);
  const sensors = useData(station ? `/devices/${station.id}/sensors` : null, { all: true });
  const options = sensors.data || [];
  const sensor = options.find(item => String(item.id) === selected)
    || options.find(item => String(item.type.id) === kind) || options[0];
  const hours = period === 'custom' || period === 'all' ? undefined : Number(period);
  const latest = useData(station && hours ? query('/measurements/latest', { device_id: station.id }) : null);
  const anchor = Date.parse(latest.data?.batch?.measured_at);
  const invalid = period === 'custom' && Boolean(start && end && start > end);
  const from = invalid ? undefined : period === 'custom' ? timeBoundary(start)
    : hours && Number.isFinite(anchor) ? new Date(anchor - hours * HOUR).toISOString() : undefined;
  const to = period === 'custom' && !invalid ? timeBoundary(end, true) : undefined;
  const waiting = devices.loading || sensors.loading || Boolean(hours && latest.loading);
  const history = useData(sensor && !invalid && !waiting && (!hours || !latest.error) ? query('/measurements', {
    device_id: station.id, sensor_id: sensor.id, from, to, page, sort, per_page: 15,
  }) : null);

  function change(setter, value) { setter(value); setPage(1); }

  return <div className="public-history" ref={reveal}>
    <div data-overview-reveal="historyIntro">
      <PageHeading title="История измерений" description={station?.name || 'Архив показаний станции'} />
    </div>
    <section className="public-history-chart" aria-labelledby="history-chart-title">
      <div className="section-head history-toolbar" data-overview-reveal="historyControls">
        <h2 id="history-chart-title">График измерений</h2>
        {sensor && <SelectField label="Датчик" value={sensor.id}
          onChange={event => change(setSelected, event.target.value)}>
          {options.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </SelectField>}
      </div>
      <div className="history-periods" data-overview-reveal="historyPeriod">
        <div className="chart-controls"><ChoiceRail label="Период журнала" options={periods}
          className="period-rail" value={period} onChange={value => change(setPeriod, value)} />
          <button type="button" className="button ghost" aria-expanded={period === 'custom'} aria-controls="history-dates"
            onClick={() => change(setPeriod, period === 'custom' ? '24' : 'custom')}>Свой период</button>
        </div>
        <div className="history-dates" id="history-dates" hidden={period !== 'custom'}>
          <Field label="Период с" type="date" value={start} onChange={event => change(setStart, event.target.value)} />
          <Field label="Период по" type="date" value={end} onChange={event => change(setEnd, event.target.value)} />
        </div>
      </div>
      <Message error>{devices.error || sensors.error || (hours && latest.error)
        || (invalid && 'Дата начала должна быть раньше даты окончания.')}</Message>
      <div data-overview-reveal="historyPlot">
        <MeasurementChart sensorId={invalid ? undefined : sensor?.id} sensors={options} hours={hours} from={from} to={to}
          waiting={waiting} summary interactive empty={invalid ? 'Укажите корректные даты.'
            : !station && device != null ? 'Станция не найдена.' : 'За этот период нет показаний для графика.'} />
      </div>
    </section>
    {!invalid && <HistoryTable history={{ ...history, loading: history.loading || waiting }} sort={sort}
      onSort={event => change(setSort, event.target.value)} onPage={setPage} publicView />}
  </div>;
}

function AdminHistory() {
  const [params, setParams] = useSearchParams();
  const device = params.get('device') || '';
  const kind = params.get('type') || '';
  const [seriesDevice, setSeriesDevice] = useState('');
  const [seriesSensor, setSeriesSensor] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [sort, setSort] = useState('desc');
  const [page, setPage] = useState(1);
  const devices = useData('/devices', { all: true });
  const types = useData('/sensor-types', { all: true });
  const chartDevice = device || seriesDevice || devices.data?.[0]?.id;
  const sensors = useData(chartDevice ? '/devices/' + chartDevice + '/sensors' : null, { all: true });
  const options = (sensors.data || []).filter(entry => !kind || entry.type.id === Number(kind));
  const chartSensor = options.find(item => item.id === Number(seriesSensor)) || options[0];
  const invalid = Boolean(start && end && start > end);
  const from = invalid ? undefined : timeBoundary(start);
  const to = invalid ? undefined : timeBoundary(end, true);
  const history = useData(invalid ? null : query('/measurements', {
    device_id: device, sensor_type_id: kind, from, to, page, sort, per_page: 15,
  }));

  function selectFilter(name, value) {
    const updated = new URLSearchParams(params);
    if (value) updated.set(name, value); else updated.delete(name);
    setParams(updated, { replace: true });
    setSeriesSensor('');
    setPage(1);
  }
  function update(setter) {
    return event => { setter(event.target.value); setPage(1); };
  }
  return <>
    <div className="panel history-analysis">
      <section className="history-filters" aria-label="Фильтры измерений">
        <div className="filters">
          <SelectField label="Устройство" value={device} onChange={event => selectFilter('device', event.target.value)}>
            <option value="">Все устройства</option>
            {(devices.data || []).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </SelectField>
          <SelectField label="Тип датчика" value={kind} onChange={event => selectFilter('type', event.target.value)}>
            <option value="">Все типы</option>
            {(types.data || []).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </SelectField>
          <Field label="Период с" type="date" value={start} onChange={update(setStart)} />
          <Field label="Период по" type="date" value={end} onChange={update(setEnd)} />
        </div>
        <Message error>{devices.error || types.error || (invalid && 'Дата начала должна быть раньше даты окончания.')}</Message>
      </section>
      {!invalid && <section className="chart-panel history-chart" aria-labelledby="history-chart-title">
        <div className="section-head">
          <div><h2 id="history-chart-title">График измерений</h2>
            {chartSensor && <p className="muted">{devices.data?.find(item => item.id === Number(chartDevice))?.name}</p>}</div>
          <div className="chart-filter-controls">
            {!device && devices.data?.length > 1 && <SelectField label="Устройство на графике" value={chartDevice}
              onChange={event => { setSeriesDevice(event.target.value); setSeriesSensor(''); }}>
              {devices.data.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </SelectField>}
            {options.length > 0 && <SelectField label="Датчик на графике" value={chartSensor.id}
              onChange={event => setSeriesSensor(event.target.value)}>
              {options.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </SelectField>}
          </div>
        </div>
        <Message error>{sensors.error}</Message>
        <MeasurementChart sensorId={chartSensor?.id} sensors={options} from={from} to={to}
          waiting={devices.loading || sensors.loading} empty="Для выбранных фильтров нет показаний." />
      </section>}
    </div>
    {!invalid && <HistoryTable history={history} sort={sort} onSort={update(setSort)} onPage={setPage} />}
  </>;
}

function HistoryTable({ history, sort, onSort, onPage, publicView = false }) {
  const shown = history.data || (history.loading ? history.previousData : null);
  const results = shown?.items || [];
  return <section className={publicView ? 'table-panel public-history-table' : 'panel table-panel'} aria-labelledby="history-table-title"
        data-overview-reveal={publicView ? 'historyTable' : undefined}
        aria-busy={history.loading || undefined}>
        <div className="section-head table-head">
          <h2 id="history-table-title">Журнал измерений</h2>
          <SelectField label="Сортировка" value={sort} onChange={onSort}>
            <option value="desc">Сначала новые</option><option value="asc">Сначала старые</option>
          </SelectField>
        </div>
        <LoadState state={{ ...history, loading: history.loading && !shown }}
          empty={!results.length && 'Измерений по выбранным фильтрам нет.'}>
          <div className="table-scroll" tabIndex={0} role="region" aria-label="Журнал измерений">
            <table className="responsive-table measurement-table">
              <thead><tr><th scope="col">Время измерения</th><th scope="col">Устройство</th><th scope="col">Датчик</th>
                <th scope="col" className="table-reading-heading">Значение</th><th scope="col">Источник</th></tr></thead>
              <tbody>{results.map(item => <tr key={item.id}>
                <td data-label="Время"><time dateTime={item.measured_at}>{formatDate(item.measured_at)}</time></td>
                <td data-label="Устройство">{item.device_name}</td>
                <td data-label="Датчик">{item.sensor.name}</td>
                <td data-label="Значение" className="table-value">
                  <span className="table-reading">
                    <span>{numeric(displayValue(item.sensor.type, item.value), 4)}</span>
                    {' '}<span className="table-unit">{displayUnit(item.sensor.type)}</span>
                  </span>
                </td>
                <td data-label="Источник">{item.is_test
                  ? <span className="status status-demo"><FlaskConical size={13} />Демо</span> : 'Станция'}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <Pagination result={shown} page={shown?.page} onChange={onPage} disabled={history.loading} />
        </LoadState>
      </section>;
}
