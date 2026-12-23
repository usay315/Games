// 読み上げ：この 端末に 入って いる 声（speechSynthesis）で 文を 読む。はじめは「なし」。ネットには 何も 送らない
import { settings } from '../save/profile.js';
const Y = () => globalThis.speechSynthesis;
export const VOICE = [
  ['off', 'なし'],
  ['slow', 'ゆっくり'],
  ['on', 'ふつう'],
];
export const canSpeak = () => !!(Y() && globalThis.SpeechSynthesisUtterance);
const RATE = { slow: 0.8, on: 1.1 };
// 画面の 文 → 声に 出す 文：ふりがなの ところは かな・絵文字と 記号は 読まない
export const speech = (html) =>
  String(html ?? '')
    .replace(/\{([^|{}]+)\|([^{}]+)\}/g, '$2')
    .replace(/<ruby>[^<]*<rt>([^<]*)<\/rt><\/ruby>/g, '$1')
    .replace(/<(br|\/p|\/h2|\/div|\/small|\/b)[^>]*>/g, '、')
    .replace(/<[^>]+>/g, '')
    .replace(/[\p{Extended_Pictographic}\u{1f1e6}-\u{1f1ff}\ufe0f\u200d▶◀◎⭐①②③④]/gu, '')
    .replace(/[＋+]/g, ' ')
    .replace(/[「」『』]/g, ' ')
    .replace(/[／/]/g, 'の うち ')
    .replace(/＝/g, 'は ')
    .replace(/([ぁ-んァ-ヶ]) (?=[ぁ-んァ-ヶ一-龠])/g, '$1')
    .replace(/(\s*、\s*)+/g, '、')
    .replace(/、(?=[。！？])/g, '')
    .replace(/^、|、$/g, '')
    .trim()
    .slice(0, 160);
export const hush = () => {
  try {
    Y()?.cancel();
  } catch {}
};
export function speak(html, mode = settings().voice) {
  // 読むのに かかる だいたいの 時間（ミリ秒）を かえす。読まない ときは 0
  if (!RATE[mode] || !canSpeak()) return 0;
  const t = speech(html);
  if (!t) return 0;
  try {
    hush();
    const u = new SpeechSynthesisUtterance(t);
    const v = Y()
      .getVoices()
      .filter((x) => /^ja/i.test(x.lang));
    u.lang = 'ja-JP';
    u.rate = RATE[mode];
    u.pitch = 1.1;
    if (v.length) u.voice = v.find((x) => x.localService) || v[0];
    Y().speak(u);
  } catch {
    return 0;
  }
  return 400 + (t.length * 150) / RATE[mode];
}
