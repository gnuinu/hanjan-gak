import type { GameModule } from '../../domain/game';
import { SpinWheel } from './SpinWheel';
import { t } from '../../i18n';

export const spinWheel: GameModule = {
  meta: {
    id: 'spin-wheel',
    title: t('룰렛'),
    tagline: t('그냥 아무나 정해줘'),
    emoji: '🎯',
    minPlayers: 2,
    maxPlayers: 12,
    durationSec: 8,
  },
  Component: SpinWheel,
};
