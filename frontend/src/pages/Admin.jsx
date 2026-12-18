import { useState } from 'react';
import { ArrowRight, Plus, Radio } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DeleteDialog } from '../components/DeleteDialog';
import { Field, LoadState, Message, Pagination, SelectField, TextArea } from '../components/UI';
import { useData } from '../hooks/useData';
import { fields, useMutation } from '../hooks/useMutation';
import { api, query } from '../services/api';
import { formatDate, localInputDate } from '../services/format';

function Feedback({ mutation }) {
  return <><Message error>{mutation.error}</Message><Message>{mutation.message}</Message></>;
}

export function AdminSummary() {
  const state = useData('/admin/summary');
  const counts = [
    ['devices', 'Устройства'], ['sensors', 'Датчики'], ['batches', 'Сеансы измерений'],
    ['posts', 'Объявления'], ['users', 'Пользователи'],
  ];
  return <section className="panel admin-panel">
    <h2>Состояние системы</h2>
    <LoadState state={state}>
      <dl className="admin-counts">
        {counts.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{state.data?.[key]}</dd></div>)}
      </dl>
    </LoadState>
    <Link to="/admin/readings" className="button outline">Добавить тестовый замер <ArrowRight size={17} /></Link>
  </section>;
}

export function AdminPosts() {
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const mutation = useMutation();
  const remove = useMutation();
  const state = useData(query('/posts', { visibility: 'all', page, per_page: 10 }), { revision });
  const items = state.data?.items || [];
  function submit(event) {
    event.preventDefault();
    const body = fields(event.currentTarget);
    body.published = body.published === 'on';
    mutation.run(async () => {
      await api(editing.id ? '/posts/' + editing.id : '/posts', { method: editing.id ? 'PATCH' : 'POST', body });
      setEditing(null);
      setPage(1);
      setRevision(value => value + 1);
    }, 'Объявление сохранено.');
  }
  return <section className="panel admin-panel">
    <div className="section-head"><h2>Объявления</h2>
      <button className="button primary" type="button" onClick={() => setEditing({})}><Plus size={17} />Создать объявление</button>
    </div>
    {editing && <form className="form-stack editor" key={editing.id || 'new'} onSubmit={submit}>
      <h3>{editing.id ? 'Редактирование объявления' : 'Новое объявление'}</h3>
      <Field label="Заголовок" name="title" defaultValue={editing.title} maxLength={140} required />
      <TextArea label="Текст" name="content" defaultValue={editing.content} maxLength={6000} required rows={5} />
      <label className="checkbox"><input type="checkbox" name="published" defaultChecked={Boolean(editing.published_at)} />Опубликовать на главной</label>
      <div className="button-row">
        <button className="button primary" disabled={mutation.busy}>Сохранить объявление</button>
        <button className="button ghost" type="button" onClick={() => setEditing(null)} disabled={mutation.busy}>Отмена</button>
      </div>
    </form>}
    <Feedback mutation={mutation} />
    <LoadState state={state} empty={!items.length && 'Объявлений пока нет.'}>
      <div className="admin-list">{items.map(post => <article className="admin-row" key={post.id}>
        <div><h3>{post.title}</h3>
          <p className="muted">{post.published_at ? 'Опубликовано' : 'Черновик'} · {post.author}</p>
          <p className="muted">Создано {formatDate(post.created_at)} · Изменено {formatDate(post.updated_at)}</p></div>
        <div className="button-row">
          <button className="button outline" type="button" onClick={() => setEditing(post)}>Редактировать</button>
          <button className="button ghost destructive" type="button" onClick={() => setDeleting(post)}>Удалить</button>
        </div>
      </article>)}</div>
      <Pagination result={state.data} page={page} onChange={setPage} />
    </LoadState>
    {deleting && <DeleteDialog title={deleting.title} mutation={remove} onClose={() => setDeleting(null)}
      onDelete={async close => remove.run(async () => {
        await api('/posts/' + deleting.id, { method: 'DELETE' });
        await close();
        if (editing?.id === deleting.id) setEditing(null);
        setPage(1); setRevision(value => value + 1);
      }, 'Объявление удалено.')} />}
    {!deleting && <Message>{remove.message}</Message>}
  </section>;
}

