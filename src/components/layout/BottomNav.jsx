import { Home, ClipboardCheck, Wallet } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';

const items = [
  { path: '/', label: 'Home', icon: Home },
  { path: '/tasks', label: 'Task', icon: ClipboardCheck },
  { path: '/wallet', label: 'Wallet', icon: Wallet },
];

export default function BottomNav() {
  const loc = useLocation();
  const nav = useNavigate();
  return (
    <nav className="bottom-nav">
      {items.map(it => {
        const Icon = it.icon;
        const active = loc.pathname === it.path;
        return (
          <button key={it.path} className={`nav-item ${active ? 'active' : ''}`} onClick={() => nav(it.path)}>
            <Icon />
            <span>{it.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
