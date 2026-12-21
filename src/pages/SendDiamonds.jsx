import { ArrowLeft, Ban } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button, EmptyState } from '../components/ui/index.js';

export default function SendDiamonds() {
  const nav = useNavigate();

  return (
    <div className="col page-enter" style={{ gap: 16 }}>
      <header className="row" style={{ justifyContent: 'space-between' }}>
        <button
          type="button"
          className="rp-btn rp-btn--icon"
          aria-label="Back to Wallet"
          onClick={() => nav('/wallet')}
        >
          <ArrowLeft size={20} color="var(--rp-green-deep)" />
        </button>
        <h1 className="rp-heading" style={{ fontSize: 20 }}>Wallet Transfers</h1>
        <div style={{ width: 44 }} aria-hidden="true" />
      </header>

      <EmptyState
        icon={<Ban size={42} color="var(--rp-text-muted)" />}
        title="Peer Transfers Disabled"
        message="Sending diamonds to other accounts has been retired. All previous transfer records remain safely preserved in your Transaction History."
        actionLabel="View Transaction History"
        onAction={() => nav('/history')}
      />

      <Button variant="soft" fullWidth onClick={() => nav('/wallet')}>
        Back to Wallet
      </Button>
    </div>
  );
}
