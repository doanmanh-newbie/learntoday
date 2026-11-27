import { useState } from 'react';
import { Kbd, KeyHint, ModeShell, RoundSummary, SpeakButton } from './ModeShell.jsx';
import { PRIMARY_BTN } from './modeStyles.js';
import { buildQuiz, buildQuizFor, scoreQuiz, saveBestIfBetter } from './practiceLogic';
import { sameText } from '../learning/quizChoices';
import { posLabelVi } from '../../api/adapters';
import { playCorrect, playWrong } from '../../utils/sfx';
import useHotkeys from './useHotkeys';
import HighlightWord from '../../components/word/HighlightWord.jsx';

const QUESTION_LABEL = {
  meaning: 'Nghĩa của từ này là gì?',
  word: 'Từ tiếng Anh nào có nghĩa này?',
  blank: 'Điền từ còn thiếu vào câu',
  listen: 'Nghe và chọn nghĩa đúng',
};

/** Số câu đúng liên tiếp tính từ câu gần nhất. */
const streakOf = (answers) => {
  let n = 0;
  for (let k = answers.length - 1; k >= 0 && answers[k]; k--) n++;
  return n;
};

/**
 * Props tùy chọn để nhúng vào chỗ khác (vd. "ôn nhanh từ cũ" trong buổi học): `count` số câu, `kinds` các dạng câu,
 * `title`, `onFinish(correct, total)` - nếu có thì KHÔNG hiện màn kết quả riêng mà báo ngay khi trả lời xong câu cuối.
 */
