import type { GameModule } from '../../domain/game';
import { Race } from './Race';
import { t } from '../../i18n';

export const horseRace: GameModule = {
  meta: {
    id: 'horse-race',
    title: t('경마'),
    tagline: t('꼴찌 말이 마신다'),
    emoji: '🏇',
    minPlayers: 2,
    maxPlayers: 12,
    durationSec: 15,
  },
  Component: Race,
};
