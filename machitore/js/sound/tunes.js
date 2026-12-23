// 地方の 曲：音階・楽器・リズムを 地方ごとに かえて、その場で 作る（録音は 使わない・もとに した 曲も ない）
// ・ふしは 決まりで 作る：強い 拍は 和音の 音、ほかは となりの 音、4小節ずつ A・A'・B・A'、さいごは 主音に もどる
// ・はじめの 1回だけ 書き出して（OfflineAudioContext）、あとは くり返し 流す＝遊んで いる 間は 重く ならない
// 1つの 曲：[速さ, 主音(MIDI), 音階, 和音の 進み(度), ふしの 楽器, 伴奏, たいこ, たね]
const YO = [0, 2, 5, 7, 9];
const RITSU = [0, 2, 5, 7, 10];
const RYU = [0, 4, 5, 7, 11];
const MAJ5 = [0, 2, 4, 7, 9];
const MIN5 = [0, 3, 5, 7, 10];
const MIYAKO = [0, 1, 5, 7, 8];
export const TUNES = {
  hokkaido: [92, 67, MAJ5, [0, 5, 7, 0], 'flute', 'wide', 'soft', 11],
  tohoku: [96, 62, MIN5, [0, 5, 10, 0], 'shami', 'step', 'taiko', 23],
  kanto: [116, 67, YO, [0, 5, 7, 0], 'flute', 'bounce', 'matsuri', 31],
  chubu: [104, 65, YO, [0, 7, 5, 0], 'koto', 'bounce', 'soft', 47],
  kinki: [100, 62, MIYAKO, [0, 5, 7, 0], 'koto', 'step', 'soft', 53],
  chugoku: [102, 64, RITSU, [0, 5, 7, 0], 'shami', 'bounce', 'taiko', 61],
  shikoku: [120, 67, YO, [0, 5, 0, 7], 'shami', 'bounce', 'matsuri', 71],
  kyushu: [112, 60, RYU, [0, 5, 7, 0], 'shami', 'step', 'clap', 83],
  asia: [104, 64, MAJ5, [0, 9, 7, 0], 'bell', 'step', 'soft', 97],
  europe: [132, 67, MAJ5, [0, 7, 5, 0], 'reed', 'waltz', 'soft', 101],
  africa: [116, 65, MAJ5, [0, 5, 7, 0], 'bell', 'poly', 'hand', 113],
  namerica: [118, 67, MAJ5, [0, 5, 7, 0], 'pluck', 'bounce', 'clap', 127],
  samerica: [112, 62, MIN5, [0, 10, 5, 0], 'flute', 'bossa', 'hand', 131],
  oceania: [98, 65, MAJ5, [0, 5, 7, 0], 'pluck', 'wide', 'hand', 149],
};
// 季節の 音：同じ ふしに、季節の 音色を かさねる（春：高い はじく音・夏：まつりの たいこ・秋：ひくい ふえの こだま・冬：すず）
export const SEASON = {
  spring: [1.03, 'pluck', 0.3],
  summer: [1.07, 'matsuri', 0.8],
  autumn: [0.96, 'flute', 0.32],
  winter: [0.93, 'bell', 0.34],
};
export const seasonOf = (m) =>
  m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter';
