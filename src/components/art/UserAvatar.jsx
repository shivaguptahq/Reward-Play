import { useState } from 'react';

function resolveTelegramPhotoUrl(user) {
  if (typeof user?.photoUrl === 'string' && user.photoUrl.trim()) {
    return user.photoUrl.trim();
  }
  if (typeof window !== 'undefined') {
    const tgPhoto = window.Telegram?.WebApp?.initDataUnsafe?.user?.photo_url;
    if (typeof tgPhoto === 'string' && tgPhoto.trim()) {
      return tgPhoto.trim();
    }
  }
  return '';
}

function getInitial(user) {
  const candidate = user?.firstName || user?.username || 'Player';
  const trimmed = String(candidate).trim();
  return trimmed ? trimmed.charAt(0).toUpperCase() : 'P';
}

export function UserAvatar({ user, size = 38, className = '', noBorder = false }) {
  const photoUrl = resolveTelegramPhotoUrl(user);
  const [failedUrl, setFailedUrl] = useState('');
  const showPhoto = Boolean(photoUrl) && failedUrl !== photoUrl;
  const initial = getInitial(user);

  return (
    <span
      className={className}
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        backgroundColor: 'var(--rp-green-deep)',
        border: noBorder ? 'none' : '2px solid var(--rp-lime)',
        boxShadow: noBorder ? 'none' : '0 3px 10px rgba(15, 77, 46, 0.2)',
        outline: 'none',
        color: '#FFFFFF',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        fontWeight: 900,
        fontSize: Math.max(15, Math.round(size * 0.44)),
        lineHeight: 1,
        flexShrink: 0,
        userSelect: 'none',
      }}
      aria-hidden="true"
    >
      {showPhoto ? (
        <img
          key={photoUrl}
          src={photoUrl}
          alt=""
          onError={() => setFailedUrl(photoUrl)}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: 'block',
          }}
        />
      ) : (
        initial
      )}
    </span>
  );
}
