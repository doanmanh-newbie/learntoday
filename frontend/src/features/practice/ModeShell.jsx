import { useEffect, useState } from 'react';
import { speak } from '../../utils/tts';
import { isMuted, onMutedChange, setMuted } from '../../utils/sfx';
import { gradeLabel } from './practiceLogic';
import useHotkeys from './useHotkeys';

import { PRIMARY_BTN, SECONDARY_BTN } from './modeStyles.js';

const KBD = { padding: '1px 6px', borderRadius: 4, border: '1px solid rgba(255,255,255,0.2)', fontFamily: 'inherit', fontSize: 11 };

/** Gợi ý phím tắt nhỏ, ẩn trên màn hình cảm ứng (không có bàn phím). */
export function KeyHint({ children }) {
  return <span className="lt-keyhint" style={{ fontSize: 12, color: '#6b7680' }}>{children}</span>;
}
export const Kbd = ({ children }) => <kbd style={KBD}>{children}</kbd>;

function SoundToggle() {
  const [muted, setMutedState] = useState(isMuted);
  useEffect(() => onMutedChange(setMutedState), []);
  return (
    <button type="button" onClick={() => setMuted(!muted)} aria-pressed={!muted} aria-label={muted ? 'Bật âm thanh phản hồi' : 'Tắt âm thanh phản hồi'}
      title={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
      style={{ ...SECONDARY_BTN, padding: '6px 10px', fontSize: 14, lineHeight: 1 }}>{muted ? '🔇' : '🔔'}</button>
  );
}

export function ModeShell({ title, icon, progress, onExit, children }) {
  return (
    <div style={{ maxWidth: 720, margin: '0 auto' }}>
      <style>{'@media (hover: none) { .lt-keyhint { display: none !important; } }'}</style>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
        <button onClick={onExit} style={{ ...SECONDARY_BTN, padding: '8px 14px', fontSize: 13 }}>← Quay lại</button>
        <h2 style={{ flex: 1, margin: 0, fontFamily: 'Outfit, sans-serif', fontSize: 18, color: '#f1f5f9' }}>{icon} {title}</h2>
        {progress != null && <span style={{ fontSize: 13, color: '#a2acb3' }}>{progress}</span>}
        <SoundToggle />
      </div>
      <div style={{ borderRadius: 18, padding: 'clamp(16px,4vw,28px)', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
        {children}
      </div>
    </div>
  );
}

export function SpeakButton({ text, label = 'Nghe', autoPlay = false }) {
  useEffect(() => { if (autoPlay) speak(text); }, [autoPlay, text]);
  return (
    <button type="button" onClick={() => speak(text)} aria-label={`${label}: ${text}`}
      style={{ ...SECONDARY_BTN, padding: '8px 14px', fontSize: 13 }}>🔊 {label}</button>
  );
}

/**
 * Màn kết quả. `missed`: các từ trả lời sai / chưa nhớ ({ id, word, meaning }) -> hiện để xem lại;
 * `onRetryMissed(missed)`: luyện lại riêng những từ đó. Enter = chơi lại.
 */
export function RoundSummary({ correct, total, extra, record, onAgain, onExit, missed = [], onRetryMissed }) {
  useHotkeys((e) => {
    if (e.key !== 'Enter') return false;
    onAgain();
    return true;
  });
  return (
    <div style={{ textAlign: 'center', padding: '12px 0' }}>
      <div style={{ fontSize: 44 }}>{correct / Math.max(total, 1) >= 0.7 ? '🎉' : '💪'}</div>
      <h3 style={{ margin: '8px 0 4px', fontFamily: 'Outfit, sans-serif', fontSize: 24, color: '#f1f5f9' }}>{correct}/{total}</h3>
      <p style={{ color: '#99f6e4', margin: 0, fontWeight: 600 }}>{gradeLabel(correct, total)}</p>
      {extra && <p style={{ color: '#a2acb3', fontSize: 14 }}>{extra}</p>}
      {record && <p style={{ color: '#99f6e4', fontSize: 14, fontWeight: 700 }}>🏅 Kỷ lục mới!</p>}

      {missed.length > 0 && (
        <div style={{ textAlign: 'left', margin: '18px auto 0', maxWidth: 520 }}>
          <p style={{ margin: '0 0 8px', fontSize: 12, fontWeight: 700, letterSpacing: 0.6, textTransform: 'uppercase', color: '#6b7680' }}>
            Cần ôn lại ({missed.length})
          </p>
          <div style={{ display: 'grid', gap: 6 }}>
            {missed.map((w) => (
              <div key={w.id ?? w.word} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px', borderRadius: 10,
                background: 'rgba(248,113,113,0.06)', border: '1px solid rgba(248,113,113,0.2)' }}>
                <button type="button" onClick={() => speak(w.word)} aria-label={`Nghe: ${w.word}`}
                  style={{ border: 'none', background: 'none', cursor: 'pointer', fontSize: 15, padding: 0 }}>🔊</button>
                <b style={{ color: '#f1f5f9', fontSize: 15 }}>{w.word}</b>
                <span style={{ color: '#a2acb3', fontSize: 14, flex: 1, textAlign: 'right' }}>{w.meaning}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 18, flexWrap: 'wrap', alignItems: 'center' }}>
        {missed.length > 0 && onRetryMissed && <button style={PRIMARY_BTN} onClick={() => onRetryMissed(missed)}>Ôn lại {missed.length} từ sai</button>}
        <button style={missed.length > 0 && onRetryMissed ? SECONDARY_BTN : PRIMARY_BTN} onClick={onAgain}>Chơi lại</button>
        <button style={SECONDARY_BTN} onClick={onExit}>Chọn trò khác</button>
      </div>
      <div style={{ marginTop: 10 }}><KeyHint>Nhấn <Kbd>Enter</Kbd> để chơi lại</KeyHint></div>
    </div>
  );
}
