// src/pages/WordDetailPage.jsx
// Trang chi tiết từ - dữ liệu THẬT: từ điển trực tuyến + bản dịch tiếng Việt, được lưu sẵn trong database
// (backend: GET /api/dictionary/lookup). Mọi nghĩa của mọi loại từ; lưu vào thư mục qua POST /api/dictionary/save.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import HighlightWord from "../components/word/HighlightWord";
import SaveModal from "../components/sections/dashboard/SaveModal";
import { speak } from "../utils/tts";
import { dictionaryApi, foldersApi } from "../api/client";
import { toUiEntry, toUiExtra } from "../api/adapters";
import useAutoTranslate from "../hooks/useAutoTranslate";
import { fetchExtra, fetchLookup, getCachedExtra, getCachedLookup, patchCachedLookup } from "../features/dictionary/lookupCache";
import { Skeleton } from "../components/ui/skeleton";

const TAB_ANH_VIET = { id: "anh-viet", label: "ANH - VIỆT" };
const TAB_ANH_ANH = { id: "anh-anh", label: "ANH - ANH" };
const TAB_DONG_NGHIA = { id: "dong-nghia", label: "ĐỒNG / TRÁI NGHĨA" };
const TAB_THANH_NGU = { id: "thanh-ngu", label: "THÀNH NGỮ" };
const TAB_CHUYEN_NGANH = { id: "chuyen-nganh", label: "CHUYÊN NGÀNH" };

/** Gộp phần bổ sung (/extra) vào mục từ: phiên âm/audio còn thiếu, định nghĩa Anh-Anh, đồng/trái nghĩa và ví dụ
 * theo đúng loại từ (chỉ khi loại từ đó trong từ điển tích hợp chưa có ví dụ nào). */
function mergeView(entry, extra) {
  const ownEnglish = entry.meanings.filter((m) => m.definitions.some((d) => d.en))
    .map((m) => ({ ...m, definitions: m.definitions.filter((d) => d.en).map((d) => ({ en: d.en, example: d.example })) }));
  const english = ownEnglish.length ? ownEnglish : (extra?.english || []);
  const enFor = (pos) => english.find((e) => e.pos === pos);
  const meanings = entry.meanings.map((m) => {
    const en = enFor(m.pos);
    const hasExamples = m.definitions.some((d) => d.examples.length);
    return {
      ...m,
      synonyms: m.synonyms.length ? m.synonyms : (en?.synonyms || []),
      antonyms: m.antonyms.length ? m.antonyms : (en?.antonyms || []),
      extraExamples: hasExamples || !en ? [] : en.definitions.filter((d) => d.example).slice(0, 3).map((d) => ({ en: d.example, vi: d.exampleVi })),
    };
  });
  // Loại từ chỉ có trong từ điển Anh-Anh (vd "interface" còn là động từ): thêm vào, nghĩa tiếng Việt dịch tự động
  if (!ownEnglish.length) {
    const have = new Set(entry.meanings.map((m) => m.pos));
    for (const en of english) {
      if (have.has(en.pos)) continue;
      meanings.push({
        pos: en.pos, posLabel: en.posLabel, note: "theo từ điển Anh–Anh, dịch tự động",
        synonyms: en.synonyms, antonyms: en.antonyms, extraExamples: [],
        definitions: en.definitions.slice(0, 3).map((d) => ({
          en: d.en, vi: d.vi, examples: d.example ? [{ en: d.example, vi: d.exampleVi }] : [],
        })),
      });
    }
  }
  return {
    ...entry,
    phonetic: entry.phonetic || extra?.phonetic || "",
    audio: { uk: entry.audio.uk || extra?.audio?.uk || "", us: entry.audio.us || extra?.audio?.us || "" },
    meanings, english,
    cardExamples: extra?.examples || [],
    cefr: extra?.cefr || "", academic: !!extra?.academic,
  };
}

/** Nhóm đồng/trái nghĩa theo loại từ: ưu tiên loại từ của mục chính, thêm loại chỉ có ở phần tiếng Anh. */
function synGroups(entry) {
  const seen = new Set(entry.meanings.map((m) => m.pos));
  return [...entry.meanings, ...entry.english.filter((m) => !seen.has(m.pos))]
    .filter((m) => m.synonyms.length || m.antonyms.length);
}

