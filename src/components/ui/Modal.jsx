import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import './ui.css';

export function Modal({ open, onClose, title, sheet = false, busy = false, children }) {
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape' && !busy && onClose) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, busy, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className={`rp-modal-backdrop ${sheet ? 'rp-modal-backdrop--sheet' : ''}`.trim()}
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Dialog'}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy && onClose) onClose();
      }}
    >
      <div className="rp-modal">
        {(title || onClose) && (
          <div className="rp-modal-header">
            <h2 className="rp-heading">{title}</h2>
            {onClose && (
              <button
                type="button"
                className="rp-btn rp-btn--icon"
                aria-label="Close modal"
                disabled={busy}
                onClick={onClose}
              >
                <X size={18} />
              </button>
            )}
          </div>
        )}
        {children}
      </div>
    </div>,
    document.body
  );
}
