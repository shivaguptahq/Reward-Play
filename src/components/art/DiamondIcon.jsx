import { diamondIconImg } from '../../config/assets.js';

export function DiamondIcon({ size = 24, className = '', style, alt = '' }) {
  return (
    <img
      src={diamondIconImg}
      alt={alt}
      width={size}
      height={size}
      className={className}
      aria-hidden={alt === ''}
      decoding="async"
      style={{
        width: size,
        height: size,
        objectFit: 'contain',
        display: 'inline-block',
        verticalAlign: 'middle',
        flexShrink: 0,
        pointerEvents: 'none',
        ...style,
      }}
    />
  );
}

export default DiamondIcon;
