import { useId, useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Inbox } from 'lucide-react';

export function PageHeading({ label, title, description, children, reveal = false }) {
  return <header className="page-heading">
    {label && <p className="eyebrow">{label}</p>}
    <h1 data-overview-reveal={reveal === 'about' ? 'aboutTitle' : reveal ? 'title' : undefined}>{title}</h1>
    {description && <p className="page-description"
      data-overview-reveal={reveal === 'about' ? 'aboutDescription' : reveal ? 'description' : undefined}>{description}</p>}
    {children}
  </header>;
}

export function Empty({ children }) {
  return <div className="empty"><Inbox aria-hidden="true" size={22} /><p>{children}</p></div>;
}

export function Message({ error, children }) {
  if (!children) return null;
  return <p className={error ? 'message message-error' : 'message'} role={error ? 'alert' : 'status'}>{children}</p>;
}

export function LoadState({ state, empty, children }) {
  if (state.loading) return <p className="loading" role="status">Загрузка…</p>;
  if (state.error) return <Message error>{state.error}</Message>;
  if (empty) return <Empty>{empty}</Empty>;
  return children;
}

export function Field({ label, hint, password = false, ...props }) {
  const [visible, setVisible] = useState(false);
  const id = useId();
  const control = <input id={id} aria-describedby={hint ? id + '-hint' : undefined}
    {...props} type={password ? (visible ? 'text' : 'password') : props.type} />;
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    {password ? <div className="password-field">
      {control}
      <button className="icon-btn password-toggle" type="button" onClick={() => setVisible(!visible)}
        aria-label={visible ? 'Скрыть пароль' : 'Показать пароль'} aria-controls={id}>
        {visible ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div> : control}
    {hint && <small id={id + '-hint'}>{hint}</small>}
  </div>;
}

export function SelectField({ label, children, ...props }) {
  const id = useId();
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    <select id={id} {...props}>{children}</select>
  </div>;
}

export function TextArea({ label, ...props }) {
  const id = useId();
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    <textarea id={id} {...props} />
  </div>;
}

export function Pagination({ result, page, onChange, disabled = false }) {
  if (!result?.total) return null;
  return <div className="pagination">
    <p>Страница {page} из {result.pages} <span>·</span> Всего {result.total}</p>
    <div className="button-row">
      <button className="icon-btn outline" type="button" aria-label="Предыдущая страница"
        disabled={disabled || page <= 1} onClick={() => onChange(page - 1)}><ArrowLeft size={17} /></button>
      <button className="icon-btn outline" type="button" aria-label="Следующая страница"
        disabled={disabled || page >= result.pages} onClick={() => onChange(page + 1)}><ArrowRight size={17} /></button>
    </div>
  </div>;
}
