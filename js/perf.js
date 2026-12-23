// 重さを はかる（docs/quality-up.md の VS-0）
// ・?perf=1：画面の 上に、fps・1コマの 時間（ふつう・おそい ほう 5%・1%）・長い コマ・JS の 時間・描く 回数・三角形・GPU の 絵の 量・がしつ を 出す
//   「コピー」で 数字を 写せる（iPad で 写して 送ってもらう）。場面（試合・タイトル・メニュー…）ごとに 分けて 数える
// ・?bench=1：おなじ 試合を 自動で 回して はかる（main.js が ユウ × ガク・ハードコート・晴れで 始めて、じぶんも 自動で 打つ）
//   はじめの warmup 秒は 数えない。そのあと seconds 秒 はかって、けっかを 大きく 出す
// ・WebGL の 呼び出しを 横で 数えるので、?perf=1・?bench=1 の ときだけ 動く（ふだんは 何も しない）
// ・main.js より 先に 読む（描き係を 作る 前に 数える 用意を する）
import { query } from './url-params.js';

export const BENCH = query.get('bench') === '1';
export const PERF = BENCH || query.get('perf') === '1';
export const BENCH_OPT = {
  warmup: 3,
  seconds: Math.max(5, Math.min(120, Number(query.get('secs')) || 30)), // はかる 秒数（?secs=60 で かえられる）
  me: 'yu',
  cpu: 'gaku',
  court: 'hard',
  weather: 'sunny',
  format: 'set1',
};
// 動きの 確かめ用（VS-2）：?bench=1&me=ghost&cpu=dragon で キャラを かえられる（重さを くらべる ときは かえない）
const KEY_RE = /^[a-z_]{2,12}$/;
for (const k of ['me', 'cpu']) if (KEY_RE.test(query.get(k) || '')) BENCH_OPT[k] = query.get(k);
// コートの 見え方の 確かめ用（VS-1d）：?bench=1&court=beach&weather=sunset
for (const k of ['court', 'weather']) if (KEY_RE.test(query.get(k) || '')) BENCH_OPT[k] = query.get(k);
const LONG = 50; // これより 長い コマを「長い コマ」と 数える（ms）
const VER = (() => {
  try {
    return new URL(import.meta.url).searchParams.get('v') || '?';
  } catch {
    return '?';
  }
})();

