import { useId } from 'react';

export function DiamondArt({ size = 28, className = '', style }) {
  const uid = useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${uid}-top`} x1="12" y1="8" x2="52" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7AD8FF" />
          <stop offset="48%" stopColor="#1E9BF0" />
          <stop offset="100%" stopColor="#0D64BA" />
        </linearGradient>
        <linearGradient id={`${uid}-hi`} x1="14" y1="10" x2="36" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d="M18 11H46L58 25L32 55L6 25L18 11Z" fill={`url(#${uid}-top)`} />
      <path d="M18 11H46L41 25H23L18 11Z" fill="#A6E6FF" fillOpacity="0.58" />
      <path d="M6 25H23L32 55L6 25Z" fill="#1384D9" fillOpacity="0.72" />
      <path d="M41 25H58L32 55L41 25Z" fill="#0B5CAD" fillOpacity="0.78" />
      <path d="M23 25H41L32 55L23 25Z" fill="#44B8FA" fillOpacity="0.88" />
      <path d="M19.5 13.5L11 23.5L21 23.5L25 13.5H19.5Z" fill={`url(#${uid}-hi)`} />
      <circle cx="48" cy="14" r="2.2" fill="#FFFDF5" fillOpacity="0.9" />
    </svg>
  );
}

export function ControllerArt({ size = 84, className = '', style }) {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 96 96" fill="none" className={className} style={style} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-body`} x1="16" y1="22" x2="80" y2="78" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFDF5" />
          <stop offset="55%" stopColor="#EBF2DA" />
          <stop offset="100%" stopColor="#C9D8A7" />
        </linearGradient>
        <linearGradient id={`${uid}-pad`} x1="20" y1="26" x2="76" y2="66" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2A9555" />
          <stop offset="100%" stopColor="#0F4D2E" />
        </linearGradient>
      </defs>
      <ellipse cx="48" cy="80" rx="30" ry="7" fill="#09321D" fillOpacity="0.35" />
      <path
        d="M27 32C17.5 32 10 42 8.5 58C7.5 68 15 74 23 68.5L32 60H64L73 68.5C81 74 88.5 68 87.5 58C86 42 78.5 32 69 32H27Z"
        fill={`url(#${uid}-body)`}
      />
      <path d="M28 34.5C20.5 34.5 14 42 12.5 53" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" strokeOpacity="0.85" />
      {/* D-pad */}
      <rect x="23" y="42" width="16" height="6" rx="2.5" fill={`url(#${uid}-pad)`} />
      <rect x="28" y="37" width="6" height="16" rx="2.5" fill={`url(#${uid}-pad)`} />
      {/* Action buttons */}
      <circle cx="66" cy="39.5" r="3.6" fill="#F5B82E" />
      <circle cx="72.5" cy="45.5" r="3.6" fill="#1E9BF0" />
      <circle cx="66" cy="51.5" r="3.6" fill="#1F7A45" />
      <circle cx="59.5" cy="45.5" r="3.6" fill="#B8E661" />
      {/* Center sticks */}
      <circle cx="40" cy="53" r="4.8" fill="#13251B" />
      <circle cx="56" cy="53" r="4.8" fill="#13251B" />
      <circle cx="38.8" cy="51.6" r="1.4" fill="#6B766E" />
      <circle cx="54.8" cy="51.6" r="1.4" fill="#6B766E" />
    </svg>
  );
}

export function FlameArt({ size = 34, className = '' }) {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-outer`} x1="18" y1="8" x2="48" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE17D" />
          <stop offset="50%" stopColor="#F5B82E" />
          <stop offset="100%" stopColor="#D96B27" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="28" fill="#FFF2CC" />
      <path
        d="M34 11C35.5 19.5 29 24.5 27.5 30C24 27.5 24 22.5 24 22.5C18.5 27 16 33.5 16 39C16 48 23.2 54 32 54C40.8 54 48 47.6 48 38.5C48 28.5 41 19 34 11Z"
        fill={`url(#${uid}-outer)`}
      />
      <path
        d="M32.5 31C30 35 26 38.5 26 43C26 47.2 28.8 50.5 32.5 50.5C36.5 50.5 39 47.2 39 43C39 38.5 36.2 35 32.5 31Z"
        fill="#FFF5C2"
      />
    </svg>
  );
}

