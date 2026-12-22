import { useEffect, useState } from 'react';
import { eokText, meso, parseEok } from '../format';
import { AUCTION_RATES, computeSplit, MAX_MEMBERS, newMember, OTHER_EXTRA, SEND_RATES, sendRate, splitStore, useSplit, type Member } from '../split';

const pct = (r: number) => `${(r * 100).toFixed(2).replace(/\.?0+$/, '')}%`;

function PriceInput() {
  const { price } = useSplit();
  const [text, setText] = useState(() => price ? String(+(price / 1e8).toFixed(4)) : '');
  return (
    <label className="price">
      <span className="lbl">경매장에 올린 금액 (억)</span>
      <span className="price-box">
        <input type="text" inputMode="decimal" placeholder="예: 12.5" value={text}
          onChange={e => { const t = eokText(e.target.value); setText(t); splitStore.update(s => { s.price = parseEok(t); }); }} />
        <span className="unit">억</span>
      </span>
      <span className="price-read">{meso(price)} 메소</span>
    </label>
  );
}

// 3% / 5% 같은 몇 개 중 하나 고르기
function Seg({ value, options, onChange, label }: { value: number; options: number[]; onChange(v: number): void; label: string }) {
  return (
    <span className="seg" role="radiogroup" aria-label={label}>
      {options.map(o => <button key={o} role="radio" aria-checked={o === value} className={o === value ? 'on' : ''} onClick={() => onChange(o)}>{pct(o)}</button>)}
    </span>
  );
}

function CopyButton({ value }: { value: number }) {
  const [done, setDone] = useState(false);
  useEffect(() => { if (!done) return; const t = setTimeout(() => setDone(false), 1200); return () => clearTimeout(t); }, [done]);
  return (
    <button className="copy" title="숫자만 복사" onClick={() => navigator.clipboard?.writeText(String(value)).then(() => setDone(true), () => {})}>
      {done ? '복사됨' : '복사'}
    </button>
  );
}

const editMember = (id: number, mutate: (m: Member) => void) =>
  splitStore.update(s => { const m = s.members.find(x => x.id === id); if (m) mutate(m); });

export function SplitPanel() {
  const st = useSplit(), r = computeSplit(st);
  const byId = new Map(r.payouts.map(p => [p.member.id, p]));

  return (
    <section className="card split">
      <div className="card-head">
        <h2>보스 드롭 분배 계산기</h2>
        <span className="spacer"></span>
        <span className="lbl">판매한 본인 포함, 수수료까지 모두 같이 부담해서 전원이 똑같이 받도록 나눕니다</span>
      </div>

      <div className="split-top">
        <div className="split-in">
          <PriceInput />
          <div className="fee-pick">
            <span className="lbl">경매장 수수료</span>
            <Seg label="경매장 수수료" value={st.auction} options={AUCTION_RATES} onChange={v => splitStore.update(s => { s.auction = v; })} />
          </div>
        </div>
        <div className="split-sum">
          <div className="stat"><span className="lbl">경매장 수수료 ({pct(st.auction)})</span><span className="val">{meso(r.auctionFee)}</span></div>
          <div className="stat"><span className="lbl">실수령액</span><span className="val">{meso(r.net)}</span></div>
          <div className="stat"><span className="lbl">참여 인원 (본인 포함)</span><span className="val">{r.count}명</span></div>
          <div className="stat hero"><span className="lbl">1인당 최종 메소</span><span className="val">{meso(r.share)}</span></div>
        </div>
      </div>

      <div className="mrow mhead">
        <span>파티원</span><span>참여</span><span>전달 수수료</span>
        <span className="num">보내야 할 금액</span><span className="num">떼이는 수수료</span><span></span>
      </div>
      {st.members.map(m => {
        const p = byId.get(m.id);
        return (
          <div key={m.id} className={`mrow${m.joined ? '' : ' out'}`}>
            <input type="text" className="mname" aria-label="이름" value={m.name} onChange={e => editMember(m.id, x => { x.name = e.target.value; })} />
            <input type="checkbox" className="switch mjoin" aria-label="참여" checked={m.joined} onChange={e => editMember(m.id, x => { x.joined = e.target.checked; })} />
            <span className="mfee">
              <Seg label="전달 수수료" value={m.send} options={SEND_RATES} onChange={v => editMember(m.id, x => { x.send = v; })} />
              <button className={m.otherServer ? 'chip on' : 'chip'} aria-pressed={m.otherServer} onClick={() => editMember(m.id, x => { x.otherServer = !x.otherServer; })}>
                다른 서버 +{pct(OTHER_EXTRA)}
              </button>
              {m.otherServer && <small>= {pct(sendRate(m))}</small>}
            </span>
            <span className="num send">
              {p ? <>{meso(p.send)}<CopyButton value={p.send} /></> : <i>불참</i>}
            </span>
            <span className="num fee">{p ? <><small>수수료 </small>{meso(p.fee)}</> : ''}</span>
            <button className="icon-btn mdel" aria-label="파티원 빼기" onClick={() => splitStore.update(s => { s.members = s.members.filter(x => x.id !== m.id); })}>×</button>
          </div>
        );
      })}

      <div className="split-foot">
        <button className="btn" disabled={st.members.length >= MAX_MEMBERS} onClick={() => splitStore.update(s => { s.members.push(newMember(s.members)); })}>+ 파티원 추가</button>
        <span className="spacer"></span>
        <span className="lbl">전달 수수료 합계 <b>{meso(r.totalSendFee)}</b></span>
        <span className="lbl">본인이 남기는 금액 <b>{meso(r.sellerKeeps)}</b></span>
      </div>
      <p className="hint">다른 서버는 전달 수수료를 뗀 뒤 남은 금액에서 1%를 한 번 더 뗍니다 (5% → 실제 5.95%, 3% → 3.97%). 보낼 금액은 받는 사람이 몫보다 적게 받지 않도록 1메소 단위로 올려서, 본인 몫은 몇 메소 차이 날 수 있습니다.</p>
    </section>
  );
}
