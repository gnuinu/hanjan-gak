import type { GameModule } from '../../domain/game';
import { TouchRoulette } from './TouchRoulette';
import { t } from '../../i18n';

export const touchRoulette: GameModule = {
  meta: {
    id: 'touch-roulette',
    title: t('손가락 룰렛'),
    tagline: t('다같이 손 대고 3초'),
    emoji: '👆',
    minPlayers: 2,
    maxPlayers: 10,
    durationSec: 10,
    needsMultiTouch: true,
  },
  Component: TouchRoulette,
};