// ---------- WebGL の 呼び出しを 数える（描く 回数・三角形・GPU の 絵の 量）----------
const gl = { draws: 0, tris: 0, texBytes: 0, rbBytes: 0, peak: 0 };
// 縮めた 絵（KTX2 から：VS-1b）の 1画素の バイト数。BC7・DXT5・ETC2 の すける 絵・ASTC 4x4 は 1、DXT1・ETC2・ETC1 は 0.5、PVRTC 2bpp は 0.25
const BPP_C = {
  0x8e8c: 1,
  0x8e8d: 1,
  0x83f0: 0.5,
  0x83f1: 0.5,
  0x83f2: 1,
  0x83f3: 1,
  0x8c4c: 0.5,
  0x8c4d: 0.5,
  0x8c4e: 1,
  0x8c4f: 1,
  0x9274: 0.5,
  0x9275: 0.5,
  0x9276: 0.5,
  0x9277: 0.5,
  0x9278: 1,
  0x9279: 1,
  0x8d64: 0.5,
  0x93b0: 1,
  0x93d0: 1,
  0x8c00: 0.5,
  0x8c02: 0.5,
  0x8c01: 0.25,
  0x8c03: 0.25,
};
const BPP = {
  ...BPP_C,
  0x8058: 4,
  0x8c43: 4,
  0x881a: 8,
  0x8814: 16,
  0x8d62: 2,
  0x8051: 3,
  0x8c41: 3,
  0x8229: 1,
  0x822b: 2,
  0x81a5: 2,
  0x81a6: 4,
  0x88f0: 4,
  0x8cac: 4,
  0x8cad: 8,
  0x8d48: 1,
  0x822f: 4,
  0x8230: 8,
  0x822d: 2,
  0x822e: 4,
  0x881b: 6,
  0x8815: 12,
  0x8c3a: 4,
  0x8c3d: 4,
  0x8d7c: 16,
  0x8d70: 16,
  0x1908: 4,
  0x1907: 3,
  0x1906: 1,
  0x1909: 1,
  0x190a: 2,
  0x1902: 4,
};
function hookGL() {
  const tex = new Map();
  const base = new Map();
  const rbs = new Map();
  const bound = new Map(); // base：細かい 絵（mipmap）を 入れない 大きさ。0 より 小さい ＝ もう mipmap の ぶんが 入って いる
  let rb = null;
  const CUBE = 0x8513;
  const faceOf = (t) => (t >= 0x8515 && t <= 0x851a ? CUBE : t);
  const setTex = (x, b) => {
    const o = tex.get(x);
    gl.texBytes += b - (o || 0);
    tex.set(x, b);
    gl.peak = Math.max(gl.peak, gl.texBytes + gl.rbBytes);
  };
  const tri = (m, c, n = 1) => (m === 4 ? c / 3 : m === 5 || m === 6 ? Math.max(0, c - 2) : 0) * n;
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    if (!C) continue;
    const P = C.prototype;
    const o = {
      bt: P.bindTexture,
      ts: P.texStorage2D,
      ts3: P.texStorage3D,
      ti: P.texImage2D,
      dt: P.deleteTexture,
      gm: P.generateMipmap,
      br: P.bindRenderbuffer,
      rs: P.renderbufferStorage,
      rsm: P.renderbufferStorageMultisample,
      dr: P.deleteRenderbuffer,
      de: P.drawElements,
      da: P.drawArrays,
      dei: P.drawElementsInstanced,
      dai: P.drawArraysInstanced,
    };
    P.bindTexture = function (t, x) {
      bound.set(t, x);
      return o.bt.call(this, t, x);
    };
    // texStorage は mipmap の 段も まとめて とる（あとの generateMipmap では ふやさない）
    if (o.ts) {
      P.texStorage2D = function (t, lv, f, w, h) {
        const x = bound.get(t);
        if (x) {
          const b = w * h * (BPP[f] || 4) * (t === CUBE ? 6 : 1);
          base.set(x, lv > 1 ? -b : b);
          setTex(x, b * (lv > 1 ? 4 / 3 : 1));
        }
        return o.ts.apply(this, arguments);
      };
    }
    if (o.ts3) {
      P.texStorage3D = function (t, lv, f, w, h, d) {
        const x = bound.get(t);
        if (x) {
          const b = w * h * d * (BPP[f] || 4);
          base.set(x, lv > 1 ? -b : b);
          setTex(x, b * (lv > 1 ? 4 / 3 : 1));
        }
        return o.ts3.apply(this, arguments);
      };
    }
    P.texImage2D = function (t, lv) {
      if (lv === 0) {
        let w;
        let h;
        const f = arguments[2];
        if (arguments.length >= 8) {
          w = arguments[3];
          h = arguments[4];
        } else {
          const s = arguments[5];
          w = s?.width || s?.videoWidth || 0;
          h = s?.height || s?.videoHeight || 0;
        }
        const k = faceOf(t);
        const x = bound.get(k);
        if (x && w && h) {
          const per = w * h * (BPP[f] || 4);
          const b = k === CUBE ? per * 6 : per;
          base.set(x, b);
          setTex(x, b);
        }
      }
      return o.ti.apply(this, arguments);
    };
    // 絵を 書きかえる たびに よばれる：mipmap の ぶん（1/3）は 1回だけ 足す
    P.generateMipmap = function (t) {
      const x = bound.get(t);
      const b = x && base.get(x);
      if (b > 0) {
        base.set(x, -b);
        setTex(x, (b * 4) / 3);
      }
      return o.gm.call(this, t);
    };
    // WebGL1 の 縮めた 絵は 段ごとに 1回ずつ よばれる（WebGL2 は 上の texStorage2D）
    if (P.compressedTexImage2D) {
      const oc = P.compressedTexImage2D;
      P.compressedTexImage2D = function (t, lv, f, w, h) {
        const k = faceOf(t);
        const x = bound.get(k);
        if (x && w && h) {
          const b = w * h * (BPP[f] || 1) * (k === CUBE ? 6 : 1);
          setTex(x, (lv === 0 ? 0 : tex.get(x) || 0) + b);
          base.set(x, -1);
        }
        return oc.apply(this, arguments);
      };
    }
    P.deleteTexture = function (x) {
      if (tex.has(x)) {
        gl.texBytes -= tex.get(x);
        tex.delete(x);
        base.delete(x);
      }
      return o.dt.call(this, x);
    };
    P.bindRenderbuffer = function (t, x) {
      rb = x;
      return o.br.call(this, t, x);
    };
    const setRb = (b) => {
      if (!rb) return;
      gl.rbBytes += b - (rbs.get(rb) || 0);
      rbs.set(rb, b);
      gl.peak = Math.max(gl.peak, gl.texBytes + gl.rbBytes);
    };
    P.renderbufferStorage = function (t, f, w, h) {
      setRb(w * h * (BPP[f] || 4));
      return o.rs.apply(this, arguments);
    };
    if (o.rsm) {
      P.renderbufferStorageMultisample = function (t, s, f, w, h) {
        setRb(w * h * (BPP[f] || 4) * Math.max(1, s));
        return o.rsm.apply(this, arguments);
      };
    }
    P.deleteRenderbuffer = function (x) {
      if (rbs.has(x)) {
        gl.rbBytes -= rbs.get(x);
        rbs.delete(x);
      }
      return o.dr.call(this, x);
    };
    P.drawElements = function (m, c) {
      gl.draws++;
      gl.tris += tri(m, c);
      return o.de.apply(this, arguments);
    };
    P.drawArrays = function (m, f, c) {
      gl.draws++;
      gl.tris += tri(m, c);
      return o.da.apply(this, arguments);
    };
    if (o.dei) {
      P.drawElementsInstanced = function (m, c, t, off, n) {
        gl.draws++;
        gl.tris += tri(m, c, n);
        return o.dei.apply(this, arguments);
      };
    }
    if (o.dai) {
      P.drawArraysInstanced = function (m, f, c, n) {
        gl.draws++;
        gl.tris += tri(m, c, n);
        return o.dai.apply(this, arguments);
      };
    }
  }
}

