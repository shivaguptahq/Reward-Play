import { Home, Gamepad2, ClipboardCheck, Trophy, Wallet } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import './BottomNav.css';

const NAV_ITEMS = [
  { path: '/', label: 'Home', icon: Home, match: (p) => p === '/' },
  { path: '/games', label: 'Games', icon: Gamepad2, match: (p) => p.startsWith('/games') },
  { path: '/tasks', label: 'Tasks', icon: ClipboardCheck, match: (p) => p === '/tasks' || p === '/task' },
  { path: '/leaderboard', label: 'Ranks', icon: Trophy, match: (p) => p.startsWith('/leaderboard') },
  {
    path: '/wallet',
    label: 'Wallet',
    icon: Wallet,
    match: (p) => p.startsWith('/wallet') || p.startsWith('/withdraw') || p.startsWith('/history'),
  },
];

export default function BottomNav() {
  const loc = useLocation();
  const nav = useNavigate();

  if (loc.pathname.startsWith('/game/') || loc.pathname.startsWith('/streak')) {
    return null;
  }

  return (
    <nav className="rp-bottom-nav" aria-label="Main navigation">
      <div className="rp-bottom-nav-inner">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = item.match(loc.pathname);
          return (
            <button
              key={item.path}
              type="button"
              className={`rp-nav-tab ${active ? 'rp-nav-tab--active' : ''}`.trim()}
              onClick={() => nav(item.path)}
              aria-current={active ? 'page' : undefined}
              aria-label={item.path === '/leaderboard' ? 'Leaderboard' : item.label}
            >
              {active && <span className="rp-nav-indicator" aria-hidden="true" />}
              <Icon size={21} strokeWidth={active ? 2.6 : 2} />
              <span className="rp-nav-label">
                {item.path === '/leaderboard' ? 'Leaderboard' : item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
