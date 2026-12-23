// ロボマルの吹き出し。画面の左、点数板の下から顔を出して、短いひとことを話す
//
// 文の中の {ロボ} と {ロボね} は、話す人の語尾に置きかえる（CONFIG.navi.ending）。
// ロボマルが試合に出ているときは、CONFIG.navi.alt のキャラが代わりに話す。
// コーチが OFF のときに出すかどうかは、呼ぶ側で決める（js/ui/navigator.js の coachSay）。
import { CONFIG } from './config.js';
import { drawScreenFace } from './avatar.js';

// ロボマルの顔を canvas に描く。st は js/avatar/face-texture.js の drawScreenFace に渡す表情
function drawRobo(cv, st) {
  const g = cv.getContext('2d');
  const S = cv.width;
  const c = S / 2;
  g.clearRect(0, 0, S, S);
  g.lineWidth = S * 0.04;
  g.strokeStyle = '#1d2a3a';
  g.fillStyle = '#3a9bff'; // 耳
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(c + s * S * 0.42, c + S * 0.04, S * 0.08, S * 0.15, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
  g.fillStyle = '#eef3f8'; // ヘルメット
  g.beginPath();
  g.arc(c, c + S * 0.03, S * 0.4, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.fillStyle = '#3a9bff'; // アンテナ
  g.beginPath();
  g.moveTo(c, c - S * 0.37);
  g.lineTo(c, c - S * 0.45);
  g.stroke();
  g.beginPath();
  g.arc(c, c - S * 0.46, S * 0.05, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  // 顔の画面。drawScreenFace は 320×200 の大きさで描くので、縮めて重ねる
  const k = (S * 0.62) / 300;
  g.save();
  g.translate(c - 160 * k, c - 100 * k + S * 0.06);
  g.scale(k, k);
  drawScreenFace(g, 320, 200, st);
  g.restore();
}

// ロボマルの顔の絵。ミラクル新聞の記者に使う
export function roboFace(mood = 'happy', px = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = px;
  drawRobo(c, { expr: mood, blink: false, eye: '#5ff0ff' });
  return c;
}

export function createNavi({ el, sfx, portraits }) {
  const N = CONFIG.navi;
  const face = el.querySelector('.face');
  const say = el.querySelector('.say');
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const img = document.createElement('img');
  img.alt = '';
  const st = { expr: 'normal', blink: false, eye: '#5ff0ff' };
  // t は表示の残り秒、wait は出すまでの残り秒、next は待っているひとこと
  const S = { who: N.who, t: 0, wait: 0, next: null, blinkT: 2, mood: 'normal' };

  // 話す人を決める。keys は試合に出ているキャラで、ロボマルがいれば、出ていないキャラに代わる
  function setCast(keys = []) {
    const who = keys.includes(N.who) ? N.alt.find((k) => !keys.includes(k)) || N.alt[0] : N.who;
    S.who = who;
    face.innerHTML = '';
    if (who === N.who) {
      face.append(cv);
      paint();
    } else {
      img.src = portraits[who]?.face || '';
      face.append(img);
    }
    el.classList.toggle('robo', who === N.who);
  }
  const fmt = (text) => {
    const e = N.ending[S.who] || N.ending.other;
    return text.replace(/\{ロボね\}/g, e[1]).replace(/\{ロボ\}/g, e[0]);
  };
  function paint() {
    if (S.who === N.who) {
      st.expr = S.mood;
      drawRobo(cv, st);
    }
  }

  // 点数板のすぐ下に置く。点数板がない練習では、試合と同じくらいの高さにする。
  // 画面の上の中央に出る「ひっさつチャンス！」と重ならないようにするため
  function place() {
    const b = document.getElementById('board')?.getBoundingClientRect();
    el.style.top = `${b && b.height > 0 ? b.bottom + 10 : Math.max(10, b?.top || 10) + 140}px`;
  }

  function show(text, mood, voice, hold, quiet) {
    S.mood = mood || 'normal';
    paint();
    say.textContent = fmt(text);
    place();
    el.className = el.className.replace(/\bshow\b/g, '').trim();
    void el.offsetWidth;
    el.classList.add('show');
    S.t = hold ?? N.hold;
    if (sfx.navi && !quiet) sfx.navi(S.who === N.who ? 'robo' : 'kid', S.mood, voice);
  }

  return {
    setCast,
    fmt,
    get who() {
      return S.who;
    },
    // ひとことを出す。新しいひとことが来たら、前のものと入れかえる
    //   mood   表情（normal、happy、surprised、sad、focus）
    //   delay  出すまでの秒。得点の大きな文字と重ならないように遅らせる
    //   voice  ロボマルの声の名前（js/sound.js の navi）。声がないときや、代わりのキャラのときは電子音
    //   hold   出しておく秒。null なら CONFIG.navi.hold、Infinity なら次のひとことまで
    //   quiet  音を鳴らさない
    say(text, { mood = 'normal', delay = 0, voice = null, hold = null, quiet = false } = {}) {
      if (delay > 0) {
        S.next = [text, mood, voice, hold, quiet];
        S.wait = delay;
        return;
      }
      S.next = null;
      S.wait = 0;
      show(text, mood, voice, hold, quiet);
    },
    hide() {
      S.t = 0;
      S.next = null;
      S.wait = 0;
      el.classList.remove('show');
    },
    // 出すのを待っている間も true
    get showing() {
      return S.t > 0 || S.wait > 0;
    },
    // dt は実際の経過時間。スローモーションの間も同じ速さで消える
    update(dt) {
      if (S.wait > 0 && (S.wait -= dt) <= 0 && S.next) {
        const a = S.next;
        S.next = null;
        show(...a);
      }
      if (S.t > 0 && (S.t -= dt) <= 0) el.classList.remove('show');
      if (S.t > 0 && S.who === N.who) {
        // まばたき
        S.blinkT -= dt;
        const b = S.blinkT < 0.12;
        if (b !== st.blink) {
          st.blink = b;
          paint();
        }
        if (S.blinkT < 0) S.blinkT = 2 + Math.random() * 2;
      }
    },
    // 今話す人の顔の絵（canvas か img）を作って返す。試合結果など、ほかの画面で使う
    faceFor(mood = 'happy') {
      if (S.who !== N.who) {
        const i = document.createElement('img');
        i.alt = '';
        i.src = portraits[S.who]?.face || '';
        return i;
      }
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      drawRobo(c, { expr: mood, blink: false, eye: st.eye });
      return c;
    },
  };
}
