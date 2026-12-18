import { BrowserRouter, Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { Message, PageHeading } from './components/UI';
import { AuthProvider, useAuth } from './context/Auth';
import { AdminLayout } from './layouts/AdminLayout';
import { Shell } from './layouts/Shell';
import { Account } from './pages/Account';
import { AdminDevices, AdminPosts, AdminReadings, AdminSummary, AdminUsers } from './pages/Admin';
import { AuthPage } from './pages/AuthPage';
import { History } from './pages/History';
import { Home } from './pages/Home';

function Gate({ admin = false }) {
  const { user, loading, error, refresh } = useAuth();
  const { pathname } = useLocation();
  if (loading) return <p className="loading" role="status">Проверяем сессию…</p>;
  if (error) return <><Message error>{error}</Message><button className="button outline" onClick={refresh}>Повторить</button></>;
  if (!user) return <Navigate to="/login" state={{ from: pathname }} replace />;
  if (admin && user.role !== 'admin') return <PageHeading title="Доступ ограничен"
    description="Этот раздел доступен администраторам."><Link className="button outline" to="/">На обзор</Link></PageHeading>;
  return <Outlet />;
}

export default function App() {
  return <BrowserRouter><AuthProvider><Routes>
    <Route element={<Shell />}>
      <Route element={<Home />}>
        <Route index element={<Outlet />} />
        <Route path="about" element={<Outlet />} />
      </Route>
      <Route path="history" element={<History />} />
      <Route path="login" element={<AuthPage key="login" />} />
      <Route path="register" element={<AuthPage key="register" register />} />
      <Route element={<Gate />}><Route path="account" element={<Account />} /></Route>
      <Route element={<Gate admin />}>
        <Route path="admin" element={<AdminLayout />}>
          <Route index element={<AdminSummary />} />
          <Route path="posts" element={<AdminPosts />} />
          <Route path="devices" element={<AdminDevices />} />
          <Route path="readings" element={<AdminReadings />} />
          <Route path="history" element={<History embedded />} />
          <Route path="users" element={<AdminUsers />} />
        </Route>
      </Route>
      <Route path="*" element={<PageHeading title="Страница не найдена">
        <Link className="button outline" to="/">На обзор</Link>
      </PageHeading>} />
    </Route>
  </Routes></AuthProvider></BrowserRouter>;
}
