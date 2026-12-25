import { useState } from 'react';
import { BOSSES, cellKey, computeLib, isoDate, libStore, MAX_PARTY, parseDate, PASS_MULT, QUESTS, thisThursday, useLib, type Diff, type WeekRow } from '../liberation';

const md = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}`;
const n = (v: number) => v.toLocaleString();
const DIFFS: [Diff, string][] = [['normal', '노말'], ['hard', '하드']];
// 표의 칸: 보스·난이도 쌍 (검마는 하드만)
// alt: 보스마다 번갈아 옅은 바탕을 깔아 어느 보스 칸인지 구분
const COLS = BOSSES.flatMap((b, bi) => DIFFS.filter(([d]) => b[d]).map(([d, label]) => ({ boss: b, d, label, alt: bi % 2 === 1 })));
// pl: 같은 보스의 노말 칸 (오른쪽 하드 칸과의 사이 선만 옅게)
const cellCls = (c: (typeof COLS)[number], extra = '') => [extra, c.d === 'normal' && c.boss.normal ? 'pl' : '', c.alt ? 'alt' : ''].filter(Boolean).join(' ');

function PartyCell({ week, k }: { week: number; k: string }) {
  const st = useLib(), v = st.weeks[week].clears[k] || 0;
  return (
    <select className={v ? 'pc on' : 'pc'} value={v} aria-label="파티 인원"
      onChange={e => libStore.update(s => { const x = +e.target.value; if (x) s.weeks[week].clears[k] = x; else delete s.weeks[week].clears[k]; })}>
      <option value={0}>0</option>
      {Array.from({ length: MAX_PARTY }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
    </select>
  );
}

const isCurrent = (d: Date, today: Date) => today >= d && today < new Date(d.getTime() + 7 * 864e5);

// 휴대폰 카드용: − 숫자 + 로 파티 인원을 1씩 (0 = 안 잡음, 최대 MAX_PARTY명)
function PartyStepper({ week, k }: { week: number; k: string }) {
  const st = useLib(), v = st.weeks[week].clears[k] || 0;
  // 빠르게 연달아 눌러도 빠지지 않게 저장된 값 기준으로 더하고 뺌
  const step = (d: number) => libStore.update(s => {
    const x = Math.min(MAX_PARTY, Math.max(0, (s.weeks[week].clears[k] || 0) + d));
    if (x > 0) s.weeks[week].clears[k] = x; else delete s.weeks[week].clears[k];
  });
  return (
    <span className="pstep">
      <button aria-label="인원 줄이기" disabled={v <= 0} onClick={() => step(-1)}>−</button>
      <b className={v ? 'on' : ''}>{v}</b>
      <button aria-label="인원 늘리기" disabled={v >= MAX_PARTY} onClick={() => step(1)}>+</button>
    </span>
  );
}

// 휴대폰: 주차마다 카드로 세로로 쌓고, 누르면 그 주의 보스 입력이 펼쳐짐
function WeekCards({ rows, cur }: { rows: WeekRow[]; cur: number }) {
  const [open, setOpen] = useState(() => new Set([Math.max(0, cur)]));
  const toggle = (i: number) => setOpen(s => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  return (
    <div className="wcards">
      {rows.map((row, i) => (
        <div key={i} className={`wcard${i === cur ? ' cur' : ''}${row.free ? ' free' : ''}`}>
          <button className="whead" aria-expanded={open.has(i)} onClick={() => toggle(i)}>
            <span className="wk">{i + 1}주차 <small>{md(row.date)}</small></span>
            <span className="wnum"><small>합</small>{n(row.sum)}</span>
            <span className="wnum"><small>누적</small>{n(row.total)}</span>
            <span className={row.free ? 'wleft free' : 'wleft'}>{row.free ? '해방' : <><small>남음</small>{n(row.left)}</>}</span>
            <span className="chev">{open.has(i) ? '⌄' : '›'}</span>
          </button>
          {open.has(i) && (
            <div className="wbody">
              <div className="wboss whd"><span></span><span>노말</span><span>하드</span></div>
              {BOSSES.map(b => (
                <div key={b.id} className="wboss">
                  <span>{b.name}</span>
                  {b.normal ? <PartyStepper week={i} k={cellKey(b.id, 'normal')} /> : <span></span>}
                  <PartyStepper week={i} k={cellKey(b.id, 'hard')} />
                </div>
              ))}
              {!row.free && <p className="hint">진행 중: {row.stage}</p>}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export function LiberationPanel({ standalone = false }: { standalone?: boolean }) {
  const st = useLib(), r = computeLib(st);
  const mult = st.pass ? PASS_MULT : 1;
  const [today] = useState(() => new Date());
  const curWeek = r.rows.findIndex(row => isCurrent(row.date, today));

  return (
    <section className="card lib">
      <div className="card-head">
        <h2>제네시스 해방 계산기</h2>
        {!standalone && <a className="link" href={`${import.meta.env.BASE_URL}liberation/`} target="_blank" rel="noopener">따로 보기 ↗</a>}
        <span className="spacer"></span>
        <span className="lbl">표의 숫자는 그 보스를 잡은 파티 인원 (1 = 솔로) — 흔적은 인원수로 나눠 받습니다</span>
      </div>

      <div className="lib-top">
        <div className="lib-opts">
          <label className="field">시작 주 (목요일)<input type="date" value={st.start} onClick={e => e.currentTarget.showPicker?.()} onChange={e => e.target.value && libStore.update(s => { s.start = isoDate(thisThursday(parseDate(e.target.value))); })}
            onKeyDown={e => { if (e.key === 'Tab') return; e.preventDefault(); if (e.key === 'Enter' || e.key === ' ') e.currentTarget.showPicker?.(); }} /></label>
          <label className="field">제네시스 패스 (흔적 ×{PASS_MULT})
            <input type="checkbox" className="switch" checked={st.pass} onChange={e => libStore.update(s => { s.pass = e.target.checked; })} />
          </label>
        </div>
      </div>

      <h3>주차별 계획 <small>그 주에 잡은 파티 인원을 넣으세요 (1 = 솔로)</small></h3>
      <WeekCards rows={r.rows} cur={curWeek} />
      <div className="lib-scroll">
        <table className="ltable plan">
          {/* 칸 폭을 고정해 숫자가 바뀌어도 표가 흔들리지 않게 */}
          <colgroup>
            <col className="c-d" /><col className="c-w" />
            {COLS.map(c => <col key={cellKey(c.boss.id, c.d)} />)}
            <col className="c-n" /><col className="c-n" /><col className="c-n" /><col className="c-s" />
          </colgroup>
          <thead>
            <tr>
              <th rowSpan={2} className="stick d">{st.start.slice(0, 4)}</th><th rowSpan={2} className="stick w"></th>
              {BOSSES.map((b, bi) => <th key={b.id} colSpan={b.normal ? 2 : 1} className={bi % 2 ? 'grp alt' : 'grp'}>{b.name}</th>)}
              <th rowSpan={2} className="grp">합</th><th rowSpan={2}>누적</th><th rowSpan={2}>남은 양</th><th rowSpan={2}>진행</th>
            </tr>
            <tr>{COLS.map(c => <th key={cellKey(c.boss.id, c.d)} className={cellCls(c, 'sub')}>{c.boss.normal ? c.label : ''}</th>)}</tr>
          </thead>
          <tbody>
            {r.rows.map((row, i) => {
              const cur = i === curWeek;
              return (
                <tr key={i} className={cur ? 'cur' : ''}>
                  <td className="date stick d">{md(row.date)}</td><td className="wk stick w">{i + 1}주차</td>
                  {COLS.map(c => {
                    const k = cellKey(c.boss.id, c.d);
                    return <td key={k} className={cellCls(c)}><PartyCell week={i} k={k} /></td>;
                  })}
                  <td className="num grp">{n(row.sum)}</td>
                  <td className="num">{n(row.total)}</td>
                  <td className={row.free ? 'num free' : 'num'}>{row.free ? '해방' : n(row.left)}</td>
                  <td className="stage">{row.free ? '' : row.stage}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="split-foot">
        <button className="btn" onClick={() => libStore.update(s => {
          const last = s.weeks[s.weeks.length - 1];
          const clears = { ...last?.clears };
          delete clears[cellKey('bm', 'hard')]; // 검마는 월간이라 따라 넣지 않음
          s.weeks.push({ clears });
        })}>+ 주차 추가</button>
        <button className="btn" disabled={st.weeks.length <= 1} onClick={() => libStore.update(s => { s.weeks.pop(); })}>마지막 주차 빼기</button>
        <span className="spacer"></span>
        <span className="lbl">새 주차는 바로 위 주차 구성을 그대로 가져옵니다 (검마 제외)</span>
        <button className="link" onClick={() => { if (confirm('해방 계산을 처음 상태로 되돌릴까요?')) libStore.reset(); }}>초기화</button>
      </div>

      <div className="lib-refs">
        <div>
          <h3>보스별 흔적</h3>
          <table className="ltable ref">
            <thead><tr><th></th><th>노말</th><th>하드</th>{st.pass && <><th>노말 ×{mult}</th><th>하드 ×{mult}</th></>}</tr></thead>
            <tbody>
              {BOSSES.map(b => (
                <tr key={b.id}>
                  <th>{b.name}</th><td>{b.normal ?? ''}</td><td>{b.hard}</td>
                  {st.pass && <><td className="mul">{b.normal ? b.normal * mult : ''}</td><td className="mul">{b.hard * mult}</td></>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <h3>해방 퀘스트</h3>
          <table className="ltable ref quests">
            <thead><tr><th></th><th>필요</th><th>누적</th></tr></thead>
            <tbody>
              {QUESTS.map((q, i) => (
                <tr key={q.name}><th>{q.name}</th><td>{n(q.need)}</td><td>{n(QUESTS.slice(0, i + 1).reduce((s, x) => s + x.need, 0))}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