// ---------- 1コマ ごとの 数 ----------
// 場面ごとに：コマの 間の 時間（ms）・JS の 時間（ms）・描く 回数・三角形
const MAXN = 20000;
const scenes = new Map(); // 名前 → { n, time, iv: [], js: [], draws: [], tris: [], long }
const recent = []; // 画面に 出す：さいごの 5秒
let jsAcc = 0;
let lastT = 0;
let sceneFn = () => 'よみこみ';
let infoFn = () => ({});
let startedAt = Date.now();
const bench = { on: BENCH, t: -1, done: false, onDone: null, result: '' };

function pct(a, p) {
  if (!a.length) return 0;
  const s = Float32Array.from(a).sort();
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
}
const med = (a) => pct(a, 0.5);
function sceneOf(name) {
  let s = scenes.get(name);
  if (!s) scenes.set(name, (s = { n: 0, time: 0, iv: [], js: [], draws: [], tris: [], long: 0 }));
  return s;
}
function push(a, v) {
  if (a.length < MAXN) a.push(v);
}

function frame(t) {
  requestAnimationFrame(frame);
  const iv = lastT ? t - lastT : 0;
  lastT = t;
  const js = jsAcc;
  const draws = gl.draws;
  const tris = gl.tris;
  jsAcc = 0;
  gl.draws = 0;
  gl.tris = 0;
  if (!iv || document.hidden) return; // かくれて いた コマは 数えない
  const name = sceneFn() || 'その他';
  // ?bench=1：試合の 場面だけ 数える。はじめの warmup 秒は すてる
  //   とても おそい コマ（2秒 より 長い）も 数える（時間が すすまないと おわらない）
  if (bench.on) {
    if (bench.done || name !== '試合') return;
    bench.t += iv / 1000;
    if (bench.t < BENCH_OPT.warmup) return;
    if (bench.t >= BENCH_OPT.warmup + BENCH_OPT.seconds) {
      finishBench();
      return;
    }
  } else if (iv > 2000) return; // ふだんの ?perf=1：止まって いた（よそへ 行って もどった など）コマは 数えない
  const s = sceneOf(name);
  s.n++;
  s.time += iv;
  push(s.iv, iv);
  push(s.js, js);
  push(s.draws, draws);
  push(s.tris, tris);
  if (iv > LONG) s.long++;
  recent.push({ t, iv, js, draws, tris, name });
  while (recent.length && t - recent[0].t > 5000) recent.shift();
}

