// 読み上げ：この端末に入っている声（speechSynthesis）で文を読む。はじめは「なし」。ネットには何も送らない
import { settings } from '../save/profile.js';
const Y = () => globalThis.speechSynthesis;
export const VOICE = [
  ['off', 'なし'],
  ['slow', 'ゆっくり'],
  ['on', 'ふつう'],
];
export const canSpeak = () => !!(Y() && globalThis.SpeechSynthesisUtterance);
const RATE = { slow: 0.8, on: 1.1 };
// 画面の文→声に出す文：ふりがなのところはかな・絵文字と記号は読まない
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
  // 読むのにかかるだいたいの時間（ミリ秒）をかえす。読まないときは 0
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
