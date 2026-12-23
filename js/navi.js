// ④ ロボマルの ふきだし：画面の 左（点数板の 下）から 顔を 出して、1行の ひとこと
//   navi.say(text, { mood, delay }) … text の {ロボ}・{ロボね} は、話す人の 語尾に かわる（CONFIG.navi.ending）
//     ロボマル：「…ロボ！」。ロボマルが 試合に 出ているときは、ハル（いなければ ユウ）が かわりに 話す
//   mood：顔の 表情（ロボマルの 画面の 顔。normal・happy・surprised・sad・focus）
//   コーチ OFF のとき 出さないのは 呼ぶ側（main.js）で きめる。けっかの ひとことは いつも 出す
//   voice：ロボマルの 声（sfx.navi。ナイス・チャンス・きをつける・けっか など 11本）。ない ことば・ハルの ときは 電子音
//   hold：出しておく 秒（なし ＝ CONFIG.navi.hold。Infinity ＝ つぎの ひとことまで ずっと）。quiet：音を 鳴らさない（はじめての れんしゅうで やることを 出しなおす）
import { CONFIG } from './config.js';
import { drawScreenFace } from './avatar.js';

// ロボマルの 顔（まるい ヘルメット・青い 耳・こい色の 画面）を canvas に かく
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
  // 画面の 顔（avatar.js と 同じ かき方。320×200 の 大きさで かいて ちぢめる）
  const k = (S * 0.62) / 300;
  g.save();
  g.translate(c - 160 * k, c - 100 * k + S * 0.06);
  g.scale(k, k);
  drawScreenFace(g, 320, 200, st);
  g.restore();
}

// ロボマルの 顔の 絵（ミラクル新聞の「記者」）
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
  const S = { who: N.who, t: 0, wait: 0, next: null, blinkT: 2, mood: 'normal' };

  // だれが 話すか：ロボマルが 試合に 出ていれば、出ていない かわりの 人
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

  // 点数板の 下に 置く（点数板が ないとき＝れんしゅう は、試合と 同じくらいの 高さ。上の まん中の「ひっさつチャンス！」と かさならない）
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
    // delay 秒 まってから 出す（点の 大きな 文字と かさならないように）。新しい ひとことが 来たら、前のは やめて 入れかえ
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
    get showing() {
      return S.t > 0 || S.wait > 0;
    }, // まって いる ひとことも 出ている ことに する
    // dt：ほんとうの 時間（スローでも 同じ 速さで 消える）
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
    // 顔を ほかの 場所（けっかの 画面）でも 使う：いまの 話す人の 顔の 絵（canvas か img）を 作って かえす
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
