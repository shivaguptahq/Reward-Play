import { useState } from 'react';
import { motion } from 'motion/react';
import { RP_SPRINGS } from '../../styles/motion.js';
import './ui.css';

export function SpongySwitch({
  checked = false,
  onChange,
  disabled = false,
  labelledBy,
  ariaLabel,
  id,
}) {
  const [isPressed, setIsPressed] = useState(false);

  const toggle = () => {
    if (disabled || typeof onChange !== 'function') return;
    onChange(!checked);
  };

  const handleKeyDown = (e) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      toggle();
    }
  };

  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={Boolean(checked)}
      aria-labelledby={labelledBy}
      aria-label={ariaLabel}
      disabled={disabled}
      className={`rp-switch ${checked ? 'rp-switch--on' : 'rp-switch--off'}`.trim()}
      onClick={(e) => {
        e.stopPropagation();
        toggle();
      }}
      onKeyDown={handleKeyDown}
      onPointerDown={() => !disabled && setIsPressed(true)}
      onPointerUp={() => setIsPressed(false)}
      onPointerLeave={() => setIsPressed(false)}
      onPointerCancel={() => setIsPressed(false)}
    >
      <motion.span
        className="rp-switch-knob"
        aria-hidden="true"
        initial={false}
        animate={{
          x: checked ? 22 : 0,
          scaleX: isPressed ? 1.16 : 1,
          scaleY: isPressed ? 0.92 : 1,
        }}
        transition={RP_SPRINGS.switchKnob}
      />
    </button>
  );
}
