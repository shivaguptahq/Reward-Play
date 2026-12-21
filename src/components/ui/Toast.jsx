import { AnimatePresence, motion } from 'motion/react';
import { RP_SPRINGS } from '../../styles/motion.js';
import './ui.css';

export function Toast({ message, tone = 'default' }) {
  return (
    <AnimatePresence>
      {message && (
        <motion.div
          key="rp-toast"
          className={`rp-toast ${tone === 'danger' ? 'rp-toast--danger' : ''}`.trim()}
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: -14, x: '-50%', scale: 0.96 }}
          animate={{ opacity: 1, y: 0, x: '-50%', scale: 1 }}
          exit={{ opacity: 0, y: -10, x: '-50%', scale: 0.96 }}
          transition={RP_SPRINGS.sheet}
        >
          {message}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
