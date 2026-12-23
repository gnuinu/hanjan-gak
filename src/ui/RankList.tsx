import type { CSSProperties, ReactNode } from 'react';
import type { Player } from '../domain/types';
import './ranklist.css';

export interface RankRow {
  player: Player;
  value: string;
  sub?: string;
  lost: boolean;
  /** 막대의 시작과 길이(%). 가운데에서 왼쪽으로 뻗으면 toLeft */
  from: number;
  width: number;
  toLeft?: boolean;
}

/** 한 줄씩 차례로 나타나는 순위. 걸린 사람은 맨 끝에 붉게 */
export function RankList({ rows, head, middle }: { rows: RankRow[]; head?: ReactNode; middle?: boolean }) {
  return (
    <div className={`rank ${middle ? 'has-middle' : ''}`}>
      {head}
      {rows.map((r, i) => (
        <div key={r.player.id} className={`rank__row ${r.lost ? 'is-loser' : ''}`} style={{ '--i': i, '--c': r.player.color } as CSSProperties}>
          <span className="rank__no">{i + 1}</span>
          <span className="rank__who">
            {r.player.emoji} {r.player.name}
          </span>
          <span className="rank__value mono">{r.value}</span>
          {r.sub !== undefined && <span className="rank__sub mono">{r.sub}</span>}
          <span className="rank__bar">
            <i style={{ left: `${r.from}%`, width: `${r.width}%`, transformOrigin: r.toLeft ? 'right' : 'left' }} />
          </span>
        </div>
      ))}
    </div>
  );
}
