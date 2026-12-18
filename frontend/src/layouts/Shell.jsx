import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ChartNoAxesCombined, ChevronDown, House, Info, LogIn, Shield, UserRound } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { useSelectionIndicator } from '../components/ChoiceRail';
import { useAuth } from '../context/Auth';
import { query } from '../services/api';

export function Shell() {
  const { user } = useAuth();
  const { pathname, hash, search, state, key } = useLocation();
  const navigate = useNavigate();
  const navigation = useNavigationType();
  const main = useRef(null);
  const topbar = useRef(null);
  const overviewArrival = useRef(pathname === '/');
  const previous = useRef({ pathname, about: hash === '#o-proekte' || pathname === '/about' });
  const current = hash === '#o-proekte' ? '/about' : pathname;
  const nav = useSelectionIndicator(current);
  const sections = [['/', 'Обзор', House], ['/about', 'О проекте', Info],
    ['/history', 'История', ChartNoAxesCombined]];
  const device = ['/', '/about', '/history'].includes(pathname) ? new URLSearchParams(search).get('device') : null;
  const stationPath = path => query(path, { device });
  useLayoutEffect(() => {
    const header = topbar.current;
    const syncScroll = () => header.toggleAttribute('data-scrolled', window.scrollY > 8);
    syncScroll();
    window.addEventListener('scroll', syncScroll, { passive: true });
    return () => window.removeEventListener('scroll', syncScroll);
  }, []);
  useEffect(() => {
    const titles = { '/': 'Обзор станции', '/about': 'О проекте', '/history': 'История измерений',
      '/login': 'Вход', '/register': 'Регистрация', '/account': 'Личный кабинет' };
    const title = titles[current] || (pathname.startsWith('/admin') ? 'Управление станцией' : 'Мониторинг станции');
    document.title = `${title} · Фарватер`;
  }, [current, pathname]);
  useLayoutEffect(() => {
    const about = current === '/about';
    const old = previous.current;
    if (old.pathname === pathname && old.about === about) return;
    previous.current = { pathname, about };
    if (hash && hash !== '#o-proekte') return;
    if (navigation !== 'POP' || about !== old.about) window.scrollTo(0, 0);
    if (!state?.keepNavFocus) main.current?.focus({ preventScroll: true });
    const station = path => path === '/' || path === '/about';
    if ((station(old.pathname) && station(pathname)) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const animation = main.current.animate(
      [{ opacity: .88, translate: '0 4px' }, { opacity: 1, translate: 'none' }],
      { duration: 160, easing: 'cubic-bezier(.22, 1, .36, 1)' },
    );
    return () => animation.cancel();
  }, [current, hash, navigation, pathname, state]);

  function navigateSections(event, index) {
    const last = sections.length - 1;
    const next = { ArrowLeft: index ? index - 1 : last, ArrowRight: index < last ? index + 1 : 0,
      Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    nav.current.querySelectorAll('a')[next].focus();
    if (sections[next][0] !== current) navigate(stationPath(sections[next][0]), { state: { keepNavFocus: true } });
  }

  return <>
    <a className="skip-link" href="#main">К содержанию</a>
    <header className="topbar" ref={topbar} data-overview-arrival={overviewArrival.current || undefined}>
      <div className="topbar-inner">
        <Link className="brand" to={stationPath('/')} aria-label="Фарватер, обзор">Фарватер</Link>
        <nav ref={nav} className="nav choice-rail" aria-label="Разделы станции">
          {sections.map(([to, label, Icon], index) => <Link key={to} to={stationPath(to)}
            aria-label={to === '/history' ? 'История измерений' : undefined}
            aria-current={current === to ? 'page' : undefined} onKeyDown={event => navigateSections(event, index)}>
            <Icon size={14} aria-hidden="true" />{label}
          </Link>)}
        </nav>
        <div className="top-actions">
          {user ? <AccountMenu key={key} user={user} /> :
            <NavLink className="button top-signin" to="/login"><LogIn size={15} aria-hidden="true" />Войти</NavLink>}
        </div>
      </div>
    </header>
    <main className="shell main" id="main" ref={main} tabIndex={-1}><Outlet /></main>
    <footer className="footer">
      <div className="shell footer-inner"><span>Фарватер</span><span>Учебная лаборатория мониторинга</span></div>
    </footer>
  </>;
}

function AccountMenu({ user }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const box = useRef(null);
  const trigger = useRef(null);
  useEffect(() => {
    if (!open) return;
    function dismiss(event) {
      if (!box.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);
  return <div ref={box} className="account-menu" onBlur={event => {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }} onKeyDown={event => {
    if (open && event.key === 'Escape') {
      event.preventDefault();
      trigger.current.focus();
      setOpen(false);
    }
  }}>
    <button ref={trigger} className="button profile-link" type="button" aria-expanded={open}
      aria-controls={id} aria-label="Меню аккаунта" onClick={() => setOpen(!open)}>
      <UserRound size={16} aria-hidden="true" /><span>Кабинет</span><ChevronDown size={14} aria-hidden="true" />
    </button>
    <div id={id} inert={!open} className="account-popover" data-open={open}>
      <strong>{user.username}</strong>
      <NavLink to="/account" onClick={() => setOpen(false)}><UserRound size={16} />Личный кабинет</NavLink>
      {user.role === 'admin' && <NavLink to="/admin" onClick={() => setOpen(false)}><Shield size={16} />Управление</NavLink>}
    </div>
  </div>;
}