// ---------- 文にする ----------
const f1 = (v) => (Math.round(v * 10) / 10).toFixed(1);
const MB = (b) => `${Math.round(b / 1048576)}MB`;
const man = (v) => (v >= 10000 ? `${f1(v / 10000)}万` : `${Math.round(v)}`);
function sceneLine(name, s) {
  const fps = s.time ? (s.n * 1000) / s.time : 0;
  return `[${name}] ${f1(s.time / 1000)}秒 ${s.n}コマ  平均 ${f1(fps)}fps  ふつう ${f1(med(s.iv))}ms  おそい5% ${f1(pct(s.iv, 0.95))}ms  おそい1% ${f1(pct(s.iv, 0.99))}ms  ${LONG}ms超 ${s.long}回（1分 ${f1((s.long * 60000) / Math.max(1, s.time))}回）  JS ふつう ${f1(med(s.js))}ms 5% ${f1(pct(s.js, 0.95))}ms  描く ${Math.round(med(s.draws))}回  三角形 ${man(med(s.tris))}`;
}
export function report() {
  const i = infoFn() || {};
  const lines = [
    `フィーバー！ラリーカップ 重さの きろく ${new Date().toLocaleString('ja-JP')}${bench.on ? `（ベンチ ${BENCH_OPT.me}×${BENCH_OPT.cpu}・${BENCH_OPT.court}・${BENCH_OPT.weather}・${BENCH_OPT.seconds}秒）` : ''}`,
    `v=${VER}  画面 ${innerWidth}×${innerHeight}  dpr ${window.devicePixelRatio || 1}  タッチ ${navigator.maxTouchPoints || 0}  コア ${navigator.hardwareConcurrency || '?'}`,
    `ブラウザ ${navigator.userAgent}`,
    `がしつ ${i.label || '?'}（えらんだ：${i.choice || '?'}）  細かさ ${i.ratio ?? '?'}${i.scale < 1 ? `（動的 ×${i.scale}）` : ''}  描く 画素 ${i.size || '?'}${i.gpu ? `  GPU ${i.gpu}` : ''}`,
    `GPU の 絵 いま ${MB(gl.texBytes)}（ほかの 描き先 ${MB(gl.rbBytes)}）  いちばん 多い とき ${MB(gl.peak)}`,
    ...[...scenes].sort((a, b) => b[1].time - a[1].time).map(([n, s]) => sceneLine(n, s)),
    `はかった 時間 ${f1((Date.now() - startedAt) / 1000)}秒`,
  ];
  return lines.join('\n');
}

// 道具（tools/pipeline の perf）が 読む 数
export function summary() {
  const i = infoFn() || {};
  const out = {
    v: VER,
    tier: i.label,
    choice: i.choice,
    ratio: i.ratio,
    scale: i.scale,
    size: i.size,
    texMB: +(gl.texBytes / 1048576).toFixed(1),
    rbMB: +(gl.rbBytes / 1048576).toFixed(1),
    peakMB: +(gl.peak / 1048576).toFixed(1),
    scenes: {},
  };
  for (const [n, sc] of scenes) {
    out.scenes[n] = {
      sec: +(sc.time / 1000).toFixed(1),
      frames: sc.n,
      fps: sc.time ? +((sc.n * 1000) / sc.time).toFixed(1) : 0,
      p50: +med(sc.iv).toFixed(1),
      p95: +pct(sc.iv, 0.95).toFixed(1),
      p99: +pct(sc.iv, 0.99).toFixed(1),
      long: sc.long,
      js50: +med(sc.js).toFixed(1),
      draws: Math.round(med(sc.draws)),
      tris: Math.round(med(sc.tris)),
    };
  }
  return out;
}

