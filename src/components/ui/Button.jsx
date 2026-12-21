import { motion } from 'motion/react';
import { RP_SPRINGS } from '../../styles/motion.js';
import './ui.css';

export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  loading = false,
  iconOnly = false,
  className = '',
  children,
  disabled,
  type = 'button',
  ...rest
}) {
  const classes = [
    'rp-btn',
    iconOnly ? 'rp-btn--icon' : `rp-btn--${variant}`,
    size !== 'md' ? `rp-btn--${size}` : '',
    fullWidth ? 'rp-btn--full' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const isDisabled = Boolean(disabled || loading);

  return (
    <motion.button
      type={type}
      className={classes}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      whileTap={isDisabled ? undefined : { scale: 0.97 }}
      transition={RP_SPRINGS.press}
      {...rest}
    >
      {loading ? 'Please wait...' : children}
    </motion.button>
  );
}
