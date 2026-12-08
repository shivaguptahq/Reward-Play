const WHEEL_SEGMENTS = [
  '#FF2A85',
  '#8B1CF0',
  '#FF8A00',
  '#F5141E',
  '#A711C9',
  '#0DC62A',
  '#FFCC00',
  '#00B4FF',
];

function createSlicePath(cx, cy, r, startDeg, endDeg) {
  const startRad = ((startDeg - 90) * Math.PI) / 180;
  const endRad = ((endDeg - 90) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(startRad);
  const y1 = cy + r * Math.sin(startRad);
  const x2 = cx + r * Math.cos(endRad);
  const y2 = cy + r * Math.sin(endRad);
  return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2} Z`;
}

export default function SpinWheelLogo({ size = 60 }) {
  const cx = 100;
  const cy = 104;
  const ringOuterR = 90;
  const pieR = 72;
  const lightsR = 81;
  const lightCount = 16;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 200 200"
      role="img"
      aria-label="Spin the Wheel"
      style={{
        display: 'block',
        width: size,
        height: size,
        maxWidth: '100%',
        maxHeight: '100%',
        objectFit: 'contain',
        flexShrink: 0,
      }}
    >
      {/* Outer navy ring */}
      <circle cx={cx} cy={cy} r={ringOuterR} fill="#1E3A8A" />

      {/* 16 cream-white lights around the ring */}
      {Array.from({ length: lightCount }).map((_, idx) => {
        const angleRad = (((idx * 360) / lightCount - 90) * Math.PI) / 180;
        const lx = cx + lightsR * Math.cos(angleRad);
        const ly = cy + lightsR * Math.sin(angleRad);
        return <circle key={idx} cx={lx} cy={ly} r="3.2" fill="#FFF4C2" />;
      })}

      {/* 8 equal pie segments with no gaps */}
      {WHEEL_SEGMENTS.map((color, idx) => (
        <path
          key={idx}
          d={createSlicePath(cx, cy, pieR, idx * 45, (idx + 1) * 45)}
          fill={color}
        />
      ))}

      {/* Slightly darker inner edge of the outer ring */}
      <circle cx={cx} cy={cy} r={pieR + 1.5} fill="none" stroke="#162B6B" strokeWidth="3" />

      {/* Center dark navy circle with bold white SPIN */}
      <circle cx={cx} cy={cy} r="21" fill="#0F1F66" />
      <text
        x={cx}
        y={cy + 0.5}
        fill="#FFFFFF"
        fontSize="12.5"
        fontWeight="900"
        fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
        textAnchor="middle"
        dominantBaseline="central"
        letterSpacing="0.5"
      >
        SPIN
      </text>

      {/* Top downward-pointing orange-yellow triangle */}
      <path
        d="M 88 4 H 112 L 100 27 Z"
        fill="#FFB52E"
        stroke="#E6931A"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}
