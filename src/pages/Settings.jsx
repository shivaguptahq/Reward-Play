import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useRewards } from '../context/RewardContext.jsx';
import { Button, Card } from '../components/ui/index.js';

export default function Settings() {
  const nav = useNavigate();
  const { state, setState } = useRewards();
  const s = state.settings;
  const toggle = (k) =>
    setState((st) => ({ ...st, settings: { ...st.settings, [k]: !st.settings[k] } }));

  return (
    <div className="col page-enter" style={{ gap: 14 }}>
      <header className="row" style={{ justifyContent: 'space-between' }}>
        <button
          type="button"
          className="rp-btn rp-btn--icon"
          aria-label="Go back"
          onClick={() => nav(-1)}
        >
          <ArrowLeft size={20} color="var(--rp-green-deep)" />
        </button>
        <h1 className="rp-heading" style={{ fontSize: 20 }}>Settings</h1>
        <div style={{ width: 44 }} aria-hidden="true" />
      </header>

      {[
        { key: 'sound', label: 'Sound Effects', desc: 'Game audio and button cues' },
        { key: 'animations', label: 'Visual Motion', desc: 'Smooth UI transitions and count-ups' },
        { key: 'notifications', label: 'Notifications', desc: 'Streak and reward updates' },
      ].map((item) => (
        <Card key={item.key} className="row" style={{ justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: 15 }}>{item.label}</div>
            <div className="rp-caption">{item.desc}</div>
          </div>
          <Button
            size="sm"
            variant={s[item.key] ? 'primary' : 'soft'}
            onClick={() => toggle(item.key)}
            aria-pressed={Boolean(s[item.key])}
          >
            {s[item.key] ? 'On' : 'Off'}
          </Button>
        </Card>
      ))}
    </div>
  );
}