const LOOKUP_FOLDER = "Từ tra từ điển";

const levelChip = {
  padding: "2px 10px", borderRadius: 10, fontSize: 12, fontWeight: 800, letterSpacing: 0.4,
  color: "#fcd34d", border: "1px solid rgba(252,211,77,0.4)", background: "rgba(252,211,77,0.08)", alignSelf: "center",
};
const sectionLabel = { margin: "0 0 6px 20px", fontSize: 12, fontWeight: 700, letterSpacing: 0.6, textTransform: "uppercase", color: "#6b7680" };

/** Chỉ hiện tab có nội dung. */
function tabsFor(entry) {
  const tabs = [TAB_ANH_VIET];
  if (entry.english.length) tabs.push(TAB_ANH_ANH);
  if (synGroups(entry).length) tabs.push(TAB_DONG_NGHIA);
  if (entry.idioms.length) tabs.push(TAB_THANH_NGU);
  if (entry.domains.length) tabs.push(TAB_CHUYEN_NGANH);
  return tabs;
}

const roundBtn = {
  display: "inline-flex", alignItems: "center", gap: 4, height: 36, padding: "0 12px", borderRadius: 18, cursor: "pointer",
  background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.2)", color: "#99f6e4", fontSize: 12, fontWeight: 700,
};

function playAudio(url, word, voice) {
  if (url) {
    const audio = new Audio(url);
    audio.play().catch(() => speak(word, voice));     // file lỗi/bị chặn -> đọc bằng giọng máy
  } else {
    speak(word, voice);
  }
}

const okResult = (key, res) => ({
  key, status: "ok", entry: toUiEntry(res.entry), message: "", savedFolderIds: res.saved_folder_ids || [], source: res.source,
});

/** Một câu ví dụ: tô đậm từ đang tra, nút nghe đọc câu. */
function ExampleText({ text, word, color = "#14b8a6", size = 14 }) {
  return (
    <p style={{ color, fontSize: size, margin: "0 0 2px", fontWeight: 500, display: "flex", gap: 6, alignItems: "baseline" }}>
      <button type="button" onClick={() => speak(text, "en-US")} aria-label={`Nghe câu: ${text}`} title="Nghe câu"
        style={{ border: "none", background: "none", padding: 0, cursor: "pointer", fontSize: 12, opacity: 0.75, flexShrink: 0 }}>🔊</button>
      <span><HighlightWord text={text} word={word} color="#f1f5f9" /></span>
    </p>
  );
}

/** Khung xương giống bố cục trang (tiêu đề, tab, các dòng nghĩa) thay cho chữ "Đang tải". */
function WordSkeleton({ word }) {
  const bar = (w, h = 14, mb = 10) => <Skeleton style={{ width: w, height: h, marginBottom: mb, background: "rgba(255,255,255,0.07)" }} />;
  return (
    <div aria-busy="true" aria-label={`Đang tra từ ${word}`}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 18 }}>
        <h1 style={{ color: "#ffffff", fontSize: 36, fontWeight: 900, margin: 0 }}>{word}</h1>
        {bar(90, 18, 0)}
      </div>
      {bar(160, 12, 22)}
      {bar("100%", 1, 22)}
      {bar(110, 30, 22)}
      {bar(140, 20, 16)}
      {bar("70%")}{bar("55%")}{bar("62%", 14, 24)}
      {bar(120, 20, 16)}
      {bar("65%")}{bar("48%")}
    </div>
  );
}

