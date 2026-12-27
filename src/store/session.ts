import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { nanoid } from 'nanoid';
import type { PartyMode, Penalty, Player, RoundResult, Settings } from '../domain/types';
import { t } from '../i18n';

const COLORS = [
  'var(--p1)',
  'var(--p2)',
  'var(--p3)',
  'var(--p4)',
  'var(--p5)',
  'var(--p6)',
  'var(--p7)',
  'var(--p8)',
  'var(--p9)',
  'var(--p10)',
  'var(--p11)',
  'var(--p12)',
];

const EMOJIS = ['🐰', '🐻', '🦊', '🐼', '🐯', '🐸', '🐵', '🦄', '🐧', '🐨', '🦁', '🐹'];

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 12;

// 어느 언어로 만들어졌든 기본 이름은 알아보고 지금 언어로 바꾼다. 직접 지은 이름은 그대로 둔다.
const NUMBERED = /^(?:P(\d+)|(\d+)[번番号])$/;
const ME = /^(나|Me|私|我)$/;
const YOU = /^(너|You|あなた|你)$/;
function localName(name: string): string {
  const m = NUMBERED.exec(name);
  return m ? t('{0}번', m[1] ?? m[2]) : ME.test(name) ? t('나') : YOU.test(name) ? t('너') : name;
}

export function makePlayer(index: number, name?: string): Player {
  return {
    id: nanoid(8),
    name: name ?? t('{0}번', index + 1),
    color: COLORS[index % COLORS.length],
    emoji: EMOJIS[index % EMOJIS.length],
  };
}

function makePlayers(count: number): Player[] {
  return Array.from({ length: count }, (_, i) => makePlayer(i));
}

/** 커플 모드로 바꾸면 2명으로 맞춘다. 이름도 기본값이면 갈아끼운다. */
function coupleDefaults(players: Player[]): Player[] {
  const next = players.slice(0, 2);
  while (next.length < 2) next.push(makePlayer(next.length));
  const labels = [t('나'), t('너')];
  const emojis = ['💛', '💙'];
  return next.map((p, i) =>
    NUMBERED.test(p.name) ? { ...p, name: labels[i], emoji: emojis[i] } : p,
  );
}

const DEFAULT_SETTINGS: Settings = {
  penaltyLevel: 2,
  drinkFreeMode: false,
  partyMode: 'friends',
  targetMode: false,
  sound: true,
  haptics: true,
  keepScreenAwake: true,
};

interface SessionState {
  players: Player[];
  history: RoundResult[];
  settings: Settings;
  customPenalties: Penalty[];
  seenIntro: boolean;

  setPlayerCount: (count: number) => void;
  renamePlayer: (id: string, name: string) => void;
  cyclePlayerEmoji: (id: string) => void;

  updateSettings: (patch: Partial<Settings>) => void;
  setPartyMode: (mode: PartyMode) => void;

  addRound: (round: RoundResult) => void;
  replaceLastPenalty: (penalty: Penalty) => void;
  recentPenaltyIds: (n?: number) => string[];
  newParty: () => void;

  addCustomPenalty: (input: Omit<Penalty, 'id'>) => void;
  removeCustomPenalty: (id: string) => void;

  markIntroSeen: () => void;
}

export const useSession = create<SessionState>()(
  persist(
    (set, get) => ({
      players: makePlayers(4),
      history: [],
      settings: DEFAULT_SETTINGS,
      customPenalties: [],
      seenIntro: false,

      setPlayerCount: (count) =>
        set((s) => {
          const n = Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, count));
          if (n === s.players.length) return s;
          if (n < s.players.length) return { players: s.players.slice(0, n) };
          const added = Array.from({ length: n - s.players.length }, (_, i) =>
            makePlayer(s.players.length + i),
          );
          return { players: [...s.players, ...added] };
        }),

      renamePlayer: (id, name) =>
        set((s) => ({
          players: s.players.map((p) => (p.id === id ? { ...p, name: name.slice(0, 8) } : p)),
        })),

      cyclePlayerEmoji: (id) =>
        set((s) => ({
          players: s.players.map((p) => {
            if (p.id !== id) return p;
            const i = EMOJIS.indexOf(p.emoji);
            return { ...p, emoji: EMOJIS[(i + 1) % EMOJIS.length] };
          }),
        })),

      updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),

      setPartyMode: (mode) =>
        set((s) => ({
          settings: { ...s.settings, partyMode: mode },
          players: mode === 'couple' ? coupleDefaults(s.players) : s.players,
        })),

      addRound: (round) => set((s) => ({ history: [...s.history, round] })),

      replaceLastPenalty: (penalty) =>
        set((s) => {
          if (s.history.length === 0) return s;
          const history = s.history.slice();
          history[history.length - 1] = { ...history[history.length - 1], penalty };
          return { history };
        }),

      recentPenaltyIds: (n = 12) =>
        get()
          .history.slice(-n)
          .map((r) => r.penalty.id),

      newParty: () => set({ history: [] }),

      addCustomPenalty: (input) =>
        set((s) => ({
          customPenalties: [...s.customPenalties, { ...input, id: `custom-${nanoid(6)}` }],
        })),

      removeCustomPenalty: (id) =>
        set((s) => ({ customPenalties: s.customPenalties.filter((p) => p.id !== id) })),

      markIntroSeen: () => set({ seenIntro: true }),
    }),
    {
      // 저장소 이름이 hanjan-gak 으로 바뀌었지만 이 키는 일부러 그대로 둔다.
      // localStorage 는 경로가 아니라 오리진(gnuinu.github.io) 단위라, 키를 바꾸면
      // 이미 쓰던 사람들의 멤버·설정·커스텀 벌칙이 통째로 사라진다.
      // 이름을 맞추자고 남의 데이터를 버릴 이유가 없다.
      name: 'hanjankak/session',
      version: 1,
      merge: (saved, now) => {
        const next = { ...now, ...(saved as Partial<SessionState>) };
        return { ...next, players: next.players.map((p) => ({ ...p, name: localName(p.name) })) };
      },
      // history 는 이번 자리 한정. 저장하지 않는다.
      partialize: (s) => ({
        players: s.players,
        settings: s.settings,
        customPenalties: s.customPenalties,
        seenIntro: s.seenIntro,
      }),
    },
  ),
);
