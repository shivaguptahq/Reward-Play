import { Home, Gamepad2, Trophy, Wallet } from 'lucide-react';
import { motion } from 'motion/react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FEATURE_FLAGS } from '../../config/featureFlags.js';
import { RP_SPRINGS } from '../../styles/motion.js';
import './BottomNav.css';

const NAV_ITEMS = [
  {
    path: '/',
    label: 'Home',
    icon: Home,
    match: (p) => p === '/' || p === '/tasks' || p === '/task',
  },
  { path: '/games', label: 'Games', icon: Gamepad2, match: (p) => p.startsWith('/games') },
  {
    path: '/leaderboard',
    label: 'Leaderboard',
    icon: Trophy,
    hidden: !FEATURE_FLAGS.showLeaderboard,
    match: (p) => p.startsWith('/leaderboard'),
  },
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

  if (
    loc.pathname.startsWith('/game/') ||
    loc.pathname.startsWith('/streak') ||
    loc.pathname.startsWith('/notifications')
  ) {
    return null;
  }

  const visibleItems = NAV_ITEMS.filter((item) => !item.hidden);

  return (
    <nav className="rp-bottom-nav" aria-label="Main navigation">
      <div
        className="rp-bottom-nav-inner"
        style={{ gridTemplateColumns: `repeat(${visibleItems.length}, 1fr)` }}
      >
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const active = item.match(loc.pathname);
          return (
            <button
              key={item.path}
              type="button"
              className={`rp-nav-tab ${active ? 'rp-nav-tab--active' : ''}`.trim()}
              onClick={() => nav(item.path)}
              aria-current={active ? 'page' : undefined}
              aria-label={item.label}
            >
              {active && (
                <motion.span
                  layoutId="rp-nav-indicator"
                  className="rp-nav-indicator"
                  transition={RP_SPRINGS.navPill}
                  aria-hidden="true"
                />
              )}
              <motion.span
                initial={false}
                animate={active ? { y: [0, -3, 0], scale: [1, 1.12, 1] } : { y: 0, scale: 1 }}
                transition={{ duration: 0.24 }}
                style={{ display: 'inline-flex' }}
              >
                <Icon size={21} strokeWidth={active ? 2.6 : 2} />
              </motion.span>
              <span className="rp-nav-label">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
