import { useState } from 'react';
import { BOSSES, cellKey, computeLib, libStore, MAX_PARTY, PASS_MULT, QUESTS, TOTAL_NEED, useLib, type Diff, type WeekRow } from '../liberation';
import { NumInput } from './controls';

const md = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}`;
const n = (v: number) => v.toLocaleString();
const DIFFS: [Diff, string][] = [['normal', '노말'], ['hard', '하드']];
// 표의 칸: 보스·난이도 쌍 (검마는 하드만)
const COLS = BOSSES.flatMap(b => DIFFS.filter(([d]) => b[d]).map(([d, label]) => ({ boss: b, d, label })));

function PartyCell({ week, k }: { week: number; k: string }) {
  const st = useLib(), v = st.weeks[week].clears[k] || 0;
  return (
    <select className={v ? 'pc on' : 'pc'} value={v} aria-label="파티 인원"
      onChange={e => libStore.update(s => { const x = +e.target.value; if (x) s.weeks[week].clears[k] = x; else delete s.weeks[week].clears[k]; })}>
      <option value={0}></option>
      {Array.from({ length: MAX_PARTY }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
    </select>
  );
}

const isCurrent = (d: Date, today: Date) => today >= d && today < new Date(d.getTime() + 7 * 864e5);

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
                  {b.normal ? <PartyCell week={i} k={cellKey(b.id, 'normal')} /> : <span></span>}
                  <PartyCell week={i} k={cellKey(b.id, 'hard')} />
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

export function LiberationPanel() {
  const st = useLib(), r = computeLib(st);
  const mult = st.pass ? PASS_MULT : 1;
  const free = r.freeAt >= 0 ? r.rows[r.freeAt] : undefined;
  const lastLeft = r.rows.length ? r.rows[r.rows.length - 1].left : r.startLeft;
  const [today] = useState(() => new Date());
  const curWeek = r.rows.findIndex(row => isCurrent(row.date, today));

  return (
    <section className="card lib">
      <div className="card-head">
        <h2>제네시스 해방 계산기</h2>
        <span className="spacer"></span>
        <span className="lbl">표의 숫자는 그 보스를 잡은 파티 인원 (1 = 솔로) — 흔적은 인원수로 나눠 받습니다</span>
      </div>

      <div className="lib-top">
        <div className="lib-opts">
          <label className="field">시작 주 (목요일)<input type="date" value={st.start} onChange={e => e.target.value && libStore.update(s => { s.start = e.target.value; })} /></label>
          <label className="field">제네시스 패스 (흔적 ×{PASS_MULT})
            <input type="checkbox" className="switch" checked={st.pass} onChange={e => libStore.update(s => { s.pass = e.target.checked; })} />
          </label>
          <label className="field">진행 중 퀘스트에 모은 흔적<NumInput min="0" step="10" value={st.held} onValue={v => libStore.update(s => { s.held = Math.max(0, v); })} /></label>
        </div>
        <div className="split-sum">
          <div className="stat"><span className="lbl">해방까지 필요</span><span className="val">{n(TOTAL_NEED)}</span></div>
          <div className="stat"><span className="lbl">이미 모은 흔적</span><span className="val">{n(r.doneNeed + st.held)}</span></div>
          <div className="stat"><span className="lbl">남은 흔적</span><span className="val">{n(r.startLeft)}</span></div>
          <div className="stat hero">
            <span className="lbl">예상 해방</span>
            <span className="val">{r.startLeft === 0 ? '해방 완료' : free ? `${r.freeAt + 1}주차 (${md(free.date)})` : `${n(lastLeft)} 부족`}</span>
          </div>
        </div>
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
          <h3>해방 퀘스트 <small>깬 단계를 누르세요</small></h3>
          <table className="ltable ref quests">
            <thead><tr><th></th><th>필요</th><th>누적</th></tr></thead>
            <tbody>
              {QUESTS.map((q, i) => {
                const acc = QUESTS.slice(0, i + 1).reduce((s, x) => s + x.need, 0);
                return (
                  <tr key={q.name} className={i < st.done ? 'done' : i === st.done ? 'now' : ''}
                    title={i < st.done ? '이 단계부터 안 깬 것으로' : '여기까지 깬 것으로'}
                    onClick={() => libStore.update(s => { s.done = i < s.done ? i : i + 1; s.held = 0; })}>
                    <th>{i < st.done ? '✓ ' : ''}{q.name}</th><td>{n(q.need)}</td><td>{n(acc)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <h3>주차별 계획</h3>
      <WeekCards rows={r.rows} cur={curWeek} />
      <div className="lib-scroll">
        <table className="ltable plan">
          <thead>
            <tr>
              <th rowSpan={2} className="stick d">{st.start.slice(0, 4)}</th><th rowSpan={2} className="stick w"></th>
              {BOSSES.map(b => <th key={b.id} colSpan={b.normal ? 2 : 1} className="grp">{b.name}</th>)}
              <th rowSpan={2} className="grp">합</th><th rowSpan={2}>누적</th><th rowSpan={2}>남은 양</th><th rowSpan={2}>진행</th>
            </tr>
            <tr>{COLS.map(c => <th key={cellKey(c.boss.id, c.d)} className={c.d === 'normal' || !c.boss.normal ? 'sub grp' : 'sub'}>{c.boss.normal ? c.label : ''}</th>)}</tr>
          </thead>
          <tbody>
            {r.rows.map((row, i) => {
              const cur = i === curWeek;
              return (
                <tr key={i} className={cur ? 'cur' : ''}>
                  <td className="date stick d">{md(row.date)}</td><td className="wk stick w">{i + 1}주차</td>
                  {COLS.map(c => {
                    const k = cellKey(c.boss.id, c.d);
                    return <td key={k} className={c.d === 'normal' || !c.boss.normal ? 'grp' : ''}><PartyCell week={i} k={k} /></td>;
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
    </section>
  );
}
