import './ui.css';

export function Skeleton({ width = '100%', height = 16, radius = 12, style }) {
  return (
    <div
      className="rp-skeleton"
      aria-hidden="true"
      style={{ width, height, borderRadius: radius, ...style }}
    />
  );
}
