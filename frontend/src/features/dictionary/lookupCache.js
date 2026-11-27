// Bộ nhớ tạm kết quả tra từ trong phiên: mở lại / quay lại một từ thì hiện ngay, đồng thời vẫn tải bản mới ở nền.
// Tải trước (prefetch) khi rê chuột vào gợi ý: gọi API với prefetch=1 để backend KHÔNG ghi lịch sử tra.
import { dictionaryApi } from '../../api/client';

const MAX = 120;
const lookups = new Map();    // từ -> phản hồi thô của /lookup
const extras = new Map();     // từ -> phản hồi thô của /extra
const inflight = new Map();   // khóa yêu cầu -> Promise (không gọi trùng)

export const keyOf = (word) => String(word || '').trim().toLowerCase();

function remember(map, key, value) {
  map.delete(key);
  map.set(key, value);
  if (map.size > MAX) map.delete(map.keys().next().value);   // bỏ mục cũ nhất
}

function once(id, make) {
  if (inflight.has(id)) return inflight.get(id);
  const p = make().finally(() => inflight.delete(id));
  inflight.set(id, p);
  return p;
}

export const getCachedLookup = (word) => lookups.get(keyOf(word));
export const getCachedExtra = (word) => extras.get(keyOf(word));

export function fetchLookup(word, { prefetch = false } = {}) {
  const key = keyOf(word);
  return once(`l:${key}:${prefetch ? 'p' : 'r'}`, () => dictionaryApi.lookup(word, { prefetch })
    .then((res) => { remember(lookups, key, res); return res; }));
}

export function fetchExtra(word) {
  const key = keyOf(word);
  return once(`e:${key}`, () => dictionaryApi.extra(word).then((res) => { remember(extras, key, res); return res; }));
}

/** Tải sẵn nghĩa + phần bổ sung (bỏ qua nếu đã có). Lỗi thì im lặng: khi mở trang sẽ tải lại bình thường. */
export function prefetchWord(word) {
  const key = keyOf(word);
  if (!key) return;
  if (!lookups.has(key)) fetchLookup(word, { prefetch: true }).then((res) => fetchExtraFor(res)).catch(() => {});
  else fetchExtraFor(lookups.get(key));
}

function fetchExtraFor(res) {
  const w = res?.entry?.word;
  if (w && !extras.has(keyOf(w))) fetchExtra(w).catch(() => {});
}

/** Sửa mục trong bộ nhớ (vd. vừa lưu vào thư mục) để lần mở lại không hiện trạng thái cũ. */
export function patchCachedLookup(word, patch) {
  const key = keyOf(word);
  const cur = lookups.get(key);
  if (cur) lookups.set(key, { ...cur, ...patch(cur) });
}
