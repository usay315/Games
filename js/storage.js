// この端末への保存（localStorage）。プライベートブラウズなどで使えないときも、エラーにせずに遊べるようにする
//
// 保存しているもの（キーの名前は変えない。変えると、これまでの記録が読めなくなる）
//   tennis.record      勝ち数・コイン・なかま・ギア・マイせんしゅ（js/game/profile.js）
//   tennis.tower       タワーの進み具合（js/ui/tower-screen.js）
//   tennis.sel         前にえらんだキャラ
//   tennis.level       CPU の強さ
//   tennis.hand        キャラごとの利き手
//   tennis.stage       コートと天気
//   tennis.festa       おまつりルールの ON/OFF
//   tennis.coach       コーチの ON/OFF
//   tennis.volume      音量（js/sound.js）
//   tennis.quality     画質（js/post.js）
//   tennis.unlockAll   「ぜんぶ かいほう」
//   tennis.seen        一度見せた説明。回数は tennis.hintN
//   tennis.tutAsked    「はじめての練習」をすすめたか
//   tennis.notes       ひみつノート（js/notes.js）
//   tennis.news        ミラクル新聞（js/newspaper.js）
//   tennis.trophySeen  見たトロフィー。合体ワザは tennis.comboSeen

export function readText(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeText(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 保存できなくても遊べる
  }
}

export function removeItem(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // 保存できなくても遊べる
  }
}

// 保存がない・壊れているときは fallback を返す
export function readJSON(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
}

// 配列を保存しているとき用
export function readList(key) {
  const list = readJSON(key, []);
  return Array.isArray(list) ? list : [];
}

export function writeJSON(key, value) {
  writeText(key, JSON.stringify(value));
}
