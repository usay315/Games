// この端末に おぼえる もの：ずかん（行った まち・買った お店）・クイズの せいせき・まちがえた 問題・つづき
const K = 'machitore.', get = (k, d) => { try { return JSON.parse(localStorage.getItem(K + k)) ?? d; } catch { return d; } }, set = (k, v) => { try { localStorage.setItem(K + k, JSON.stringify(v)); } catch {} };
export const store = { get, set, del: (k) => { try { localStorage.removeItem(K + k); } catch {} } };
export const zukan = () => ({ towns: {}, shops: {}, wins: 0, plays: 0, ...get('zukan', {}) });
export function addTown(map, id) { const z = zukan(); const k = `${map}:${id}`; const first = !z.towns[k]; z.towns[k] = (z.towns[k] || 0) + 1; set('zukan', z); return first; }
export function addShop(map, id) { const z = zukan(); z.shops[`${map}:${id}`] = 1; set('zukan', z); }
export function addPlay(win) { const z = zukan(); z.plays++; if (win) z.wins++; set('zukan', z); }
// クイズ：まちがえたら 覚えておき、2回 つづけて せいかいしたら 卒業（間を あけて もう一度 出す）
export const quizLog = () => ({ ok: 0, ng: 0, kinds: {}, weak: {}, ...get('quiz', {}) });
export function addQuiz(map, lv, q, ok) {
  const z = quizLog(), w = ((z.weak[`${map}${lv}`] ||= {})); ok ? z.ok++ : z.ng++; const k = (z.kinds[q.kind] ||= [0, 0]); k[ok ? 0 : 1]++;
  if (!ok) w[q.key] = 0; else if (q.key in w && ++w[q.key] >= 2) delete w[q.key];
  const ks = Object.keys(w); if (ks.length > 60) delete w[ks[0]]; set('quiz', z);
}
export const weakOf = (map, lv) => Object.keys(quizLog().weak[`${map}${lv}`] || {});
export const saved = () => { const s = get('save', null); return s && s.v === 1 && s.phase !== 'over' ? s : null; };
export const settings = () => ({ cpuSpeed: 2, guide: false, ...get('settings', {}) });
export const setSetting = (k, v) => set('settings', { ...settings(), [k]: v });