export function GiftBoxArt({ size = 56, className = '' }) {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-box`} x1="14" y1="26" x2="64" y2="70" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2A9555" />
          <stop offset="100%" stopColor="#0F4D2E" />
        </linearGradient>
        <linearGradient id={`${uid}-rib`} x1="20" y1="12" x2="60" y2="70" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE17D" />
          <stop offset="100%" stopColor="#E49B12" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="70" rx="24" ry="5" fill="#0F4D2E" fillOpacity="0.14" />
      <rect x="16" y="34" width="48" height="34" rx="8" fill={`url(#${uid}-box)`} />
      <rect x="12" y="25" width="56" height="12" rx="6" fill="#2A9555" />
      <rect x="35" y="25" width="10" height="43" rx="2" fill={`url(#${uid}-rib)`} />
      <path d="M40 25C32 13 21 15 24 23C26 26 35 25 40 25Z" fill={`url(#${uid}-rib)`} />
      <path d="M40 25C48 13 59 15 56 23C54 26 45 25 40 25Z" fill={`url(#${uid}-rib)`} />
      <path d="M17 28.5H31" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function TrophyArt({ size = 40, className = '' }) {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-g`} x1="16" y1="10" x2="48" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE58F" />
          <stop offset="55%" stopColor="#F5B82E" />
          <stop offset="100%" stopColor="#C97E0A" />
        </linearGradient>
      </defs>
      <path d="M16 17H10C8.5 17 7.5 18.5 8 20.5C9.5 27 13.5 31 19 31" stroke="#E5A21B" strokeWidth="4" strokeLinecap="round" />
      <path d="M48 17H54C55.5 17 56.5 18.5 56 20.5C54.5 27 50.5 31 45 31" stroke="#E5A21B" strokeWidth="4" strokeLinecap="round" />
      <path d="M17 12H47V26C47 34.5 40.3 41 32 41C23.7 41 17 34.5 17 26V12Z" fill={`url(#${uid}-g)`} />
      <rect x="28" y="40" width="8" height="10" rx="2" fill="#E09A12" />
      <rect x="20" y="49" width="24" height="6" rx="3" fill="#B57509" />
      <path d="M22 16V26" stroke="#FFFDF5" strokeOpacity="0.6" strokeWidth="2.8" strokeLinecap="round" />
    </svg>
  );
}

export function CrownArt({ size = 34, className = '' }) {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-cr`} x1="12" y1="14" x2="52" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE89C" />
          <stop offset="55%" stopColor="#F5B82E" />
          <stop offset="100%" stopColor="#CC820B" />
        </linearGradient>
      </defs>
      <path
        d="M10 44L14 21L26 32L32 16L38 32L50 21L54 44C54 46.5 52 48 49.5 48H14.5C12 48 10 46.5 10 44Z"
        fill={`url(#${uid}-cr)`}
      />
      <circle cx="14" cy="18" r="3" fill="#FFE89C" />
      <circle cx="32" cy="13" r="3.5" fill="#FFE89C" />
      <circle cx="50" cy="18" r="3" fill="#FFE89C" />
      <circle cx="32" cy="37" r="3.5" fill="#1E9BF0" />
    </svg>
  );
}

export function ChestArt({ width = 148, height = 110, className = '' }) {
  const uid = useId();
  return (
    <svg width={width} height={height} viewBox="0 0 180 130" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-wood`} x1="36" y1="36" x2="144" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#C87D3A" />
          <stop offset="100%" stopColor="#7C4419" />
        </linearGradient>
        <linearGradient id={`${uid}-trim`} x1="40" y1="24" x2="140" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE17D" />
          <stop offset="100%" stopColor="#D88E10" />
        </linearGradient>
      </defs>
      <ellipse cx="90" cy="113" rx="58" ry="10" fill="#0F4D2E" fillOpacity="0.16" />
      {/* Open lid behind diamonds */}
      <path d="M40 52C40 31 54 20 90 20C126 20 140 31 140 52H40Z" fill="#8C4E1F" />
      <path d="M44 52C44 35 56 26 90 26C124 26 136 35 136 52H44Z" fill="#3D1F0B" />
      {/* Pile of glowing blue diamonds */}
      <polygon points="62,48 74,34 86,48 74,60" fill="#47C2FF" />
      <polygon points="84,42 98,26 112,42 98,58" fill="#1E9BF0" />
      <polygon points="102,50 116,35 130,50 116,62" fill="#7AD8FF" />
      <polygon points="73,54 90,38 107,54 90,66" fill="#2AA8F8" />
      {/* Front base */}
      <rect x="38" y="54" width="104" height="54" rx="14" fill={`url(#${uid}-wood)`} />
      <rect x="36" y="50" width="108" height="12" rx="6" fill={`url(#${uid}-trim)`} />
      <rect x="53" y="52" width="10" height="56" rx="2" fill={`url(#${uid}-trim)`} />
      <rect x="117" y="52" width="10" height="56" rx="2" fill={`url(#${uid}-trim)`} />
      <rect x="82" y="56" width="16" height="20" rx="5" fill={`url(#${uid}-trim)`} stroke="#8C510C" strokeWidth="2" />
      <circle cx="90" cy="65" r="2.6" fill="#5D3507" />
      {/* Floating sparkles */}
      <circle cx="30" cy="40" r="4" fill="#B8E661" />
      <circle cx="150" cy="36" r="3.5" fill="#F5B82E" />
      <circle cx="144" cy="70" r="2.5" fill="#1E9BF0" />
    </svg>
  );
}

export function BlockPuzzleArt({ className = '' }) {
  const uid = useId();
  return (
    <svg viewBox="0 0 180 140" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-bg`} x1="0" y1="0" x2="180" y2="140" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1B693D" />
          <stop offset="100%" stopColor="#0C3B23" />
        </linearGradient>
      </defs>
      <rect width="180" height="140" rx="18" fill={`url(#${uid}-bg)`} />
      <circle cx="34" cy="24" r="38" fill="#B8E661" fillOpacity="0.1" />
      {/* Grid 4x3 glossy blocks */}
      <rect x="44" y="26" width="21" height="21" rx="6" fill="#F5B82E" />
      <rect x="68" y="26" width="21" height="21" rx="6" fill="#F5B82E" />
      <rect x="92" y="26" width="21" height="21" rx="6" fill="#1E9BF0" />
      <rect x="116" y="26" width="21" height="21" rx="6" fill="#1E9BF0" />
      <rect x="44" y="50" width="21" height="21" rx="6" fill="#B8E661" />
      <rect x="68" y="50" width="21" height="21" rx="6" fill="#B8E661" />
      <rect x="92" y="50" width="21" height="21" rx="6" fill="#FF785A" />
      <rect x="116" y="50" width="21" height="21" rx="6" fill="#1E9BF0" />
      <rect x="44" y="74" width="21" height="21" rx="6" fill="#B8E661" />
      <rect x="68" y="74" width="21" height="21" rx="6" fill="#FF785A" />
      <rect x="92" y="74" width="21" height="21" rx="6" fill="#FF785A" />
      <rect x="116" y="74" width="21" height="21" rx="6" fill="#F5B82E" />
      {/* Top-left highlights */}
      <path d="M48 31H60M72 31H84M96 31H108M120 31H132" stroke="#FFFDF5" strokeOpacity="0.65" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M48 55H60M72 55H84" stroke="#FFFDF5" strokeOpacity="0.6" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function FruitMergeArt({ className = '' }) {
  const uid = useId();
  return (
    <svg viewBox="0 0 180 140" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-bg`} x1="0" y1="0" x2="180" y2="140" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#93CE42" />
          <stop offset="100%" stopColor="#267E45" />
        </linearGradient>
      </defs>
      <rect width="180" height="140" rx="18" fill={`url(#${uid}-bg)`} />
      <circle cx="90" cy="70" r="46" fill="#FFFDF5" fillOpacity="0.16" />
      {/* Watermelon slice */}
      <path d="M40 76C48 106 72 118 96 112C120 106 134 86 136 60L40 76Z" fill="#0F4D2E" />
      <path d="M47 75C54 99 74 109 94 104C114 99 126 83 128 62L47 75Z" fill="#E9F2C9" />
      <path d="M52 74C59 95 76 104 93 99C110 95 120 81 122 63L52 74Z" fill="#EB4F55" />
      <ellipse cx="75" cy="82" rx="2.5" ry="4" transform="rotate(-12 75 82)" fill="#13251B" />
      <ellipse cx="90" cy="84" rx="2.5" ry="4" fill="#13251B" />
      <ellipse cx="105" cy="77" rx="2.5" ry="4" transform="rotate(14 105 77)" fill="#13251B" />
      {/* Glossy citrus accent top left */}
      <circle cx="58" cy="44" r="18" fill="#F5B82E" />
      <circle cx="58" cy="44" r="13.5" fill="#FFE07D" />
      <path d="M49 36C52 33 56 32 61 32" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" strokeOpacity="0.7" />
    </svg>
  );
}

export function SnakeGameArt({ className = '' }) {
  const uid = useId();
  return (
    <svg viewBox="0 0 180 140" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-bg`} x1="0" y1="0" x2="180" y2="140" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#17613B" />
          <stop offset="100%" stopColor="#0B331E" />
        </linearGradient>
        <linearGradient id={`${uid}-sn`} x1="34" y1="26" x2="146" y2="108" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#C8F070" />
          <stop offset="100%" stopColor="#58B647" />
        </linearGradient>
      </defs>
      <rect width="180" height="140" rx="18" fill={`url(#${uid}-bg)`} />
      {/* Subtle grid */}
      <path d="M30 40H150M30 70H150M30 100H150M60 20V120M90 20V120M120 20V120" stroke="#B8E661" strokeOpacity="0.1" strokeWidth="1.5" />
      {/* Coiled Snake */}
      <path
        d="M42 98C42 74 68 74 78 86C88 98 112 96 112 72C112 50 86 48 92 34C96 24 114 26 122 36"
        stroke={`url(#${uid}-sn)`}
        strokeWidth="18"
        strokeLinecap="round"
      />
      <circle cx="126" cy="40" r="14" fill="#B8E661" />
      <circle cx="130" cy="36" r="4" fill="#FFFDF5" />
      <circle cx="131" cy="36" r="2" fill="#13251B" />
      {/* Diamond target */}
      <polygon points="146,72 158,84 146,98 134,84" fill="#1E9BF0" />
      <polygon points="146,74 152,82 146,82" fill="#A6E6FF" />
    </svg>
  );
}

const AVATAR_THEMES = [
  { bg: '#E9F2C9', shirt: '#1F7A45', hair: '#13251B', skin: '#FAD2B4' },
  { bg: '#FFF0C2', shirt: '#D98216', hair: '#4A2B18', skin: '#F4C19D' },
  { bg: '#DCF1FF', shirt: '#1572B6', hair: '#233245', skin: '#FCE0C8' },
  { bg: '#F7E5FF', shirt: '#7A3FA8', hair: '#3B2216', skin: '#E6AE86' },
  { bg: '#FFE4E1', shirt: '#C94242', hair: '#1F2A22', skin: '#F6CCA8' },
  { bg: '#E1F7EC', shirt: '#0F4D2E', hair: '#5C3821', skin: '#FBE0C6' },
];

export function LeaderboardAvatar({ seed = 0, size = 44, className = '' }) {
  const index = Math.abs(Number(seed) || 0) % AVATAR_THEMES.length;
  const theme = AVATAR_THEMES[index];
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <circle cx="32" cy="32" r="32" fill={theme.bg} />
      <path d="M12 58C15 45 23 41 32 41C41 41 49 45 52 58" fill={theme.shirt} />
      <circle cx="32" cy="27" r="12" fill={theme.skin} />
      <path d="M20 26C20 17 25 13 32 13C39 13 44 17 44 26C41 21 36 20 32 20C28 20 23 21 20 26Z" fill={theme.hair} />
      <circle cx="27.5" cy="27.5" r="1.8" fill="#13251B" />
      <circle cx="36.5" cy="27.5" r="1.8" fill="#13251B" />
      <path d="M28.5 33C30.5 35 33.5 35 35.5 33" stroke="#9B5A42" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function SpinWheelArt({ size = 44, className = '' }) {
  const uid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-rim`} x1="10" y1="8" x2="54" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE17D" />
          <stop offset="100%" stopColor="#D89112" />
        </linearGradient>
      </defs>
      {/* Outer Rim */}
      <circle cx="32" cy="34" r="24" fill={`url(#${uid}-rim)`} />
      <circle cx="32" cy="34" r="20.5" fill="#0F4D2E" />
      {/* 6 Colored Segments */}
      <path d="M32 34L32 14A20 20 0 0 1 49.3 24Z" fill="#1E9BF0" />
      <path d="M32 34L49.3 24A20 20 0 0 1 49.3 44Z" fill="#B8E661" />
      <path d="M32 34L49.3 44A20 20 0 0 1 32 54Z" fill="#F5B82E" />
      <path d="M32 34L32 54A20 20 0 0 1 14.7 44Z" fill="#1F7A45" />
      <path d="M32 34L14.7 44A20 20 0 0 1 14.7 24Z" fill="#FF785A" />
      <path d="M32 34L14.7 24A20 20 0 0 1 32 14Z" fill="#2BB673" />
      {/* Glossy top-left arc */}
      <path d="M16 26C19 18 26 14 35 14" stroke="#FFFFFF" strokeOpacity="0.48" strokeWidth="2.5" strokeLinecap="round" />
      {/* Center Hub */}
      <circle cx="32" cy="34" r="7" fill="#FFFDF5" stroke="#0F4D2E" strokeWidth="2.5" />
      <circle cx="32" cy="34" r="2.6" fill="#1F7A45" />
      {/* Top Pointer */}
      <path d="M32 16L25.5 5.5H38.5L32 16Z" fill="#F5B82E" stroke="#FFFDF5" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}
