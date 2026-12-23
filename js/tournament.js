// トーナメント（8人、3回勝てば優勝）の組みあわせ、CPU どうしの試合の結果、トーナメント表の絵
//
// カップと回の一覧は js/stages.js の CUPS と ROUNDS、画面は js/ui/cup-screen.js、数字は CONFIG.tournament。
// run.list は回ごとの勝ち残りで、list[0] が8人、list[1] が4人、list[2] が2人、list[3] が優勝の1人。
// list[r] の 2i 番目と 2i+1 番目が対戦する。自分はいつも0番目で、トーナメント表では左上に出る。
import { CONFIG } from './config.js';
import { CHARACTERS } from './characters.js';
import { ROUNDS } from './stages.js';
import { iconAt } from './icons.js';
import { escapeHtml } from './util.js';

// 能力の★の合計
const power = (k) => Object.values(CHARACTERS[k]?.stats || {}).reduce((a, b) => a + b, 0);
// CPU どうしの試合で a が勝つ確率。★の合計が多いほど上がるが、CONFIG.tournament.odds の範囲に収める
export function odds(a, b, T = CONFIG.tournament) {
  return Math.min(T.odds[1], Math.max(T.odds[0], 0.5 + (power(a) - power(b)) * T.edge));
}
const sim = (a, b, rnd) => (rnd() < odds(a, b) ? a : b);

