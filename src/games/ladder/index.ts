import type { GameModule } from '../../domain/game';
import { Ladder } from './Ladder';
import { t } from '../../i18n';

export const ladder: GameModule = {
  meta: {
    id: 'ladder',
    title: t('사다리 타기'),
    tagline: t('줄 하나 더 그으면 달라질지도'),
    emoji: '🪜',
    minPlayers: 2,
    maxPlayers: 12,
    durationSec: 20,
  },
  Component: Ladder,
};
