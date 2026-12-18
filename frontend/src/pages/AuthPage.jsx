import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Field, Message, PageHeading } from '../components/UI';
import { useAuth } from '../context/Auth';
import { fields, useMutation } from '../hooks/useMutation';
import { api } from '../services/api';

export function AuthPage({ register = false }) {
  const { signIn, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const mutation = useMutation();
  const destination = location.state?.from || '/';
  if (user) return <Navigate to={destination} replace />;

  function submit(event) {
    event.preventDefault();
    const data = fields(event.currentTarget);
    mutation.run(async () => {
      if (register) {
        await api('/auth/register', { method: 'POST', body: data });
        navigate('/login', { state: { email: data.email, registered: true }, replace: true });
      } else {
        await signIn(data);
        navigate(destination, { replace: true });
      }
    });
  }

  return <section className="auth-page">
    <PageHeading label="Фарватер" title={register ? 'Создать аккаунт' : 'Вход в лабораторию'}
      description={register ? 'Укажите имя и почту для доступа к личному кабинету.' : 'Войдите с почтой и паролем.'} />
    <form className="panel form-panel" onSubmit={submit}>
      {!register && location.state?.registered && <Message>Аккаунт создан. Теперь можно войти.</Message>}
      {register && <Field label="Имя пользователя" name="username" autoComplete="username"
        minLength={2} maxLength={40} required />}
      <Field label="Электронная почта" name="email" type="email" autoComplete="email" maxLength={254}
        defaultValue={location.state?.email} required />
      <Field password label="Пароль" name="password" autoComplete={register ? 'new-password' : 'current-password'}
        hint={register ? 'Не менее 10 символов.' : undefined} minLength={register ? 10 : undefined}
        maxLength={128} required />
      {register && <Field password label="Подтверждение пароля" name="password_confirmation"
        autoComplete="new-password" minLength={10} maxLength={128} required />}
      <Message error>{mutation.error}</Message>
      <button className="button primary" disabled={mutation.busy}>
        {mutation.busy ? 'Отправка…' : (register ? 'Создать аккаунт' : 'Войти')}
      </button>
    </form>
    <p className="auth-link">{register ? 'Уже есть аккаунт?' : 'Первый раз здесь?'}{' '}
      <Link to={register ? '/login' : '/register'}>{register ? 'Войти' : 'Зарегистрироваться'}</Link>
    </p>
  </section>;
}
