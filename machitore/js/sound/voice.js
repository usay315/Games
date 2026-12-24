// 読み上げ。端末に入っている声（speechSynthesis）で、画面の文を読む。文を端末の外には送らない
import { settings } from '../save/settings.js';

// 設定の画面での選択肢。[設定の値, 画面での名前]
export const VOICE = [
  ['off', 'なし'],
  ['slow', 'ゆっくり'],
  ['on', 'ふつう'],
];
const RATE_OF_MODE = { slow: 0.8, on: 1.1 };
const MAX_LENGTH = 160;

const synthesizer = () => globalThis.speechSynthesis;
export const canSpeak = () => !!(synthesizer() && globalThis.SpeechSynthesisUtterance);

// 絵文字と、読むと変になる記号。国旗は2文字の組、結合子（u200d）と異体字の選択（ufe0f）は絵文字の一部
const UNSPOKEN = /\p{Extended_Pictographic}|[\u{1f1e6}-\u{1f1ff}]|\ufe0f|\u200d|[▶◀◎⭐①②③④]/gu;

// 画面の HTML を、声に出す文にする。読みがなの付いた漢字は、かなのほうを読む
export const toSpeechText = (html) =>
  String(html ?? '')
    .replace(/\{([^|{}]+)\|([^{}]+)\}/g, '$2')
    .replace(/<ruby>[^<]*<rt>([^<]*)<\/rt><\/ruby>/g, '$1')
    // 文の区切りになるタグは読点に、ほかのタグは消す
    .replace(/<(br|\/p|\/h2|\/div|\/small|\/b)[^>]*>/g, '、')
    .replace(/<[^>]+>/g, '')
    .replace(UNSPOKEN, '')
    .replace(/[＋+]/g, ' ')
    .replace(/[「」『』]/g, ' ')
    .replace(/[／/]/g, 'の うち ')
    .replace(/＝/g, 'は ')
    // 単語の間の空白で声が切れないようにする
    .replace(/([ぁ-んァ-ヶ]) (?=[ぁ-んァ-ヶ一-龠])/g, '$1')
    .replace(/(\s*、\s*)+/g, '、')
    .replace(/、(?=[。！？])/g, '')
    .replace(/^、|、$/g, '')
    .trim()
    .slice(0, MAX_LENGTH);

export function hush() {
  try {
    synthesizer()?.cancel();
  } catch {
    // 声が使えない端末では、止める物もない
  }
}

// 読み始めて、読み終わるまでのおよその時間（ミリ秒）を返す。読まないときは 0
export function speak(html, mode = settings().voice) {
  const rate = RATE_OF_MODE[mode];
  if (!rate || !canSpeak()) return 0;
  const text = toSpeechText(html);
  if (!text) return 0;
  try {
    hush();
    const utterance = new SpeechSynthesisUtterance(text);
    const voices = synthesizer()
      .getVoices()
      .filter((voice) => /^ja/i.test(voice.lang));
    utterance.lang = 'ja-JP';
    utterance.rate = rate;
    utterance.pitch = 1.1;
    if (voices.length) utterance.voice = voices.find((voice) => voice.localService) || voices[0];
    synthesizer().speak(utterance);
  } catch {
    return 0;
  }
  return 400 + (text.length * 150) / rate;
}
