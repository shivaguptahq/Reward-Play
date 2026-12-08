import { useRewards } from '../context/RewardContext.jsx';

export default function Settings() {
  const { state, setState } = useRewards();
  const s = state.settings;
  const toggle = (k) => setState(st => ({ ...st, settings: { ...st.settings, [k]: !st.settings[k] } }));
  return (
    <div>
      <div className="h1 mb">Settings</div>
      {[
        { key: 'sound', label: 'Sound effects' },
        { key: 'animations', label: 'Animations' },
        { key: 'notifications', label: 'Notifications' },
      ].map(item => (
        <div key={item.key} className="card mb row" style={{ justifyContent: 'space-between' }}>
          <span>{item.label}</span>
          <button className="btn btn-secondary" onClick={() => toggle(item.key)}>{s[item.key] ? 'On' : 'Off'}</button>
        </div>
      ))}
    </div>
  );
}
