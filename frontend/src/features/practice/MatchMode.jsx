import { useEffect, useRef, useState } from 'react';
import { Kbd, KeyHint, ModeShell, RoundSummary } from './ModeShell.jsx';
import { playCorrect, playWrong } from '../../utils/sfx';
import useHotkeys from './useHotkeys';
import { buildMatchRound, isMatch, formatSeconds, saveBestIfBetter, readBest } from './practiceLogic';

const nowMs = () => Date.now();
const LETTERS = 'ABCDEFGH';   // gọi trong trình xử lý sự kiện (không phải lúc render)

export default function MatchMode({ words, onExit }) {
  const [round, setRound] = useState(() => buildMatchRound(words, 6));
  const [left, setLeft] = useState(null);
  const [done, setDone] = useState([]);
  const [wrong, setWrong] = useState(0);
  const [wrongPair, setWrongPair] = useState(null);
  const [secs, setSecs] = useState(0);
  const [record, setRecord] = useState(false);
  const startRef = useRef(null);
  const finished = done.length === round.left.length;

  useEffect(() => { startRef.current = Date.now(); }, [round]);
  useEffect(() => {
    if (finished) return undefined;
    const id = setInterval(() => setSecs(Math.floor((Date.now() - (startRef.current || Date.now())) / 1000)), 500);
    return () => clearInterval(id);
  }, [finished, round]);

  const restart = () => { setRound(buildMatchRound(words, 6)); setLeft(null); setDone([]); setWrong(0); setSecs(0); setRecord(false); };

  const pickRight = (rid) => {
    if (left == null) return;
    if (isMatch(left, rid)) {
      const nd = [...done, rid];
      setDone(nd); setLeft(null); playCorrect(nd.length);
      if (nd.length === round.left.length) {
        const t = Math.max(1, Math.floor((nowMs() - startRef.current) / 1000));
        setSecs(t);
        // điểm = số giây còn lại trong 120s trừ phạt lỗi (cao hơn là tốt hơn)
        setRecord(saveBestIfBetter('match', Math.max(1, 120 - t - wrong * 5)));
      }
    } else {
      playWrong();
      setWrong((w) => w + 1); setWrongPair(rid); setTimeout(() => setWrongPair(null), 500); setLeft(null);
    }
  };

  // Bàn phím: 1-6 chọn từ bên trái, A-F chọn nghĩa bên phải
  useHotkeys((e) => {
    const n = Number(e.key);
    if (n >= 1 && n <= round.left.length) {
      const l = round.left[n - 1];
      if (!done.includes(l.id)) setLeft(l.id);
      return true;
    }
    const k = LETTERS.indexOf(String(e.key).toUpperCase());
    if (e.key.length === 1 && k >= 0 && k < round.right.length) {
      const r = round.right[k];
      if (!done.includes(r.id)) pickRight(r.id);
      return true;
    }
    return false;
  }, { enabled: !finished });

  if (finished) {
    return <ModeShell title="Ghép cặp" icon="🧩" onExit={onExit}>
      <RoundSummary correct={round.left.length} total={round.left.length}
        extra={`Thời gian ${formatSeconds(secs)} · ${wrong} lần nối sai${readBest('match') ? ` · điểm tốt nhất ${readBest('match')}` : ''}`}
        record={record} onAgain={restart} onExit={onExit} />
    </ModeShell>;
  }
  const keyTag = { display: 'inline-block', minWidth: 18, marginRight: 8, padding: '0 5px', borderRadius: 5, fontSize: 11, fontWeight: 700,
    textAlign: 'center', color: '#a2acb3', border: '1px solid rgba(255,255,255,0.14)' };
  const cell = (active, ok, bad) => ({ padding: '12px 14px', borderRadius: 12, fontSize: 14, textAlign: 'left', cursor: ok ? 'default' : 'pointer', color: '#e9edef',
    opacity: ok ? 0.35 : 1, background: bad ? 'rgba(248,113,113,0.18)' : active ? 'rgba(45,212,191,0.18)' : 'rgba(255,255,255,0.04)',
    border: `1px solid ${bad ? 'rgba(248,113,113,0.5)' : active ? 'rgba(45,212,191,0.6)' : 'rgba(255,255,255,0.1)'}` });

  return (
    <ModeShell title="Ghép cặp" icon="🧩" progress={`⏱ ${formatSeconds(secs)} · ${done.length}/${round.left.length}`} onExit={onExit}>
      <p style={{ color: '#a2acb3', fontSize: 13, marginTop: 0 }}>Chọn một từ bên trái, rồi chọn nghĩa tương ứng bên phải.{' '}
        <KeyHint>Bàn phím: <Kbd>1</Kbd>–<Kbd>{round.left.length}</Kbd> rồi <Kbd>A</Kbd>–<Kbd>{LETTERS[round.right.length - 1]}</Kbd></KeyHint></p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <div style={{ display: 'grid', gap: 8 }}>
          {round.left.map((l, idx) => (
            <button key={l.id} type="button" disabled={done.includes(l.id)} onClick={() => setLeft(l.id)} style={cell(left === l.id, done.includes(l.id))}>
              <span className="lt-keyhint" style={keyTag}>{idx + 1}</span>{l.text}</button>
          ))}
        </div>
        <div style={{ display: 'grid', gap: 8 }}>
          {round.right.map((r, idx) => (
            <button key={r.id} type="button" disabled={done.includes(r.id)} onClick={() => pickRight(r.id)} style={cell(false, done.includes(r.id), wrongPair === r.id)}>
              <span className="lt-keyhint" style={keyTag}>{LETTERS[idx]}</span>{r.text}</button>
          ))}
        </div>
      </div>
    </ModeShell>
  );
}