function SensorsEditor({ device, types }) {
  const path = '/devices/' + device.id + '/sensors';
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [revision, setRevision] = useState(0);
  const state = useData(path, { all: true, revision });
  const mutation = useMutation();
  const remove = useMutation();
  const sensors = state.data || [];
  return <section className="panel admin-panel">
    <div className="section-head"><h2>Датчики</h2><button className="button outline" type="button"
      onClick={() => setEditing({})}><Plus size={17} />Добавить датчик</button></div>
    <p className="muted">{device.name} · <code>{device.serial_number}</code></p>
    {editing && <form className="form-stack editor" key={editing.id || 'new'} onSubmit={event => {
      event.preventDefault();
      const body = fields(event.currentTarget);
      mutation.run(async () => {
        await api(editing.id ? path + '/' + editing.id : path, { method: editing.id ? 'PATCH' : 'POST', body });
        setEditing(null); setRevision(value => value + 1);
      }, 'Датчик сохранён.');
    }}>
      <h3>{editing.id ? 'Редактирование датчика' : 'Новый датчик'}</h3>
      <Field label="Название датчика" name="name" defaultValue={editing.name} maxLength={120} required />
      {!editing.id && <SelectField label="Тип датчика" name="sensor_type_id" required defaultValue="">
        <option value="" disabled>Выберите тип</option>
        {types.map(kind => <option key={kind.id} value={kind.id}>{kind.name} ({kind.unit})</option>)}
      </SelectField>}
      <div className="button-row">
        <button className="button primary" disabled={mutation.busy}>Сохранить датчик</button>
        <button className="button ghost" type="button" disabled={mutation.busy} onClick={() => setEditing(null)}>Отмена</button>
      </div>
    </form>}
    <Feedback mutation={mutation} />
    <LoadState state={state} empty={!sensors.length && 'Датчики ещё не добавлены.'}>
      <div className="admin-list">{sensors.map(sensor => <article key={sensor.id} className="admin-row">
        <div><h3>{sensor.name}</h3><p className="muted">{sensor.type.name} · {sensor.type.unit}</p></div>
        <div className="button-row">
          <button className="button outline" type="button" onClick={() => setEditing(sensor)}>Редактировать</button>
          <button className="button ghost destructive" type="button" onClick={() => setDeleting(sensor)}>Удалить</button>
        </div>
      </article>)}</div>
    </LoadState>
    {deleting && <DeleteDialog title={deleting.name} mutation={remove} onClose={() => setDeleting(null)}
      onDelete={async close => remove.run(async () => {
        await api(path + '/' + deleting.id, { method: 'DELETE' });
        await close();
        if (editing?.id === deleting.id) setEditing(null);
        setRevision(value => value + 1);
      }, 'Датчик удалён.')} />}
    {!deleting && <Message>{remove.message}</Message>}
  </section>;
}

export function AdminDevices() {
  const [deviceId, setDeviceId] = useState('');
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [revision, setRevision] = useState(0);
  const devices = useData('/devices', { all: true, revision });
  const types = useData('/sensor-types', { all: true });
  const items = devices.data || [];
  const device = items.find(item => item.id === Number(deviceId)) || items[0];
  const mutation = useMutation();
  const remove = useMutation();
  return <>
    <section className="panel admin-panel">
      <div className="section-head"><h2>Устройства</h2><button className="button primary" type="button"
        onClick={() => setEditing({})}><Plus size={17} />Добавить устройство</button></div>
      {editing && <form className="form-stack editor" key={editing.id || 'new'} onSubmit={event => {
        event.preventDefault();
        const body = fields(event.currentTarget);
        mutation.run(async () => {
          const saved = await api(editing.id ? '/devices/' + editing.id : '/devices',
            { method: editing.id ? 'PATCH' : 'POST', body });
          setDeviceId(saved.id); setEditing(null); setRevision(value => value + 1);
        }, 'Устройство сохранено.');
      }}>
        <h3>{editing.id ? 'Редактирование устройства' : 'Новое устройство'}</h3>
        <Field label="Название устройства" name="name" defaultValue={editing.name} maxLength={120} required />
        <Field label="Серийный номер" name="serial_number" defaultValue={editing.serial_number} maxLength={40}
          pattern="[A-Za-z0-9][A-Za-z0-9_\-]*" hint="Латинские буквы, цифры, дефис или подчёркивание." required />
        <TextArea label="Описание" name="description" rows={3} defaultValue={editing.description} maxLength={1000} />
        <div className="button-row">
          <button className="button primary" disabled={mutation.busy}>Сохранить устройство</button>
          <button className="button ghost" type="button" disabled={mutation.busy} onClick={() => setEditing(null)}>Отмена</button>
        </div>
      </form>}
      <Feedback mutation={mutation} />
      <LoadState state={devices} empty={!items.length && 'Устройства ещё не добавлены.'}>
        <div className="admin-list">{items.map(item => <article key={item.id} className="admin-row">
          <div><h3>{item.name}</h3><p className="muted"><code>{item.serial_number}</code></p></div>
          <div className="button-row">
            <button type="button" className="button outline" aria-pressed={device?.id === item.id}
              onClick={() => setDeviceId(item.id)}><Radio size={16} />Датчики</button>
            <button type="button" className="button outline" onClick={() => setEditing(item)}>Редактировать</button>
            <button type="button" className="button ghost destructive" onClick={() => setDeleting(item)}>Удалить</button>
          </div>
        </article>)}</div>
      </LoadState>
      {deleting && <DeleteDialog title={deleting.name} mutation={remove} onClose={() => setDeleting(null)}
        onDelete={async close => remove.run(async () => {
          await api('/devices/' + deleting.id, { method: 'DELETE' });
          await close();
          if (editing?.id === deleting.id) setEditing(null);
          setRevision(value => value + 1);
        }, 'Устройство удалено.')} />}
      {!deleting && <Message>{remove.message}</Message>}
    </section>
    <Message error>{types.error}</Message>
    {device && <SensorsEditor key={device.id} device={device} types={types.data || []} />}
  </>;
}

