import type { GameModule } from '../../domain/game';
import { FunnelDrop } from './Funnel';
import { t } from '../../i18n';

export const funnelDrop: GameModule = {
  meta: {
    id: 'funnel-drop',
    title: t('깔때기'),
    tagline: t('마지막으로 빠져나온 사람이 벌칙'),
    emoji: '🫗',
    minPlayers: 2,
    maxPlayers: 12,
    durationSec: 15,
  },
  Component: FunnelDrop,
};
