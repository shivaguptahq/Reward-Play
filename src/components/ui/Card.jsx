import './ui.css';

export function Card({ variant = 'default', className = '', children, ...rest }) {
  const variantClass = variant === 'default' ? '' : `rp-card--${variant}`;
  return (
    <div className={`rp-card ${variantClass} ${className}`.trim()} {...rest}>
      {children}
    </div>
  );
}