export default function WordDetailPage({ word }) {
  const [activeTab, setActiveTab] = useState("anh-viet");
  const [nonce, setNonce] = useState(0);               // tăng để tra lại (nút "Thử lại")
  const reqKey = `${word}|${nonce}`;
  // result.key cho biết kết quả thuộc yêu cầu nào -> "đang tải" suy ra được, không cần setState đồng bộ trong effect
  // Có trong bộ nhớ tạm (đã mở / đã tải trước) -> hiện ngay, effect bên dưới vẫn tải bản mới ở nền
  const [result, setResult] = useState(() => {
    const cached = getCachedLookup(word);
    return cached ? okResult(`${word}|0`, cached) : { key: null, status: "loading", entry: null, message: "", savedFolderIds: [], source: "" };
  });
  const [folders, setFolders] = useState([]);
  const [showSave, setShowSave] = useState(false);
  const [toast, setToast] = useState("");
  const [didYouMean, setDidYouMean] = useState([]);
  const navigate = useNavigate();
  const [learning, setLearning] = useState(false);
  const [extraState, setExtraState] = useState(() => {
    const w = getCachedLookup(word)?.entry?.word;
    const cached = w && getCachedExtra(w);
    return cached ? { key: w, data: toUiExtra(cached) } : { key: null, data: null };
  });

  useEffect(() => {
    let cancelled = false;
    fetchLookup(word)
      .then((res) => { if (!cancelled) setResult(okResult(reqKey, res)); })
      .catch((err) => {
        if (cancelled) return;
        if (getCachedLookup(word) && err.status !== 404) return;   // đang hiện bản trong bộ nhớ: lỗi mạng thì giữ nguyên
        setResult({
          key: reqKey, status: err.status === 404 ? "notfound" : "error", entry: null, savedFolderIds: [], source: "",
          message: err.message || "Không tra được từ này.",
        });
      });
    return () => { cancelled = true; };
  }, [word, reqKey]);

  // Danh sách thư mục cá nhân (để chọn nơi lưu)
  useEffect(() => {
    let cancelled = false;
    foldersApi.list().then((data) => {
      if (cancelled) return;
      setFolders((data.personal_folders || []).map((f) => ({
        id: f.id, name: f.name, color: f.color || "#14b8a6", words: Array(f.word_count || 0).fill(null),
      })));
    }).catch(() => { /* chưa tải được thì modal chỉ cho tạo thư mục mới */ });
    return () => { cancelled = true; };
  }, []);

  // Không tìm thấy -> gợi ý từ gần giống
  const notFound = result.key === reqKey && result.status === "notfound";
  useEffect(() => {
    if (!notFound) return undefined;
    let cancelled = false;
    dictionaryApi.suggest(word.slice(0, Math.max(2, word.length - 2)))
      .then((res) => { if (!cancelled) setDidYouMean((res.suggestions || []).filter((s) => s !== word.toLowerCase())); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [notFound, word]);

  const handleSave = async (folderId) => {
    const res = await dictionaryApi.save({ word: result.entry.word, folder_id: folderId });
    setResult((r) => ({ ...r, savedFolderIds: [...new Set([...r.savedFolderIds, folderId])] }));
    patchCachedLookup(word, (c) => ({ saved_folder_ids: [...new Set([...(c.saved_folder_ids || []), folderId])] }));
    setToast(res.already_saved ? `"${result.entry.word}" đã có trong thư mục này rồi` : `Đã lưu "${result.entry.word}" vào thư mục`);
    setTimeout(() => setToast(""), 2200);
  };

  const handleCreate = async (name) => {
    const created = await foldersApi.create(name);
    setFolders((prev) => [...prev, { id: created.folder.id, name: created.folder.name, color: created.folder.color || "#14b8a6", words: [] }]);
    return created.folder.id;
  };

  // "Học ngay": lưu vào thư mục riêng cho từ tra cứu rồi mở buổi học -> từ đi qua luồng học + ôn tập (SRS) chuẩn
  const learnNow = async () => {
    setLearning(true);
    try {
      const id = folders.find((f) => f.name === LOOKUP_FOLDER)?.id || await handleCreate(LOOKUP_FOLDER);
      await handleSave(id);
      navigate(`/app/learn/${id}`);
    } catch (err) {
      setToast(err?.message || "Chưa mở được buổi học, thử lại nhé.");
      setTimeout(() => setToast(""), 3000);
      setLearning(false);
    }
  };

  const retry = useCallback(() => setNonce((n) => n + 1), []);
  const loading = result.key !== reqKey;
  const okEntry = !loading && result.status === "ok" ? result.entry : null;

  // Tải phần bổ sung sau khi nghĩa chính đã hiện (không chặn trang). Lỗi -> coi như không có bổ sung.
  const extraKey = okEntry ? okEntry.word : null;
  useEffect(() => {
    if (!extraKey || extraState.key === extraKey) return undefined;   // đã có (state khởi tạo từ bộ nhớ tạm)
    let cancelled = false;
    const cached = getCachedExtra(extraKey);
    (cached ? Promise.resolve(cached) : fetchExtra(extraKey))
      .then((res) => { if (!cancelled) setExtraState({ key: extraKey, data: toUiExtra(res) }); })
      .catch(() => { if (!cancelled) setExtraState({ key: extraKey, data: null }); });
    return () => { cancelled = true; };
  }, [extraKey, extraState.key]);
  const extraLoading = !!extraKey && extraState.key !== extraKey;
  const extra = extraState.key === extraKey ? extraState.data : null;
  const view = useMemo(() => (okEntry ? mergeView(okEntry, extra) : null), [okEntry, extra]);
  // Dịch tự động: nghĩa/ví dụ chưa dịch của mục từ + ví dụ bổ sung lấy từ định nghĩa tiếng Anh
  const trInput = useMemo(() => view && {
    meanings: [...view.meanings, { definitions: [{ en: "", vi: "-", examples: view.meanings.flatMap((m) => m.extraExamples) }] }],
  }, [view]);
  const tr = useAutoTranslate(trInput);

  const back = (
    <div style={{ marginBottom: 16 }}>
      <Link to="/app/dictionary" style={{ color: "#5eead4", textDecoration: "none", fontSize: 14 }}>← Quay lại từ điển</Link>
    </div>
  );

  if (loading) {
    return (
      <div style={{ maxWidth: 680, margin: "0 auto" }}>
        {back}
        <WordSkeleton word={word} />
      </div>
    );
  }

  if (result.status === "notfound") {
    return (
      <div style={{ maxWidth: 680, margin: "0 auto" }}>
        {back}
        <div style={{ padding: 40, textAlign: "center", color: "#a2acb3" }}>
          <h2 style={{ color: "#f4f6f7" }}>Không tìm thấy từ “{word}”</h2>
          <p>Hãy kiểm tra chính tả, hoặc thử tra dạng gốc của từ (ví dụ “run” thay vì “running”).</p>
          {didYouMean.length > 0 && (
            <p style={{ marginTop: 20 }}>
              Có phải bạn muốn tìm:{" "}
              {didYouMean.map((s) => (
                <Link key={s} to={`/app/dictionary/${encodeURIComponent(s)}`} style={{ color: "#5eead4", marginRight: 12, fontWeight: 600 }}>{s}</Link>
              ))}
            </p>
          )}
        </div>
      </div>
    );
  }

  if (result.status === "error") {
    return (
      <div style={{ maxWidth: 680, margin: "0 auto" }}>
        {back}
        <div role="alert" style={{ padding: 32, textAlign: "center", color: "#fecaca", borderRadius: 14, background: "rgba(127,29,29,0.3)", border: "1px solid rgba(248,113,113,0.35)" }}>
          <p style={{ margin: "0 0 14px" }}>⚠️ {result.message}</p>
          <button onClick={retry} style={{ padding: "8px 22px", borderRadius: 10, border: "none", cursor: "pointer", fontWeight: 700, background: "#f87171", color: "#450a0a" }}>Thử lại</button>
        </div>
      </div>
    );
  }

  const entry = view;
  const saved = result.savedFolderIds.length;
  const tabs = tabsFor(entry);
  // Tab đang chọn có thể không tồn tại ở từ này (vd: từ trước có "Thành ngữ", từ này không) -> về tab đầu có nội dung
  const fallbackTab = entry.meanings.length === 0 && entry.domains.length ? TAB_CHUYEN_NGANH.id : TAB_ANH_VIET.id;
  const tab = tabs.some((t) => t.id === activeTab) ? activeTab : fallbackTab;

  return (
    <div style={{ maxWidth: 680, margin: "0 auto", fontFamily: "'Inter', sans-serif" }}>
      {back}

      {/* Header từ */}
      <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap", marginBottom: 6 }}>
        <h1 style={{ color: "#ffffff", fontSize: 36, fontWeight: 900, margin: 0 }}>{entry.word}</h1>
        {entry.phonetic && <span style={{ color: "#a2acb3", fontSize: 18 }}>{entry.phonetic}</span>}
        {entry.cefr && <span title="Trình độ CEFR" style={levelChip}>{entry.cefr}</span>}
        {entry.academic && <span title="Từ vựng học thuật (NAWL)" style={{ ...levelChip, color: "#c4b5fd", borderColor: "rgba(196,181,253,0.4)", background: "rgba(196,181,253,0.08)" }}>Học thuật</span>}
        <button aria-label="Nghe giọng Anh-Anh" onClick={() => playAudio(entry.audio.uk, entry.word, "en-GB")} style={roundBtn}>🔊 UK</button>
        <button aria-label="Nghe giọng Anh-Mỹ" onClick={() => playAudio(entry.audio.us, entry.word, "en-US")} style={roundBtn}>🔊 US</button>
        <div style={{ marginLeft: "auto", display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button
          onClick={() => setShowSave(true)}
          style={{
            padding: "8px 16px", borderRadius: 10, cursor: "pointer", fontSize: 14, fontWeight: 600,
            background: "rgba(20,184,166,0.12)", border: "1px solid rgba(20,184,166,0.35)", color: "#5eead4",
          }}
        >
          {saved ? `✓ Đã lưu (${saved}) · Lưu thêm` : "💾 Lưu vào thư mục"}
        </button>
        <button onClick={learnNow} disabled={learning} title={`Lưu vào thư mục "${LOOKUP_FOLDER}" và học ngay`}
          style={{ padding: "8px 16px", borderRadius: 10, cursor: learning ? "wait" : "pointer", fontSize: 14, fontWeight: 700,
            background: "#14b8a6", border: "1px solid #14b8a6", color: "#042f2e", opacity: learning ? 0.7 : 1 }}>
          {learning ? "Đang mở…" : "📖 Học ngay"}
        </button>
        </div>
      </div>
      <p style={{ margin: "0 0 12px", fontSize: 12, color: "#a2acb3" }}>
        {result.source === "lexicon"
          ? "Từ điển Anh–Việt tích hợp"
          : result.source === "database" ? "Dữ liệu từ kho từ vựng đã lưu" : "Vừa tra từ điển trực tuyến và đã lưu vào kho từ vựng"}
        {extraLoading && <span style={{ marginLeft: 8, color: "#6b7680" }}>· đang tải phiên âm, ví dụ…</span>}
      </p>
      {(entry.redirectedFrom || entry.matchedFrom) && (
        <p role="note" style={{ margin: "0 0 12px", fontSize: 13, color: "#99f6e4" }}>
          {entry.redirectedFrom
            ? <>“{entry.redirectedFrom}” là dạng khác của <b>{entry.word}</b>.</>
            : <>Không có mục “{entry.matchedFrom}”, đang hiển thị dạng gốc <b>{entry.word}</b>.</>}
        </p>
      )}

      {/* Tabs */}
      <div style={{ display: "flex", gap: 4, borderBottom: "1px solid rgba(255,255,255,0.1)", overflowX: "auto" }}>
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            style={{
              padding: "12px 16px", background: "none", border: "none", cursor: "pointer", whiteSpace: "nowrap",
              borderBottom: tab === t.id ? "3px solid #14b8a6" : "3px solid transparent",
              color: tab === t.id ? "#ffffff" : "#a2acb3", fontSize: 14, fontWeight: 700,
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Chips loại từ */}
      <div style={{ padding: "16px 0 8px", display: "flex", gap: 8, flexWrap: "wrap" }}>
        {entry.meanings.map((m) => (
          <span key={m.pos} style={{ padding: "6px 14px", borderRadius: 20, border: "1.5px solid #14b8a6", color: "#5eead4", fontSize: 14, fontWeight: 600 }}>
            {m.posLabel} <span style={{ opacity: 0.6, fontWeight: 400 }}>({m.pos})</span>
          </span>
        ))}
      </div>

      <div style={{ paddingTop: 8 }}>
        {tab === "anh-viet" && entry.meanings.length === 0 && (
          <p style={{ color: "#a2acb3" }}>Từ này chỉ có nghĩa chuyên ngành trong từ điển.</p>
        )}
        {tab === "anh-viet" && entry.meanings.map((m) => (
          <div key={m.pos} style={{ marginBottom: 24 }}>
            <p style={{ color: "#ffffff", fontSize: 20, fontWeight: 800, margin: "0 0 12px" }}>
              {m.posLabel}
              {m.note && <span style={{ color: "#a2acb3", fontSize: 13, fontWeight: 500, marginLeft: 10 }}>{m.note}</span>}
            </p>
            {m.definitions.map((d, i) => (
              <div key={i} style={{ marginBottom: 14 }}>
                {(d.vi || tr.vi(d.en))
                  ? <>
                      <p style={{ color: "#2dd4bf", fontSize: 15.5, margin: "0 0 2px" }}>✧ {d.vi || tr.vi(d.en)}</p>
                      {!d.vi && <p style={{ color: "#848f97", fontSize: 13, margin: "0 0 4px 16px" }}>{d.en}</p>}
                    </>
                  : <p style={{ color: "#a2acb3", fontSize: 14.5, margin: "0 0 4px", fontStyle: "italic" }}>✧ {d.en}{" "}
                      <span style={{ fontSize: 12 }}>
                        {tr.status === "loading" ? "(đang dịch…)" : (
                          <>(chưa dịch · <button type="button" onClick={tr.retry} style={{ border: "none", background: "none", padding: 0, color: "#5eead4", cursor: "pointer", fontSize: 12, textDecoration: "underline" }}>dịch lại</button>)</>
                        )}
                      </span>
                    </p>}
                {d.examples.map((ex, k) => (
                  <div key={k} style={{ marginLeft: 20, marginBottom: 4 }}>
                    <ExampleText text={ex.en} word={entry.word} />
                    {(ex.vi || tr.vi(ex.en)) && <p style={{ color: "#a2acb3", fontSize: 13, margin: 0 }}>{ex.vi || tr.vi(ex.en)}</p>}
                  </div>
                ))}
              </div>
            ))}
            {m.extraExamples.length > 0 && (
              <div style={{ marginTop: 6 }}>
                <p style={sectionLabel}>Ví dụ</p>
                {m.extraExamples.map((ex) => (
                  <div key={ex.en} style={{ marginLeft: 20, marginBottom: 8 }}>
                    <ExampleText text={ex.en} word={entry.word} />
                    {(ex.vi || tr.vi(ex.en)) && <p style={{ color: "#a2acb3", fontSize: 13, margin: 0 }}>{ex.vi || tr.vi(ex.en)}</p>}
                  </div>
                ))}
              </div>
            )}
            {m.synonyms.length > 0 && (
              <p style={{ margin: "8px 0 0", fontSize: 13.5, color: "#a2acb3" }}>
                <span style={{ color: "#a3bd6a", fontWeight: 700, marginRight: 8 }}>Đồng nghĩa:</span>
                {m.synonyms.slice(0, 6).map((w, k) => (
                  <span key={w}>{k > 0 && ", "}<Link to={`/app/dictionary/${encodeURIComponent(w)}`} style={{ color: "#e9edef" }}>{w}</Link></span>
                ))}
              </p>
            )}
          </div>
        ))}

        {tab === "anh-viet" && entry.cardExamples.length > 0 && (
          <div style={{ marginBottom: 24, padding: "14px 16px", borderRadius: 12, background: "rgba(20,184,166,0.06)", border: "1px solid rgba(20,184,166,0.18)" }}>
            <p style={{ ...sectionLabel, marginLeft: 0 }}>Câu ví dụ trong thẻ học</p>
            {entry.cardExamples.map((ex) => (
              <div key={ex.en} style={{ marginBottom: 6 }}>
                <ExampleText text={ex.en} word={entry.word} color="#e9edef" size={14.5} />
                {ex.vi && <p style={{ color: "#a2acb3", fontSize: 13, margin: 0 }}>{ex.vi}</p>}
              </div>
            ))}
          </div>
        )}

        {tab === "anh-anh" && entry.english.map((m) => (
          <div key={m.pos} style={{ marginBottom: 20 }}>
            <p style={{ color: "#ffffff", fontSize: 18, fontWeight: 800, margin: "0 0 8px" }}>{m.pos}</p>
            {m.definitions.map((d, i) => (
              <div key={i} style={{ margin: "0 0 10px" }}>
                <p style={{ color: "#e9edef", fontSize: 15, margin: 0, lineHeight: 1.6 }}>{i + 1}. {d.en}</p>
                {d.example && <div style={{ margin: "2px 0 0 18px", fontStyle: "italic" }}><ExampleText text={d.example} word={entry.word} size={13.5} /></div>}
              </div>
            ))}
          </div>
        ))}

        {tab === "dong-nghia" && (
          synGroups(entry).length === 0
            ? <p style={{ color: "#a2acb3" }}>Từ điển chưa có từ đồng nghĩa / trái nghĩa cho từ này.</p>
            : synGroups(entry).map((m) => (
              <div key={m.pos} style={{ marginBottom: 22 }}>
                <p style={{ color: "#ffffff", fontSize: 18, fontWeight: 800, margin: "0 0 10px" }}>{m.posLabel}</p>
                {[["Đồng nghĩa", m.synonyms, "#a3bd6a"], ["Trái nghĩa", m.antonyms, "#f87171"]].map(([label, list, color]) => list.length > 0 && (
                  <div key={label} style={{ marginBottom: 10 }}>
                    <span style={{ color, fontWeight: 700, fontSize: 13, marginRight: 10 }}>{label}:</span>
                    {list.map((w) => (
                      <Link key={w} to={`/app/dictionary/${encodeURIComponent(w)}`}
                        style={{ display: "inline-block", margin: "0 8px 6px 0", padding: "3px 12px", borderRadius: 14, fontSize: 13.5, color: "#e9edef", textDecoration: "none", background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)" }}>
                        {w}
                      </Link>
                    ))}
                  </div>
                ))}
              </div>
            ))
        )}
      </div>

      {tab === "thanh-ngu" && (
        <div style={{ paddingTop: 8 }}>
          {entry.idioms.map((idiom) => (
            <div key={idiom.phrase} style={{ marginBottom: 18 }}>
              <p style={{ color: "#ffffff", fontSize: 16, fontWeight: 800, margin: "0 0 6px" }}>{idiom.phrase}</p>
              {idiom.meanings.map((m, i) => (
                <div key={i} style={{ marginBottom: 6 }}>
                  <p style={{ color: "#2dd4bf", fontSize: 15, margin: "0 0 2px" }}>✧ {m.vi}</p>
                  {(m.examples || []).map((ex, k) => (
                    <p key={k} style={{ color: "#a2acb3", fontSize: 13, margin: "0 0 2px 20px" }}>{ex.en}{ex.vi ? ` — ${ex.vi}` : ""}</p>
                  ))}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {tab === "chuyen-nganh" && (
        <div style={{ paddingTop: 8 }}>
          {entry.domains.map((d, i) => (
            <div key={`${d.field}-${d.sub || ""}-${i}`} style={{ marginBottom: 16 }}>
              <p style={{ color: "#ffffff", fontSize: 15, fontWeight: 800, margin: "0 0 6px", textTransform: "capitalize" }}>
                {d.field}{d.sub ? ` · ${d.sub}` : ""}
              </p>
              {d.meanings.map((m) => (
                <p key={m} style={{ color: "#e9edef", fontSize: 14.5, margin: "0 0 4px", lineHeight: 1.55 }}>• {m}</p>
              ))}
            </div>
          ))}
        </div>
      )}

      {showSave && (
        <SaveModal wordOrText={entry.word} folders={folders} onSave={handleSave} onClose={() => setShowSave(false)} onCreate={handleCreate} />
      )}

      {toast && (
        <div role="status" style={{
          position: "fixed", bottom: 24, left: "50%", transform: "translateX(-50%)", padding: "12px 24px", borderRadius: 12,
          background: "rgba(134,162,77,0.15)", border: "1px solid rgba(134,162,77,0.4)", color: "#86a24d", fontSize: 14, fontWeight: 600,
          boxShadow: "0 8px 24px rgba(134,162,77,0.25)", zIndex: 2000,
        }}>
          ✅ {toast}
        </div>
      )}

      <style>{`
        @keyframes overlayIn { from { opacity:0; } to { opacity:1; } }
        @keyframes modalIn { from { opacity:0; transform: scale(0.93) translateY(20px); } to { opacity:1; transform: scale(1) translateY(0); } }
      `}</style>
    </div>
  );
}
