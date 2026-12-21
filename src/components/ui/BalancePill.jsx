import { Plus } from 'lucide-react';
import { DiamondArt } from '../art/GameArt.jsx';
import { AnimatedNumber } from './AnimatedNumber.jsx';
import './ui.css';

export function BalancePill({ balance = 0, decimals = 0, onAction, actionLabel = 'Open Wallet' }) {
  return (
    <div className="rp-balance-pill" aria-label={`Balance ${Number(balance || 0).toFixed(decimals)} Diamonds`}>
      <DiamondArt size={20} />
      <AnimatedNumber value={balance} decimals={decimals} className="rp-balance-pill-val tabular" />
      {typeof onAction === 'function' && (
        <button
          type="button"
          className="rp-balance-pill-plus"
          onClick={onAction}
          aria-label={actionLabel}
        >
          <Plus size={16} strokeWidth={3} />
        </button>
      )}
    </div>
  );
}
