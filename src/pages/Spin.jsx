import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
export default function Spin() {
  const nav = useNavigate();
  return (
    <div style={{ padding: 16 }}>
      <div className="row mb"><button className="btn btn-ghost" onClick={() => nav(-1)}><ArrowLeft /></button><div style={{ fontWeight: 800, fontSize: 18 }}>Daily Spin</div></div>
      <div className="card"><div className="muted">Spin & Win Diamond Rewards (coming soon)</div></div>
    </div>
  );
}
