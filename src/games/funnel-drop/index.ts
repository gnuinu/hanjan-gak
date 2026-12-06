import type { GameModule } from '../../domain/game';
import { FunnelDrop } from './Funnel';

export const funnelDrop: GameModule = {
  meta: {
    id: 'funnel-drop',
    title: '깔때기',
    tagline: '마지막으로 빠져나온 사람이 벌칙',
    emoji: '🫗',
    minPlayers: 2,
    maxPlayers: 12,
    durationSec: 15,
  },
  Component: FunnelDrop,
};
