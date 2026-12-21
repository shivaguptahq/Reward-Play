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

  return (
    <button
      type={type}
      className={classes}
      disabled={Boolean(disabled || loading)}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? 'Please wait...' : children}
    </button>
  );
}
