import { GAME_IMAGE_ASSETS, brainBattleImg } from '../../config/assets.js';
import { normalizeGameId } from '../../config/masterGames.js';

export function MasterGameArtwork({
  gameId,
  size = 76,
  rounded = 16,
  fill = false,
  className = '',
  style,
}) {
  const norm = normalizeGameId(gameId);
  const src = GAME_IMAGE_ASSETS[norm] || brainBattleImg;

  return (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      decoding="async"
      className={className}
      style={{
        width: fill ? '100%' : size,
        height: fill ? '100%' : size,
        aspectRatio: '1 / 1',
        objectFit: 'cover',
        borderRadius: fill ? 0 : rounded,
        display: 'block',
        flexShrink: 0,
        ...style,
      }}
    />
  );
}
