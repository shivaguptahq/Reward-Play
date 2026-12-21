import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { RP_SPRINGS } from '../../styles/motion.js';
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

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="rp-modal-backdrop"
          className={`rp-modal-backdrop ${sheet ? 'rp-modal-backdrop--sheet' : ''}`.trim()}
          role="dialog"
          aria-modal="true"
          aria-label={title || 'Dialog'}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy && onClose) onClose();
          }}
        >
          <motion.div
            className="rp-modal"
            initial={sheet ? { opacity: 0, y: 28 } : { opacity: 0, scale: 0.94, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={sheet ? { opacity: 0, y: 24 } : { opacity: 0, scale: 0.96, y: 6 }}
            transition={RP_SPRINGS.sheet}
          >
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
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
