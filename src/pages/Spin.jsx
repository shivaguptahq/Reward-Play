import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import SpinWheelModal from '../components/SpinWheelModal.jsx';
import { Button, Card } from '../components/ui/index.js';

export default function Spin() {
  const nav = useNavigate();
  const [open, setOpen] = useState(true);

  return (
    <div className="col page-enter" style={{ gap: 14 }}>
      <header className="row" style={{ justifyContent: 'space-between' }}>
        <button
          type="button"
          className="rp-btn rp-btn--icon"
          aria-label="Go back"
          onClick={() => nav('/')}
        >
          <ArrowLeft size={20} color="var(--rp-green-deep)" />
        </button>
        <h1 className="rp-heading" style={{ fontSize: 20 }}>Daily Spin</h1>
        <div style={{ width: 44 }} aria-hidden="true" />
      </header>

      <Card style={{ textAlign: 'center', padding: 24 }}>
        <p className="rp-body" style={{ color: 'var(--rp-text-muted)', marginBottom: 14 }}>
          Spin the Reward Play wheel once per day for bonus diamonds.
        </p>
        <Button variant="primary" fullWidth onClick={() => setOpen(true)}>
          Open Spin Wheel
        </Button>
      </Card>

      <SpinWheelModal open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
