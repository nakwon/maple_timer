// 제네시스 해방 계산: 주차별로 잡을 보스와 파티 인원을 적으면, 주간 흔적 합·누적·남은 양과 해방 주차를 계산
// 표의 숫자는 그 보스를 잡은 파티 인원 (1 = 솔로). 흔적은 파티 인원으로 나눠 받음
import { useSyncExternalStore } from 'react';

export type Diff = 'normal' | 'hard';
export interface Boss { id: string; name: string; normal?: number; hard: number }
export interface Quest { name: string; need: number }

export const BOSSES: Boss[] = [
  { id: 'swoo', name: '스우', normal: 10, hard: 50 },
  { id: 'demian', name: '데미안', normal: 10, hard: 50 },
  { id: 'lucid', name: '루시드', normal: 20, hard: 65 },
  { id: 'will', name: '윌', normal: 25, hard: 75 },
  { id: 'dusk', name: '더스크', normal: 20, hard: 65 },
  { id: 'dunkel', name: '듄켈', normal: 25, hard: 75 },
  { id: 'jinhilla', name: '진힐라', normal: 45, hard: 90 },
  { id: 'bm', name: '검마', hard: 600 },
];

export const QUESTS: Quest[] = [
  { name: '반레온', need: 500 }, { name: '아카이럼', need: 500 }, { name: '매그너스', need: 500 },
  { name: '스우', need: 1000 }, { name: '데미안', need: 1000 }, { name: '윌', need: 1000 },
  { name: '루시드', need: 1000 }, { name: '진힐라', need: 1000 },
];
export const TOTAL_NEED = QUESTS.reduce((s, q) => s + q.need, 0);

export const PASS_MULT = 3; // 제네시스 패스: 흔적 3배
export const MAX_PARTY = 6;

export const cellKey = (bossId: string, d: Diff) => `${bossId}.${d}`;
// 주차 하나: 칸 키 → 파티 인원 (없으면 안 잡음)
export interface Week { clears: Record<string, number> }
export interface LibState { start: string; pass: boolean; weeks: Week[] }

export const traces = (base: number, party: number, pass: boolean) => party > 0 ? Math.floor(base * (pass ? PASS_MULT : 1) / party) : 0;

export function weekSum(w: Week, pass: boolean) {
  let sum = 0;
  for (const b of BOSSES) for (const d of ['normal', 'hard'] as Diff[]) {
    const base = b[d];
    if (base) sum += traces(base, w.clears[cellKey(b.id, d)] || 0, pass);
  }
  return sum;
}

export interface WeekRow { date: Date; sum: number; total: number; left: number; free: boolean; stage: string }
export interface LibResult { rows: WeekRow[]; freeAt: number } // freeAt: 해방되는 주차 index (-1이면 아직)

// 누적 흔적으로 지금 진행 중인 퀘스트 단계
const stageAt = (progress: number) => {
  let acc = 0;
  for (const q of QUESTS) { acc += q.need; if (progress < acc) return q.name; }
  return '해방';
};

export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const parseDate = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };

export function computeLib({ start, pass, weeks }: LibState): LibResult {
  const s0 = thisThursday(parseDate(start)); // 메이플 주간은 목요일 시작: 아무 날짜나 골라도 그 주 목요일로
  let total = 0, freeAt = -1;
  const rows = weeks.map((w, i) => {
    const sum = weekSum(w, pass);
    total += sum;
    const left = TOTAL_NEED - total;
    if (left <= 0 && freeAt < 0) freeAt = i;
    return { date: addDays(s0, i * 7), sum, total, left, free: left <= 0, stage: stageAt(total) };
  });
  return { rows, freeAt };
}

// 매주 목요일 초기화 — 오늘이 속한 주의 목요일
export const thisThursday = (now = new Date()) => addDays(now, -((now.getDay() + 3) % 7));
export const isoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const KEY = 'maple-liberation';
const DEFAULTS = (): LibState => ({
  start: '2026-12-17', pass: true,
  weeks: Array.from({ length: 4 }, () => ({ clears: {} })), // 처음엔 빈 4주
});

function load(): LibState {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && Array.isArray(s.weeks)) { delete s.done; delete s.held; return { ...DEFAULTS(), ...s }; }
  } catch { /* 저장된 값이 깨졌으면 기본값 */ }
  return DEFAULTS();
}

let current = load();
const listeners = new Set<() => void>();

export const libStore = {
  get: () => current,
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; },
  update(mutate: (s: LibState) => void) {
    const next = structuredClone(current);
    mutate(next);
    current = next;
    try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* 저장 못 해도 계산은 됨 */ }
    listeners.forEach(l => l());
  },
  reset() { libStore.update(s => Object.assign(s, DEFAULTS())); },
};

// 인원 넣기 (0 = 안 잡음). 같은 주에 노말·하드 중 하나만 잡으므로, 한쪽에 넣으면 다른 쪽은 0으로
export const setParty = (week: number, bossId: string, d: Diff, next: (cur: number) => number) => libStore.update(s => {
  const { clears } = s.weeks[week], k = cellKey(bossId, d);
  const x = Math.min(MAX_PARTY, Math.max(0, next(clears[k] || 0)));
  if (x > 0) {
    clears[k] = x;
    delete clears[cellKey(bossId, d === 'normal' ? 'hard' : 'normal')];
  } else delete clears[k];
});

export const useLib = () => useSyncExternalStore(libStore.subscribe, libStore.get);
