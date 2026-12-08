import { useRewards } from '../context/RewardContext.jsx';
import { Check } from 'lucide-react';

const LEGACY_TASKS = [
  { id: 'open', title: 'Open the app', desc: 'Daily login', reward: 5, cat: 'Daily' },
  { id: 'mine', title: 'Start mining', desc: 'Begin a mining session', reward: 10, cat: 'Daily' },
  { id: 'play', title: 'Play a game', desc: 'Play one mini-game', reward: 8, cat: 'Daily' },
  { id: 'ad', title: 'Watch an ad', desc: 'Watch a rewarded ad', reward: 5, cat: 'Daily' },
  { id: 'join', title: 'Join community', desc: 'Join our Telegram', reward: 15, cat: 'Social' },
  { id: 'follow', title: 'Follow account', desc: 'Follow on X', reward: 10, cat: 'Social' },
];

export default function LegacyTasks() {
  const { addReward, state, setState } = useRewards();
  const done = state.tasks || {};
  const claim = (t) => {
    if (done[t.id]) return;
    const r = addReward(t.reward, 'task', t.title);
    if (r.success) setState(s => ({ ...s, tasks: { ...s.tasks, [t.id]: true } }));
  };
  return (
    <div>
      <div className="h1 mb">Tasks</div>
      {['Daily', 'Social'].map(cat => (
        <div key={cat} className="mb">
          <div className="h2 mb">{cat} Tasks</div>
          {LEGACY_TASKS.filter(t => t.cat === cat).map(t => (
            <div key={t.id} className="card mb" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600 }}>{t.title}</div>
                <div className="muted">{t.desc}</div>
                <div style={{ color: '#22c55e', fontWeight: 700, marginTop: 4 }}>+{t.reward} coins</div>
              </div>
              <button className="btn btn-primary" disabled={!!done[t.id]} onClick={() => claim(t)}>
                {done[t.id] ? <Check size={16} /> : 'Claim'}
              </button>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