// ---------- 画面の 小さな 板 ----------
let box = null;
let small = false;
function el(tag, css, text) {
  const e = document.createElement(tag);
  if (css) e.style.cssText = css;
  if (text) e.textContent = text;
  return e;
}
const BTN =
  'font:700 12px ui-monospace,Menlo,monospace;padding:6px 10px;margin:4px 4px 0 0;border-radius:8px;border:1px solid #fff8;background:#234;color:#fff;';
// コピー：iPad の Safari では navigator.clipboard が ことわる ことが ある。ことわられた あとの やり直しは「指の 操作の 中」で なくなるので、
// 先に 指の 操作の 中で 古い やり方（えらんで execCommand('copy')）を ためし、だめなら clipboard。どちらも だめなら 文を えらべる 形で 見せる
// （ゲームの ページは 文字を えらべない ように して いる ので、えらばせる ところは user-select: text を つける）
const SELECTABLE = '-webkit-user-select:text;user-select:text;-webkit-touch-callout:default;';
function copyNow(text) {
  const ta = el('textarea', `position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;font-size:16px;${SELECTABLE}`);
  ta.value = text;
  ta.setAttribute('readonly', '');
  document.body.appendChild(ta);
  let done;
  try {
    ta.focus({ preventScroll: true });
    ta.select();
    ta.setSelectionRange(0, text.length);
    done = document.execCommand('copy');
  } catch {
    done = false;
  }
  ta.remove();
  getSelection?.()?.removeAllRanges?.();
  return done;
}
function showText(text) {
  // コピーできない ブラウザ：文を ぜんぶ えらんだ 状態で 見せる（長おしで「コピー」）
  const wrap = el('div', 'position:fixed;inset:8% 5%;z-index:100001;display:flex;flex-direction:column;gap:6px;');
  const ta = el(
    'textarea',
    `flex:1;font:12px ui-monospace,Menlo,monospace;background:#fff;color:#000;border-radius:8px;${SELECTABLE}`,
  );
  ta.value = text;
  ta.setAttribute('readonly', '');
  const close = el('button', BTN, 'とじる');
  close.addEventListener('click', () => wrap.remove());
  for (const ev of ['pointerdown', 'touchstart', 'mousedown']) wrap.addEventListener(ev, (e) => e.stopPropagation());
  wrap.append(close, ta);
  document.body.appendChild(wrap);
  ta.focus({ preventScroll: true });
  ta.setSelectionRange(0, text.length);
}
function copy(text, btn) {
  const ok = () => {
    btn.textContent = 'コピーした';
    setTimeout(() => {
      btn.textContent = 'コピー';
    }, 1500);
  };
  if (copyNow(text)) return ok();
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(ok, () => showText(text));
  else showText(text);
}
// 送る：iPad・スマホの 共有シート（メッセージ・メモ・Claude の アプリ など へ そのまま。「コピー」も ある）
const canShare = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function';
function share(text, btn) {
  navigator.share({ text }).catch((e) => {
    if (e?.name !== 'AbortError') copy(text, btn);
  });
}
function makeBox() {
  box = el(
    'div',
    'position:fixed;left:50%;top:max(4px, env(safe-area-inset-top));transform:translateX(-50%);z-index:99999;background:#000b;color:#cff;font:600 11px/1.35 ui-monospace,Menlo,monospace;padding:5px 8px;border-radius:8px;white-space:pre;pointer-events:auto;max-width:96vw;overflow:hidden;',
  );
  box.id = 'perfBox';
  const txt = el('div');
  txt.className = 'pt';
  const row = el('div');
  const b1 = el('button', BTN, 'コピー');
  const b2 = el('button', BTN, 'リセット');
  const b3 = el('button', BTN, '小さく');
  b1.addEventListener('click', (e) => {
    e.stopPropagation();
    copy(report(), b1);
  });
  b2.addEventListener('click', (e) => {
    e.stopPropagation();
    scenes.clear();
    recent.length = 0;
    gl.peak = gl.texBytes + gl.rbBytes;
    startedAt = Date.now();
  });
  b3.addEventListener('click', (e) => {
    e.stopPropagation();
    small = !small;
    row.style.display = small ? 'none' : '';
    b3.textContent = small ? '大きく' : '小さく';
    paint();
  });
  txt.addEventListener('click', (e) => {
    e.stopPropagation();
    if (small) b3.click();
  });
  for (const ev of ['pointerdown', 'touchstart', 'mousedown']) box.addEventListener(ev, (e) => e.stopPropagation()); // 試合の 操作に ならない
  row.append(b1, b2, b3);
  box.append(txt, row);
  document.body.appendChild(box);
}
function paint() {
  if (!box) return;
  const r = recent;
  const iv = r.map((x) => x.iv);
  const sum = iv.reduce((a, b) => a + b, 0);
  const fps = sum ? (r.length * 1000) / sum : 0;
  const i = infoFn() || {};
  const long = r.filter((x) => x.iv > LONG).length;
  const a = `${f1(fps)}fps  5%:${f1(pct(iv, 0.95))}ms  1%:${f1(pct(iv, 0.99))}ms  長いコマ ${long}`;
  const b = `JS ${f1(med(r.map((x) => x.js)))}ms  ${Math.round(med(r.map((x) => x.draws)))}回  ${man(med(r.map((x) => x.tris)))}△  GPU ${MB(gl.texBytes + gl.rbBytes)}`;
  const c = `${i.label || '?'} ×${i.ratio ?? '?'}${i.scale < 1 ? `（動的 ×${i.scale}）` : ''} ${i.size || ''}  ${r.at(-1)?.name || ''}${bench.on ? `  ベンチ ${bench.done ? 'おわり' : bench.t < BENCH_OPT.warmup ? 'じゅんび' : `${Math.max(0, Math.ceil(BENCH_OPT.warmup + BENCH_OPT.seconds - bench.t))}秒`}` : ''}`;
  box.querySelector('.pt').textContent = small ? a : `${a}\n${b}\n${c}`;
}
function finishBench() {
  bench.done = true;
  bench.result = report();
  const panel = el(
    'div',
    'position:fixed;inset:6% 4%;z-index:100000;background:#0d1b2acc;color:#fff;border-radius:14px;padding:14px;font:600 12px/1.5 ui-monospace,Menlo,monospace;overflow:auto;white-space:pre-wrap;',
  );
  panel.id = 'benchDone';
  const h = el(
    'div',
    'font-size:16px;margin-bottom:8px;',
    'ベンチ おわり：「コピー」か「送る」で、数字を 送ってください',
  );
  const t = el('div', SELECTABLE, bench.result); // 長おしで えらべる（コピーが きかない とき）
  const b1 = el('button', BTN, 'コピー');
  const b2 = el('button', BTN, 'もどる（ふつうの ゲーム）');
  b1.addEventListener('click', () => copy(bench.result, b1));
  b2.addEventListener('click', () => {
    location.href = location.pathname;
  });
  panel.append(h, b1);
  if (canShare()) {
    const b3 = el('button', BTN, '送る');
    b3.addEventListener('click', () => share(bench.result, b1));
    panel.append(b3);
  }
  panel.append(b2, t);
  for (const ev of ['pointerdown', 'touchstart', 'mousedown', 'keydown']) {
    panel.addEventListener(ev, (e) => e.stopPropagation());
  }
  document.body.appendChild(panel);
  bench.onDone?.();
}

// ---------- はじめる ----------
// scene()：いまの 場面の 名前（'試合'・画面の 名前）。info()：{ label, choice, ratio, size, gpu }
export function startPerf({ scene, info, onBenchDone } = {}) {
  if (!PERF) return;
  if (scene) sceneFn = scene;
  if (info) infoFn = info;
  bench.onDone = onBenchDone || null;
  if (!box) makeBox();
  setInterval(paint, 500);
}

if (PERF) {
  hookGL();
  // JS の 時間：requestAnimationFrame で よばれる 関数の 中に かかった 時間（描く 命令を 出す 時間も ふくむ。GPU が 描く 時間は ふくまない）
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) =>
    raf((t) => {
      const a = performance.now();
      try {
        cb(t);
      } finally {
        jsAcc += performance.now() - a;
      }
    });
  requestAnimationFrame(frame);
  window.__perf = { report, summary, gl, scenes, bench, BENCH_OPT };
}