export function compose(key0) {
  // → { len 秒, notes: [{ t, d, m, v, k }] }（音を 出さない。テストでも 使う）
  const [id, sea] = key0.split(':');
  const SE = SEASON[sea];
  const [bpm0, key, sc, prog, lead, style, drum, seed] = TUNES[id];
  const bpm = bpm0 * (SE ? SE[0] : 1);
  const beat = 60 / bpm;
  const W = style === 'waltz' ? 3 : 4;
  const E = W * 2;
  const notes = [];
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const deg = (i) => key + sc[((i % sc.length) + sc.length) % sc.length] + 12 * Math.floor(i / sc.length);
  const chord = (b) => {
    const r = prog[b % prog.length] % 12;
    return [r, (r + (sc.includes((r + 4) % 12) ? 4 : sc.includes((r + 3) % 12) ? 3 : 7)) % 12, (r + 7) % 12];
  };
  const RH =
    W === 3
      ? [
          [2, 2, 2],
          [4, 2],
          [2, 1, 1, 2],
          [3, 1, 2],
        ]
      : [
          [2, 2, 2, 2],
          [3, 1, 2, 2],
          [2, 1, 1, 4],
          [1, 1, 2, 2, 2],
          [4, 2, 2],
          [3, 3, 2],
        ];
  const phrase = (from) => {
    let i = from;
    const bars = [];
    for (let b = 0; b < 4; b++) {
      const c = chord(b);
      const bar = [];
      let at = 0;
      for (const l of RH[Math.floor(rnd() * RH.length)]) {
        if (at % 4 === 0) {
          let best = null;
          for (let k = i - 3; k <= i + 3; k++) {
            if (k >= 0 && k < sc.length * 2 && c.includes((deg(k) - key + 120) % 12)) {
              const v = Math.abs(k - i) + rnd() * 1.5;
              if (!best || v < best.v) best = { k, v };
            }
          }
          if (best) i = best.k;
        } else i += rnd() < 0.5 ? 1 : -1;
        i = Math.max(0, Math.min(sc.length * 2 - 1, i));
        bar.push([at, l, i]);
        at += l;
      }
      bars.push(bar);
    }
    return bars;
  };
  const A = phrase(sc.length);
  const Bp = phrase(sc.length + 2);
  const end = (p) =>
    p.map((b, k) =>
      k < 3
        ? b
        : [
            [0, 2, p[3][0][2]],
            [2, E - 2, p[3][0][2] >= sc.length * 1.5 ? sc.length * 2 - sc.length : sc.length],
          ],
    );
  const song = [...A, ...end(A), ...Bp, ...end(A)];
  song.forEach((bar, b) => {
    const t0 = b * W * beat;
    const c = chord(b % 4);
    const root = key - 24 + c[0] - (c[0] > 7 ? 12 : 0);
    const h = beat / 2;
    for (const [at, l, i] of bar) notes.push({ t: t0 + at * h, d: l * h * 0.95, m: deg(i), v: at ? 0.8 : 1, k: lead });
    const on = {
      wide: [
        [0, 0, 4],
        [2, 1, 2],
        [4, 2, 4],
        [6, 1, 2],
      ],
      step: [
        [0, 0, 2],
        [2, 2, 2],
        [4, 1, 2],
        [6, 2, 2],
      ],
      bounce: [
        [0, 0, 1],
        [2, 1, 1],
        [2, 2, 1],
        [4, 0, 1],
        [6, 1, 1],
        [6, 2, 1],
      ],
      waltz: [
        [0, 0, 2],
        [2, 1, 1],
        [2, 2, 1],
        [4, 1, 1],
        [4, 2, 1],
      ],
      poly: [
        [0, 0, 1],
        [1.5, 1, 1],
        [3, 2, 1],
        [4, 0, 1],
        [5.5, 1, 1],
        [7, 2, 1],
      ],
      bossa: [
        [0, 0, 2],
        [3, 1, 1],
        [3, 2, 1],
        [4, 0, 2],
        [6, 1, 1],
        [7, 2, 1],
      ],
    }[style];
    for (const [at, x, l] of on) {
      notes.push({
        t: t0 + at * h,
        d: l * h * 1.4,
        m: x ? key - 12 + c[x] : root,
        v: x ? 0.34 : 0.62,
        k: x ? 'comp' : 'bass',
      });
    }
    const D = {
      soft: [
        [2, 'tick'],
        [6, 'tick'],
      ],
      taiko: [
        [0, 'don'],
        [3, 'don'],
        [4, 'don'],
        [6, 'tick'],
      ],
      matsuri: [
        [0, 'don'],
        [2, 'tick'],
        [3, 'tick'],
        [4, 'don'],
        [6, 'tick'],
      ],
      clap: [
        [0, 'don'],
        [2, 'clap'],
        [4, 'don'],
        [6, 'clap'],
      ],
      hand: [
        [0, 'don'],
        [1.5, 'tick'],
        [3, 'pon'],
        [4, 'don'],
        [5, 'tick'],
        [6, 'pon'],
        [7, 'pon'],
      ],
    }[drum];
    for (const [at, k] of D) if (at < E) notes.push({ t: t0 + at * h, d: 0.2, m: 0, v: at ? 0.7 : 1, k });
  });
  if (SE) {
    // かさねる 音は、ふしの 音から 作る（ぶつからない）
    const mel = notes.filter((n) => n.v >= 0.8 && n.k === lead);
    const h = beat / 2;
    const len = song.length * W * beat;
    if (sea === 'summer') {
      for (let b = 1; b < song.length; b += 2) {
        for (const [at, k] of [
          [0, 'don'],
          [1, 'tick'],
          [2, 'don'],
          [3, 'tick'],
          [4, 'don'],
          [5, 'don'],
        ]) {
          if (at < E) notes.push({ t: b * W * beat + at * h, d: 0.2, m: 0, v: SE[2], k });
        }
      }
    } else {
      mel.forEach((n, i) => {
        if (sea === 'autumn') {
          if (n.v === 1 && n.t + beat * 1.5 < len) {
            notes.push({ ...n, t: n.t + beat * 1.5, m: n.m - 12, v: SE[2], k: SE[1] });
          }
        } else if (i % 2 === 0 && n.m + 12 <= 100) {
          notes.push({
            ...n,
            t: Math.min(len - 0.05, n.t + (sea === 'spring' ? h / 2 : 0)),
            d: Math.min(n.d, 0.5),
            m: n.m + 12,
            v: SE[2],
            k: SE[1],
          });
        }
      });
    }
  }
  return { len: song.length * W * beat, notes, scale: sc, key };
}
export async function renderTune(id) {
  // → AudioBuffer（つなぎ目で 音が 切れない ように、さいごの ひびきを 頭に 重ねる）
  const { len, notes } = compose(id);
  const R = 32000;
  const tail = 1.2;
  const O = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const c = new O(1, Math.ceil((len + tail) * R), R);
  const out = c.createGain();
  out.gain.value = 0.55;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 5200;
  out.connect(lp);
  lp.connect(c.destination);
  const nz = c.createBuffer(1, R * 0.2, R);
  const nd = nz.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const osc = (type, f, t, d, g, at = 0.01, to = null, sus = 0) => {
    const o = c.createOscillator();
    const a = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
    a.gain.setValueAtTime(0, t);
    a.gain.linearRampToValueAtTime(g, t + at);
    if (sus) {
      a.gain.setValueAtTime(g * sus, t + Math.max(at, d * 0.7));
      a.gain.linearRampToValueAtTime(0, t + d);
    } else a.gain.exponentialRampToValueAtTime(0.0006, t + d);
    o.connect(a);
    a.connect(out);
    o.start(t);
    o.stop(t + d + 0.02);
  };
  const hit = (t, d, f, g, q = 1) => {
    const b = c.createBufferSource();
    const fl = c.createBiquadFilter();
    const a = c.createGain();
    b.buffer = nz;
    fl.type = 'bandpass';
    fl.frequency.value = f;
    fl.Q.value = q;
    a.gain.setValueAtTime(g, t);
    a.gain.exponentialRampToValueAtTime(0.0006, t + d);
    b.connect(fl);
    fl.connect(a);
    a.connect(out);
    b.start(t);
    b.stop(t + d);
  };
  const I = {
    flute: (f, t, d, v) => {
      osc('sine', f, t, d, 0.2 * v, 0.05, null, 0.9);
      osc('triangle', f * 2, t, d, 0.03 * v, 0.06, null, 0.8);
    },
    reed: (f, t, d, v) => {
      osc('triangle', f, t, d, 0.16 * v, 0.03, null, 0.9);
      osc('sine', f * 3, t, d, 0.025 * v, 0.03, null, 0.9);
    },
    koto: (f, t, d, v) => {
      osc('triangle', f, t, Math.max(d, 0.9), 0.22 * v, 0.004);
      osc('sine', f * 2, t, 0.5, 0.07 * v, 0.004);
    },
    shami: (f, t, d, v) => {
      osc('triangle', f, t, Math.max(d * 0.8, 0.4), 0.22 * v, 0.003);
      osc('square', f, t, 0.12, 0.03 * v, 0.003);
      hit(t, 0.03, 2600, 0.1 * v);
    },
    pluck: (f, t, d, v) => {
      osc('triangle', f, t, Math.max(d, 0.6), 0.22 * v, 0.004);
      osc('sine', f * 3, t, 0.2, 0.04 * v, 0.004);
    },
    bell: (f, t, d, v) => {
      osc('sine', f, t, Math.max(d, 0.8), 0.2 * v, 0.003);
      osc('sine', f * 4, t, 0.25, 0.04 * v, 0.003);
    },
    comp: (f, t, d, v) => osc('triangle', f, t, d, 0.18 * v, 0.008),
    bass: (f, t, d, v) => osc('sine', f, t, d, 0.3 * v, 0.01),
    don: (f, t, d, v) => osc('sine', 120, t, 0.22, 0.3 * v, 0.004, 62),
    pon: (f, t, d, v) => osc('sine', 260, t, 0.13, 0.14 * v, 0.003, 190),
    tick: (f, t, d, v) => hit(t, 0.05, 5200, 0.07 * v, 2),
    clap: (f, t, d, v) => hit(t, 0.09, 1500, 0.2 * v, 1.2),
  };
  for (const n of notes) I[n.k](440 * 2 ** ((n.m - 69) / 12), n.t, n.d, n.v);
  const b = await new Promise((ok, ng) => {
    c.oncomplete = (e) => ok(e.renderedBuffer);
    const p = c.startRendering();
    p?.then?.(ok, ng);
  });
  const L = Math.floor(len * R);
  const src = b.getChannelData(0);
  const o = c.createBuffer(1, L, R);
  const d = o.getChannelData(0);
  d.set(src.subarray(0, L));
  for (let i = L; i < src.length; i++) d[i - L] += src[i];
  let q = 0;
  let m = 0;
  for (const x of d) {
    q += x * x;
    m = Math.max(m, Math.abs(x));
  }
  const g = Math.min(0.07 / Math.sqrt(q / L), 0.92 / m);
  for (let i = 0; i < L; i++) d[i] *= g;
  return o; // 音量を ほかの BGM（RMS 0.07〜0.08）に そろえる
}