export default function QuizMode({ words, onExit, count = 10, kinds, title = 'Trắc nghiệm', onFinish, focus }) {
  // `focus`: chỉ hỏi những từ này (vd. vừa học xong), đáp án nhiễu lấy từ cả `words`
  const [qs, setQs] = useState(() => (focus?.length ? buildQuizFor(focus, words, Math.random, kinds) : buildQuiz(words, count, Math.random, kinds)));
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [record, setRecord] = useState(false);
  const [retrying, setRetrying] = useState(!!focus?.length);   // lượt "ôn lại từ sai" / "từ vừa học": không tính kỷ lục

  const [focusRound, setFocusRound] = useState(!!focus?.length);   // đang hỏi đúng các từ `focus` -> giữ tiêu đề riêng
  const reset = (next, isRetry) => { setQs(next); setI(0); setPicked(null); setAnswers([]); setRecord(false); setRetrying(isRetry); setFocusRound(false); };
  const restart = () => reset(buildQuiz(words, count, Math.random, kinds), false);
  const retryMissed = (missed) => reset(buildQuizFor(missed, words, Math.random, kinds), true);

  const q = qs[i];
  const answered = picked !== null;
  const isRight = answered && sameText(picked, q.answer);
  const streak = streakOf(answers);

  const choose = (c) => {
    if (answered) return;
    const ok = sameText(c, q.answer);
    setPicked(c);
    setAnswers((a) => [...a, ok]);
    if (ok) playCorrect(streakOf(answers) + 1); else playWrong();
  };
  const next = () => {
    if (i + 1 >= qs.length) {
      if (onFinish) { onFinish(scoreQuiz(answers), qs.length); return; }
      if (!retrying) setRecord(saveBestIfBetter('quiz', scoreQuiz(answers)));
    }
    setPicked(null); setI((x) => x + 1);
  };

  // 1-4 chọn đáp án, Enter sang câu tiếp sau khi đã chọn
  useHotkeys((e) => {
    if (e.key === 'Enter') { if (answered) { next(); return true; } return false; }
    const n = Number(e.key);
    if (!answered && n >= 1 && n <= q.choices.length) { choose(q.choices[n - 1]); return true; }
    return false;
  }, { enabled: !!q });

  if (!q) {
    const missed = qs.filter((_, k) => !answers[k]).map((x) => x.word);
    return <ModeShell title={focus?.length && !focusRound ? 'Trắc nghiệm' : title} icon="⚡" onExit={onExit}>
      <RoundSummary correct={scoreQuiz(answers)} total={qs.length} record={record} onAgain={restart} onExit={onExit}
        missed={missed} onRetryMissed={retryMissed} extra={retrying ? 'Lượt luyện riêng, không tính kỷ lục' : undefined} />
    </ModeShell>;
  }

  const ex = q.word.example;
  return (
    <ModeShell title={focus?.length && !focusRound ? 'Trắc nghiệm' : title} icon="⚡" progress={`${i + 1}/${qs.length}`} onExit={onExit}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <p style={{ color: '#a2acb3', fontSize: 13, margin: 0, flex: 1 }}>{QUESTION_LABEL[q.kind]}</p>
        {streak >= 2 && <span aria-label={`${streak} câu đúng liên tiếp`} style={{ fontSize: 13, fontWeight: 800, color: '#fcd34d' }}>🔥 x{streak}</span>}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '8px 0 16px', flexWrap: 'wrap' }}>
        {q.kind === 'listen'
          ? <SpeakButton key={q.id} text={q.prompt} label="Nghe từ" autoPlay />
          : <div style={{ fontFamily: 'Outfit, sans-serif', fontSize: q.kind === 'blank' ? 22 : 28, fontWeight: 800, color: '#f1f5f9', lineHeight: 1.35 }}>{q.prompt}</div>}
        {q.kind === 'meaning' && <SpeakButton text={q.prompt} />}
      </div>
      {q.kind !== 'listen' && <p style={{ margin: '-8px 0 12px', fontSize: 13, color: '#5eead4', fontStyle: 'italic' }}>{posLabelVi(q.word.word_type)}</p>}
      {q.kind === 'blank' && q.hint && <p style={{ color: '#a2acb3', fontSize: 14, margin: '-6px 0 14px' }}>Gợi ý nghĩa: <b style={{ color: '#99f6e4' }}>{q.hint}</b></p>}
      <div style={{ display: 'grid', gap: 10 }}>
        {q.choices.map((c, idx) => {
          const right = answered && sameText(c, q.answer);
          const wrong = answered && c === picked && !right;
          return (
            <button key={c} type="button" onClick={() => choose(c)} disabled={answered && !right && !wrong}
              style={{ display: 'flex', alignItems: 'center', textAlign: 'left', padding: '13px 16px', borderRadius: 12, cursor: answered ? 'default' : 'pointer', fontSize: 15,
                color: '#e9edef', opacity: answered && !right && !wrong ? 0.55 : 1, minHeight: 48,
                background: right ? 'rgba(134,162,77,0.2)' : wrong ? 'rgba(248,113,113,0.15)' : 'rgba(255,255,255,0.04)',
                border: `1px solid ${right ? 'rgba(163,189,106,0.7)' : wrong ? 'rgba(248,113,113,0.55)' : 'rgba(255,255,255,0.1)'}` }}>
              <span aria-hidden className="lt-keyhint" style={{ display: 'inline-block', minWidth: 22, marginRight: 10, padding: '1px 6px', borderRadius: 6, fontSize: 12, fontWeight: 700,
                textAlign: 'center', color: '#a2acb3', border: '1px solid rgba(255,255,255,0.14)' }}>{idx + 1}</span>
              <span style={{ flex: 1 }}>{c}</span>
              {right && <span aria-label="Đáp án đúng" style={{ color: '#a3bd6a', fontWeight: 800 }}>✓</span>}
              {wrong && <span aria-label="Bạn chọn sai" style={{ color: '#f87171', fontWeight: 800 }}>✗</span>}
            </button>
          );
        })}
      </div>
      {!answered && <p style={{ marginTop: 12 }}><KeyHint>Mẹo: bấm phím 1–{q.choices.length} để chọn nhanh</KeyHint></p>}
      {answered && !isRight && (
        // Sai: hiện từ + nghĩa + câu ví dụ để nhớ trong ngữ cảnh
        <div style={{ marginTop: 14, padding: '12px 14px', borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <b style={{ color: '#f1f5f9', fontSize: 16 }}>{q.word.word}</b>
            {q.word.phonetic && <span style={{ color: '#a2acb3', fontSize: 13 }}>{q.word.phonetic}</span>}
            <span style={{ color: '#99f6e4', fontSize: 14 }}>· {q.word.meaning}</span>
          </div>
          {ex && <p style={{ margin: '6px 0 0', fontSize: 14, color: '#d1d5db' }}><HighlightWord text={ex} word={q.word.word} /></p>}
          {ex && q.word.example_meaning && q.word.example_meaning !== ex && <p style={{ margin: '2px 0 0', fontSize: 13, color: '#a2acb3' }}>{q.word.example_meaning}</p>}
        </div>
      )}
      {answered && <div style={{ marginTop: 16, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
        <span role="status" style={{ marginRight: 'auto', fontSize: 14.5, fontWeight: 700, color: isRight ? '#a3bd6a' : '#f87171' }}>
          {isRight ? (streak >= 3 ? `✓ Chính xác! ${streak} câu liền` : '✓ Chính xác!') : <>✗ Chưa đúng · đáp án: <span style={{ color: '#e9edef' }}>{q.answer}</span></>}
        </span>
        <KeyHint>Nhấn <Kbd>Enter</Kbd></KeyHint>
        <button style={PRIMARY_BTN} onClick={next}>{i + 1 >= qs.length ? (onFinish ? 'Tiếp tục học →' : 'Xem kết quả') : 'Câu tiếp →'}</button></div>}
    </ModeShell>
  );
}