// 新しいトーナメントを作る。pool（相手になれるキャラ）から7人を無作為に選ぶ。
// round は次に戦う回、out は負けて終わったか、done は終わったか、champ は優勝したキャラ。
// fresh は直前の結果で新しく決まった所（'回:番号'）で、トーナメント表で目立たせるのに使う。
export function newRun(cup, me, pool, rnd = Math.random) {
  const p = pool.filter((k) => k !== me).slice();
  for (let i = p.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  return { cup, me, list: [[me, ...p.slice(0, 7)]], round: 0, out: false, done: false, champ: null, fresh: [] };
}
export const opponentOf = (run) => run.list[run.round]?.[1] || null;
export const roundOf = (run) => ROUNDS[Math.min(run.round, ROUNDS.length - 1)];

// 自分の試合の結果を反映し、同じ回のほかの試合も決めて次の回へ進む。負けたら、優勝が決まるまで残りの試合も全部決める
export function playResult(run, won, rnd = Math.random) {
  if (run.done) return run;
  run.fresh = [];
  for (let r = run.round; r < ROUNDS.length; r++) {
    const P = run.list[r];
    const next = [];
    for (let i = 0; i < P.length; i += 2) {
      next.push(r === run.round && i === 0 ? (won ? P[0] : P[1]) : sim(P[i], P[i + 1], rnd));
    }
    run.list[r + 1] = next;
    next.forEach((_, i) => run.fresh.push(`${r + 1}:${i}`));
    // 勝ったときは、次の回の試合は自分の試合のあとで決める
    if (r === run.round && won) break;
  }
  run.round++;
  run.out = !won;
  run.champ = run.list[ROUNDS.length]?.[0] || null;
  run.done = !won || !!run.champ;
  return run;
}

// ---------- トーナメント表の絵 ----------
// SVG の座標。左半分の位置だけを決め、右半分は mx() で左右を反転して使う
const W = 720;
const BOX = { x: 6, w: 150, h: 56 };
const YS = [44, 112, 228, 296];
const R1 = { x: 208, ys: [78, 262], r: 26 };
const R2 = { x: 284, y: 170, r: 30 };
const CH = { x: 360, y: 150, r: 36 };
const mx = (x, right) => (right ? W - x : x);

// run が null なら始める前の表で、自分と「？」が7つ並ぶ。
// o は { face(k): 顔の絵の URL, me: 自分のキャラ, cup: CUPS の1行 }。
export function bracketSVG(run, o) {
  const L = run ? run.list : [[o.me, null, null, null, null, null, null, null]];
  const fresh = new Set(run?.fresh || []);
  // 自分の次の試合を待っている
  const live = run && !run.done;
  const out = [];
  const defs = [];
  // その人が回 r の試合で負けたか。次の回がまだ決まっていなければ false
  const lost = (r, k) => k && L[r + 1] && !L[r + 1].includes(k);
  const won = (r, k) => k && L[r + 1]?.includes(k);
  const cls = (r, i, k) =>
    [
      k === o.me ? 'me' : '',
      lost(r, k) ? 'lose' : '',
      fresh.has(`${r}:${i}`) ? 'pop' : '',
      live && r === run.round && i < 2 ? 'cur' : '',
    ]
      .filter(Boolean)
      .join(' ');
  const lineCls = (r, k) => (won(r, k) ? (k === o.me ? 'ln me' : 'ln win') : 'ln');
  const face = (id, k, cx, cy, rad) => {
    defs.push(`<clipPath id="${id}"><circle cx="${cx}" cy="${cy}" r="${rad - 2}"/></clipPath>`);
    return k
      ? `<image href="${o.face(k)}" x="${cx - rad}" y="${cy - rad}" width="${rad * 2}" height="${rad * 2}" clip-path="url(#${id})" preserveAspectRatio="xMidYMid slice"/>`
      : `<text class="q" x="${cx}" y="${cy + rad * 0.38}" font-size="${rad * 1.1}">？</text>`;
  };
  // 線。顔の後ろになるように先に描く
  for (let i = 0; i < 8; i++) {
    const right = i >= 4;
    const y = YS[i % 4];
    const ym = R1.ys[(i % 4) >> 1];
    const k = L[0][i];
    out.push(
      `<path class="${lineCls(0, k)}" d="M${mx(BOX.x + BOX.w, right)},${y} H${mx(178, right)} V${ym} H${mx(R1.x - R1.r, right)}"/>`,
    );
  }
  for (let j = 0; j < 4; j++) {
    const right = j >= 2;
    const y = R1.ys[j % 2];
    const k = L[1]?.[j];
    out.push(
      `<path class="${lineCls(1, k)}" d="M${mx(R1.x + R1.r, right)},${y} H${mx(250, right)} V${R2.y} H${mx(R2.x - R2.r, right)}"/>`,
    );
  }
  for (let j = 0; j < 2; j++) {
    const right = j === 1;
    const k = L[2]?.[j];
    out.push(`<path class="${lineCls(2, k)}" d="M${mx(R2.x + R2.r, right)},${R2.y} H${mx(CH.x - CH.r, right)}"/>`);
  }
  // 1回戦の8人の名札
  for (let i = 0; i < 8; i++) {
    const right = i >= 4;
    const y = YS[i % 4];
    const k = L[0][i];
    const x = right ? W - BOX.x - BOX.w : BOX.x;
    const fy = y;
    out.push(
      `<g class="sl ${cls(0, i, k)}"><rect x="${x}" y="${y - BOX.h / 2}" width="${BOX.w}" height="${BOX.h}" rx="12"/>${face(
        `c0${i}`,
        k,
        x + 30,
        fy,
        24,
      )}${
        k === o.me ? `<text class="you" x="${x + 60}" y="${y - 9}">あなた</text>` : ''
      }<text class="nm" x="${x + 60}" y="${y + (k === o.me ? 13 : 7)}">${k ? escapeHtml(CHARACTERS[k].name) : '？？？'}</text></g>`,
    );
  }
  // 準決勝と決勝に進んだ人の顔
  for (let j = 0; j < 4; j++) {
    const right = j >= 2;
    const cx = mx(R1.x, right);
    const cy = R1.ys[j % 2];
    const k = L[1]?.[j];
    out.push(
      `<g class="nd ${cls(1, j, k)}"><circle cx="${cx}" cy="${cy}" r="${R1.r}"/>${face(`c1${j}`, k, cx, cy, R1.r)}</g>`,
    );
  }
  for (let j = 0; j < 2; j++) {
    const right = j === 1;
    const cx = mx(R2.x, right);
    const k = L[2]?.[j];
    out.push(
      `<g class="nd f ${cls(2, j, k)}"><circle cx="${cx}" cy="${R2.y}" r="${R2.r}"/>${face(`c2${j}`, k, cx, R2.y, R2.r)}</g>`,
    );
  }
  // 中央に、優勝した人の顔と王冠、その下にカップの絵を置く
  const ck = L[3]?.[0];
  out.push(
    `<text class="rl" x="${R1.x}" y="20">じゅん決勝</text><text class="rl" x="${W - R1.x}" y="20">じゅん決勝</text>` +
      `<text class="rl" x="${CH.x}" y="20">決勝</text>`,
  );
  out.push(
    `<g class="nd ch ${ck === o.me ? 'me' : ''} ${fresh.has('3:0') ? 'pop' : ''}"><circle cx="${CH.x}" cy="${CH.y}" r="${CH.r}"/>${face('c30', ck, CH.x, CH.y, CH.r)}</g>${
      ck
        ? `<g class="crown${fresh.has('3:0') ? ' pop' : ''}">${iconAt('crown', CH.x - 18, CH.y - CH.r - 34, 36)}</g>`
        : ''
    }<g class="cupI">${iconAt(o.cup.icon, CH.x - 30, CH.y + CH.r + 12, 60)}</g>` +
      `<text class="cupN" x="${CH.x}" y="${CH.y + CH.r + 92}" style="fill:${o.cup.color}">${escapeHtml(o.cup.name)}</text>`,
  );
  return `<svg viewBox="0 0 ${W} 340" xmlns="http://www.w3.org/2000/svg"><defs>${defs.join('')}</defs>${out.join('')}</svg>`;
}
