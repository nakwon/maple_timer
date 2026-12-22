// 보스 드롭 분배 계산: 경매장 수수료를 뺀 실수령액을, 전달 수수료까지 모두 같이 부담해서
// 판매자(본인)를 포함한 참여자 전원이 똑같은 최종 메소를 갖도록 나눔
import { useSyncExternalStore } from 'react';

// send: 그 파티원에게 보낼 때 떼는 전달 수수료 (0.03 | 0.05), otherServer: 다른 서버면 1% 추가
export interface Member { id: number; name: string; joined: boolean; send: number; otherServer: boolean }
export interface SplitState { price: number; auction: number; members: Member[] } // auction: 경매장 수수료 비율

export const AUCTION_RATES = [0.03, 0.05];
export const SEND_RATES = [0.03, 0.05];
export const OTHER_EXTRA = 0.01;
export const MAX_MEMBERS = 5; // 본인 빼고 파티원 최대 5명

// 다른 서버로 보낼 때는 전달 수수료를 뗀 뒤 남은 금액에서 추가 수수료를 한 번 더 뗌
export const sendRate = (m: Member) => m.otherServer ? 1 - (1 - m.send) * (1 - OTHER_EXTRA) : m.send;

export interface Payout { member: Member; rate: number; send: number; final: number; fee: number }
export interface SplitResult { auctionFee: number; net: number; share: number; sellerKeeps: number; totalSendFee: number; count: number; payouts: Payout[] }

// 부동소수 오차로 정확히 나누어떨어지는 값이 1메소 넘어가지 않게 소수 둘째 자리에서 먼저 반올림
const ceilMeso = (x: number) => Math.ceil(Math.round(x * 100) / 100);
const floorMeso = (x: number) => Math.floor(Math.round(x * 100) / 100);

export function computeSplit({ price, auction, members }: SplitState): SplitResult {
  const auctionFee = Math.round(price * auction), net = price - auctionFee;
  const receivers = members.filter(m => m.joined);
  // 받는 사람 i에게 x를 남기려면 x / (1 - 수수료율)을 보내야 하므로, net = x(본인) + Σ x / (1 - r_i)
  const share = Math.floor(net / (1 + receivers.reduce((s, m) => s + 1 / (1 - sendRate(m)), 0)));
  const payouts: Payout[] = receivers.map(m => {
    const rate = sendRate(m), send = ceilMeso(share / (1 - rate)), final = floorMeso(send * (1 - rate));
    return { member: m, rate, send, final, fee: send - final };
  });
  const sellerKeeps = net - payouts.reduce((s, p) => s + p.send, 0);
  return { auctionFee, net, share, sellerKeeps, totalSendFee: payouts.reduce((s, p) => s + p.fee, 0), count: receivers.length + 1, payouts };
}

const KEY = 'maple-split';
const member = (id: number): Member => ({ id, name: `파티원${id}`, joined: true, send: 0.05, otherServer: false });
const DEFAULTS = (): SplitState => ({ price: 0, auction: 0.05, members: [1, 2, 3, 4, 5].map(member) });
export const newMember = (members: Member[]) => member(Math.max(0, ...members.map(x => x.id)) + 1);

// 예전 저장값(판매자 라디오 + 공통 수수료)에서 넘어오면: 판매자였던 본인 줄은 빼고, 공통 전달 수수료를 각자에게 나눠 줌
function migrate(s: any): SplitState {
  const d = DEFAULTS();
  const pick = (v: unknown, opts: number[], def: number) => opts.find(o => Math.abs(o - Number(v)) < 1e-9) ?? def;
  const send = pick(s.fees?.send, SEND_RATES, 0.05);
  const members: Member[] = Array.isArray(s.members)
    ? s.members.filter((m: any) => s.sellerId === undefined || m.id !== s.sellerId).slice(0, MAX_MEMBERS)
      .map((m: any) => ({ id: m.id, name: String(m.name ?? ''), joined: m.joined !== false, otherServer: !!m.otherServer, send: pick(m.send, SEND_RATES, send) }))
    : d.members;
  return { price: Number(s.price) || 0, auction: pick(s.auction ?? s.fees?.auction, AUCTION_RATES, 0.05), members };
}

function load(): SplitState {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s) return migrate(s);
  } catch { /* 저장된 값이 깨졌으면 기본값 */ }
  return DEFAULTS();
}

let current = load();
const listeners = new Set<() => void>();

export const splitStore = {
  get: () => current,
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; },
  update(mutate: (s: SplitState) => void) {
    const next = structuredClone(current);
    mutate(next);
    current = next;
    try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* 저장 못 해도 계산은 됨 */ }
    listeners.forEach(l => l());
  },
};

export const useSplit = () => useSyncExternalStore(splitStore.subscribe, splitStore.get);
