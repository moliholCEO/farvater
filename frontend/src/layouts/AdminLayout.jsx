import { Activity, ClipboardList, Database, Megaphone, Radio, UsersRound } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { PageHeading } from '../components/UI';

const links = [
  ['/admin', 'Система', Activity], ['/admin/posts', 'Объявления', Megaphone],
  ['/admin/devices', 'Устройства и датчики', Radio], ['/admin/readings', 'Добавить замер', Database],
  ['/admin/history', 'История', ClipboardList], ['/admin/users', 'Пользователи', UsersRound],
];

export function AdminLayout() {
  return <>
    <PageHeading label="Фарватер Lab" title="Управление станцией"
      description="Устройства, показания и публикации лаборатории." />
    <div className="admin-layout">
      <nav className="admin-nav" aria-label="Административная панель">
        {links.map(([href, label, Icon]) => <NavLink key={href} to={href} end>
          <Icon size={17} />{label}
        </NavLink>)}
      </nav>
      <div className="admin-main"><Outlet /></div>
    </div>
  </>;
}
