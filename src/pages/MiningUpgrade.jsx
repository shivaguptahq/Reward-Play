import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
export default function MiningUpgrade() {
  const nav = useNavigate();
  return (
    <div style={{ padding: 16 }}>
      <div className="row mb"><button className="btn btn-ghost" onClick={() => nav(-1)}><ArrowLeft /></button><div style={{ fontWeight: 800, fontSize: 18 }}>Mining Upgrade Center</div></div>
      <div className="card"><div className="muted">Hardware upgrades (coming soon)</div></div>
    </div>
  );
}
