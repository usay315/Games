// ふりがなの書き方 {漢字|かな} を扱う。画面に出すときは ui/dom.js の ruby が HTML にする
const WITH_KANA = /\{([^|{}]+)\|([^{}]+)\}/g;
const NEEDS_NO_KANA = /^[ァ-ヶー・ぁ-んA-Za-z. ]+$/;

// 名前にふりがなを付ける。例：大阪 → {大阪|おおさか}。かなと英字だけの名前はそのまま返す
export const withKana = (name, kana) => (NEEDS_NO_KANA.test(name) ? name : `{${name}|${kana}}`);

// ふりがなを除いて、漢字だけにする
export const withoutKana = (text) => String(text).replace(WITH_KANA, '$1');

// 漢字の代わりに、ふりがなのほうを残す
export const kanaOnly = (text) => String(text).replace(WITH_KANA, '$2');

// ふりがなを HTML の <ruby> にする
export const kanaToRuby = (text) => String(text).replace(WITH_KANA, '<ruby>$1<rt>$2</rt></ruby>');
