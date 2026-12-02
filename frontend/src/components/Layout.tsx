import { NavLink, Outlet } from 'react-router-dom';

const NAV = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/inventory', label: 'Inventory', end: false },
  { to: '/orders', label: 'Orders', end: false },
  { to: '/notifications', label: 'Notifications', end: false },
];

export function Layout() {
  return (
    <div className="app">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <aside className="sidebar">
        <div className="brand">
          <span className="brand__mark" aria-hidden="true">D</span>
          <div>
            <p className="brand__name">Daenix Commerce</p>
            <p className="brand__sub">Admin</p>
          </div>
        </div>
        <nav aria-label="Sections">
          <ul className="nav">
            {NAV.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} end={item.end} className={({ isActive }) => (isActive ? 'nav__link is-active' : 'nav__link')}>
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <p className="sidebar__note">
          Local sandbox with demo inventory and simulated payments.
        </p>
      </aside>
      <div className="content">
        <div className="sandbox-banner" role="note">
          <strong>SANDBOX</strong> · local API gateway <code>/api/v1</code> · simulated payments only
        </div>
        <main id="main" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
