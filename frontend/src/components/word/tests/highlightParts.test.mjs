import { test } from 'node:test';
import assert from 'node:assert/strict';
import { highlightParts } from '../highlightParts.js';

const hits = (t, w) => highlightParts(t, w).filter((p) => p.hit).map((p) => p.text);

test('tô từ, không phân biệt hoa/thường, bắt dạng biến đổi', () => {
  assert.deepEqual(hits('The cloud is dark. Clouds move.', 'cloud'), ['cloud', 'Clouds']);
  assert.deepEqual(hits('She studied and studies hard.', 'study'), ['studied', 'studies']);
  assert.deepEqual(hits('We are making a cake.', 'make'), ['making']);
});
test('không tô từ nằm trong từ khác', () => {
  assert.deepEqual(hits('Interfaces and surfaces.', 'face'), []);
});
test('ghép lại đúng nguyên câu; ký tự đặc biệt không làm hỏng regex', () => {
  const t = 'C++ (a.k.a) is fun';
  assert.equal(highlightParts(t, 'a.k.a').map((p) => p.text).join(''), t);
  assert.deepEqual(highlightParts('', 'x'), [{ text: '', hit: false }]);
});