export function AdminReadings() {
  const [selected, setSelected] = useState('');
  const mutation = useMutation();
  const devices = useData('/devices', { all: true });
  const device = selected || devices.data?.[0]?.id;
  const sensors = useData(device ? '/devices/' + device + '/sensors' : null, { all: true });
  const items = sensors.data || [];
  return <section className="panel admin-panel">
    <div className="section-head"><h2>Новый сеанс измерений</h2><span className="status status-demo"><i />Демо</span></div>
    <p className="muted">Укажите локальное время и заполните показания нужных датчиков.</p>
    <LoadState state={devices} empty={!devices.data?.length && 'Сначала добавьте устройство.'}>
      <SelectField label="Устройство" value={device} onChange={event => setSelected(event.target.value)}>
        {(devices.data || []).map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
      </SelectField>
      <LoadState state={sensors} empty={!items.length && 'Добавьте датчик выбранному устройству.'}>
        <form className="form-stack editor" key={device} onSubmit={event => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = fields(form);
          mutation.run(async () => {
            const values = items.filter(item => data['sensor-' + item.id] !== '').map(item => ({
              sensor_id: item.id, value: Number(data['sensor-' + item.id]),
            }));
            if (!values.length) throw new Error('Введите хотя бы одно показание.');
            await api('/measurements', { method: 'POST', body: {
              device_id: Number(device), measured_at: new Date(data.measured_at).toISOString(), values,
            } });
            form.reset();
          }, 'Тестовый сеанс сохранён.');
        }}>
          <Field label="Время измерения" name="measured_at" type="datetime-local" defaultValue={localInputDate()} required />
          <div className="filters reading-fields">
            {items.map(item => <Field label={item.name + ', ' + item.type.unit} key={item.id}
              name={'sensor-' + item.id} type="number" step="any" />)}
          </div>
          <button className="button primary" disabled={mutation.busy}>Сохранить измерения</button>
        </form>
      </LoadState>
    </LoadState>
    <Feedback mutation={mutation} />
    {mutation.message && <Link className="button ghost text-link" to="/admin/history">Открыть историю <ArrowRight size={16} /></Link>}
  </section>;
}

export function AdminUsers() {
  const [page, setPage] = useState(1);
  const state = useData(query('/users', { page, per_page: 15 }));
  const items = state.data?.items || [];
  return <section className="panel admin-panel">
    <h2>Пользователи</h2>
    <LoadState state={state} empty={!items.length && 'Пользователей пока нет.'}>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Список пользователей">
        <table className="responsive-table"><thead><tr><th scope="col">Имя</th><th scope="col">Почта</th>
          <th scope="col">Роль</th><th scope="col">Регистрация</th></tr></thead>
          <tbody>{items.map(user => <tr key={user.id}>
            <td data-label="Имя">{user.username}</td><td data-label="Почта">{user.email}</td>
            <td data-label="Роль">{user.role === 'admin' ? <span className="status status-info">Администратор</span> : 'Пользователь'}</td>
            <td data-label="Регистрация">{formatDate(user.created_at)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <Pagination result={state.data} page={page} onChange={setPage} />
    </LoadState>
  </section>;
}
