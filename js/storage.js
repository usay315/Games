// この端末への保存（localStorage）。プライベートブラウズなどで保存できないときも、エラーにせずに遊べるようにする
//
// 保存している項目。キーを変えると、遊んでいる人の記録が読めなくなる
//   tennis.record        勝ち数、コイン、なかま、ギア、マイせんしゅなど（js/game/profile.js）
//   tennis.unlockAll     「ぜんぶ かいほう」が ON か（js/game/profile.js）
//   tennis.sel           選んでいる自分と CPU のキャラ（js/game/selection.js）
//   tennis.level         CPU の強さ（js/game/selection.js、js/ui/char-select.js）
//   tennis.hand          キャラごとの利き手（js/game/hands.js）
//   tennis.stage         コートと天気（js/ui/stage-select.js）
//   tennis.festa         おまつりルールが ON か（js/game/happening.js）
//   tennis.coach         コーチが ON か（js/game/state.js、js/ui/settings-screen.js）
//   tennis.volume        音量（js/sound.js）
//   tennis.quality       選んだ画質（js/post.js）
//   tennis.qualityAuto   画質が「自動」のときに、下げた先の画質（js/post.js）
//   tennis.qualityAutoV  qualityAuto を保存したときのゲームの版。版が変わったら捨てる（js/post.js）
//   tennis.postBroken    画面が黒くなり、この端末では使えないと判断した画質（js/post.js）
//   tennis.tower         タワーの進み具合（js/ui/tower-screen.js）
//   tennis.trophySeen    ずかんで見たトロフィー（js/ui/rewards.js）
//   tennis.comboSeen     ずかんで見た合体ワザ（js/ui/rewards.js）
//   tennis.seen          もう出さない初回の説明（js/ui/hints.js）
//   tennis.hintN         初回の説明を出した回数（js/ui/hints.js）
//   tennis.tutAsked      「はじめての練習」をすすめたか（js/ui/title-screen.js）
//   tennis.notes         ひみつノートのページ（js/notes.js）
//   tennis.news          ミラクル新聞の記事と写真（js/newspaper.js）
// タブを閉じると消える sessionStorage には、tennis.update（読みこみなおした版。js/ui/update-check.js）がある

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

// 保存がないときと、壊れていて読めないときは fallback を返す
export function readJSON(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
}

// 配列で保存した項目を読む。配列でなければ空の配列を返す
export function readList(key) {
  const list = readJSON(key, []);
  return Array.isArray(list) ? list : [];
}

export function writeJSON(key, value) {
  writeText(key, JSON.stringify(value));
}
