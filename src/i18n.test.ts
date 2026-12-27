import { describe, expect, it } from 'vitest';
import { WORDS } from './words';

const files = import.meta.glob(['./**/*.ts', './**/*.tsx', '!./**/*.test.*'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const used = new Set<string>();
for (const text of Object.values(files))
  for (const m of text.matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'/g)) used.add(m[1].replace(/\\n/g, '\n').replace(/\\(.)/g, '$1'));

describe('번역', () => {
  it('화면의 모든 말에 세 언어가 있다', () => {
    expect([...used].filter((k) => WORDS[k]?.length !== 3 || WORDS[k].some((v) => v === undefined))).toEqual([]);
  });
  it('값이 들어갈 자리가 원문과 같다', () => {
    const slots = (s: string) => [...new Set(s.match(/\{\d\}/g) ?? [])].sort().join();
    expect(Object.entries(WORDS).filter(([k, v]) => v.some((x) => slots(x) !== slots(k))).map(([k]) => k)).toEqual([]);
  });
  it('번역에 한글이 남지 않았고, 안 쓰는 말이 없다', () => {
    expect(Object.entries(WORDS).filter(([k, v]) => !used.has(k) || v.some((x) => /[가-힣]/.test(x))).map(([k]) => k)).toEqual([]);
  });
});
