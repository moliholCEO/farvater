import { LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Field, Message, PageHeading } from '../components/UI';
import { useAuth } from '../context/Auth';
import { fields, useMutation } from '../hooks/useMutation';
import { api } from '../services/api';
import { formatDate } from '../services/format';

export function Account() {
  const { user, updateUser, signOut } = useAuth();
  const name = useMutation();
  const password = useMutation();
  const exit = useMutation();
  const navigate = useNavigate();
  return <>
    <PageHeading title="Личный кабинет" description="Управляйте именем пользователя и паролем." />
    <div className="account-grid">
      <section className="panel account-panel">
        <h2>Профиль</h2>
        <dl className="details">
          <div><dt>Почта</dt><dd>{user.email}</dd></div>
          <div><dt>Роль</dt><dd>{user.role === 'admin' ? 'Администратор' : 'Пользователь'}</dd></div>
          <div><dt>Дата регистрации</dt><dd>{formatDate(user.created_at)}</dd></div>
        </dl>
        <form className="form-stack" onSubmit={event => {
          event.preventDefault();
          const body = fields(event.currentTarget);
          name.run(async () => updateUser(await api('/users/me', { method: 'PATCH', body })), 'Имя сохранено.');
        }}>
          <Field label="Имя пользователя" defaultValue={user.username} name="username" autoComplete="username"
            minLength={2} maxLength={40} required />
          <Message error>{name.error}</Message><Message>{name.message}</Message>
          <button className="button primary" disabled={name.busy}>Сохранить имя</button>
        </form>
      </section>
      <section className="panel account-panel">
        <h2>Изменение пароля</h2>
        <form className="form-stack" onSubmit={event => {
          event.preventDefault();
          const form = event.currentTarget;
          const body = fields(form);
          password.run(async () => {
            updateUser((await api('/users/me/change-password', { method: 'POST', body })).user);
            form.reset();
          }, 'Пароль изменён.');
        }}>
          <Field password name="current_password" label="Текущий пароль" autoComplete="current-password" maxLength={128} required />
          <Field password name="password" label="Новый пароль" autoComplete="new-password" hint="Не менее 10 символов."
            minLength={10} maxLength={128} required />
          <Field password name="password_confirmation" label="Подтверждение пароля" autoComplete="new-password"
            minLength={10} maxLength={128} required />
          <Message error>{password.error}</Message><Message>{password.message}</Message>
          <button className="button primary" disabled={password.busy}>Изменить пароль</button>
        </form>
      </section>
    </div>
    <div className="account-exit">
      <button className="button outline" type="button" disabled={exit.busy} onClick={() => exit.run(async () => {
        await signOut();
        navigate('/');
      })}><LogOut size={17} />Выйти из аккаунта</button>
      <Message error>{exit.error}</Message>
    </div>
  </>;
}
