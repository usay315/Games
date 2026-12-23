// 画面の 部品（HTML）：ふりがな・顔・上の 表示・ふきだし・ボタン。ゲームの ルールは 知らない
import { yen, SEASON } from '../config.js';
import { CHARS, COLORS } from '../characters.js';
import { S as SE } from '../sound/sound.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const R = (s) => String(s ?? '').replace(/\{([^|{}]+)\|([^{}]+)\}/g, '<ruby>$1<rt>$2</rt></ruby>'); // {漢字|かな} → ふりがな
export const nm = (t) =>
  /^[ァ-ヶー・ぁ-んA-Za-z. ]+$/.test(t.name) ? t.name : `<ruby>${t.name}<rt>${t.kana}</rt></ruby>`;
export const photo = (id) => new URL(`../../img/lm_${id}.webp`, import.meta.url).href; // ランドマークの 写真
export const face = (c) => new URL(`../../img/face_${c}.webp`, import.meta.url).href;
export const fimg = (c, x = '') => `<img src="${face(c)}" alt="${CHARS[c].name}" ${x} draggable="false">`;
export function el(html) {
  const t = document.createElement('template');
  t.innerHTML = R(html).trim();
  return t.content.firstElementChild;
}
export const SE_ICON = ['🌸', '🌻', '🍁', '⛄'];
export const money = (v) => yen(v);

// ボタンの 音・二度押しを ふせぐ
document.addEventListener(
  'click',
  (e) => {
    const b = e.target.closest?.('button');
    if (!b || b.disabled) return;
    (b.dataset.snd === 'none'
      ? null
      : b.classList.contains('red') || b.classList.contains('sun')
        ? SE.ok
        : b.dataset.snd === 'back'
          ? SE.back
          : SE.tap)?.();
  },
  true,
);

export function createHud(root, game, h) {
  const { S } = game;
  root.innerHTML = '';
  root.hidden = false;
  const cal = el('<button class="cal" data-snd="none" aria-label="ことしの できごと"></button>');
  const goal = el('<button class="goalBar" data-snd="none" aria-label="もくてきちを くわしく"></button>');
  const pls = el('<div class="pls"></div>');
  const act = el('<div class="act"></div>');
  const team = el('<div class="team" hidden></div>');
  const tools = el(
    `<div class="tools"><button class="ic" data-t="emo" aria-label="スタンプ"><span>😀</span></button><button class="ic" data-t="map" aria-label="ちず"><span>🗺️</span><small>ちず</small></button><button class="ic" data-t="fast" aria-label="はやさ"><span>⏩</span><small></small></button><button class="ic" data-t="menu" aria-label="メニュー"><span>☰</span></button></div>`,
  );
  root.append(cal, goal, pls, tools, act);
  if (S.opts.coop) pls.before(team);
  tools.onclick = (e) => {
    const b = e.target.closest('[data-t]');
    if (b) h[b.dataset.t]?.(b);
  };
  cal.onclick = () => h.year?.();
  goal.onclick = () => h.goal?.();
  pls.onclick = (e) => {
    const b = e.target.closest('.pl');
    if (b) h.player?.(+b.dataset.p);
  };
  const shown = S.players.map((p) => p.money);
  function calendar() {
    const left = (S.opts.years - S.year) * 12 + ((3 - S.month + 12) % 12) + 1;
    cal.innerHTML = `<span class="se">${SE_ICON[SEASON[S.month - 1]]}</span><div><div class="mon"><b>${S.month}</b>月 <small style="display:inline">${S.year}年目</small></div><div class="bar"><i style="width:${100 - (left / (S.opts.years * 12)) * 100}%"></i></div><small>のこり ${left}か月</small></div>${S.news || S.fc || S.rb ? `<span class="yB">${S.news ? '📰' : ''}${S.fc ? { typhoon: '🌀', rain: '🌧️', snow: '🌨️' }[S.fc.kind] : ''}${S.rb ? '🌈' : ''}</span>` : ''}`;
    const t = game.team();
    if (t) {
      team.hidden = false;
      team.innerHTML = `<span>🤝 みんなの めあて</span><b>${Math.min(999, Math.floor((t.sum / t.target) * 100))}％</b><i><s style="width:${Math.min(100, (t.sum / t.target) * 100)}%"></s></i>`;
    }
  }
  const vg = {};
  const setGoal = () => {
    vg.node = S.goal;
    vg.from = S.goalFrom;
    vg.known = game.goalKnown();
  };
  setGoal(); // 見せている もくてきち（頭脳は 先に 進んでいる）
  function goalBar(p = S.turn, at = S.players[p].at) {
    if (vg.node < 0) {
      goal.hidden = true;
      return;
    }
    goal.hidden = false;
    const known = vg.known;
    const t = game.B.towns[game.B.nodes[vg.node].town];
    goal.classList.toggle('rid', !known);
    if (known) {
      const a = game.B.areas[t.area];
      const d = game.dist(vg.node, at);
      const max = Math.max(d, vg.from, 1);
      goal.innerHTML = `<div class="t">もくてきち　${nm(a)}</div><div class="n">${nm(t)}</div><div class="track"><span>あと</span><b>${d}</b><span>マス</span><span class="ln"><i style="width:${100 - (d / max) * 100}%"></i>${Array.from({ length: Math.max(0, Math.floor((max - 1) / 5)) }, (_, i) => `<s style="left:${100 - (((i + 1) * 5) / max) * 100}%"></s>`).join('')}</span></div>`;
    } else {
      goal.innerHTML = `<div class="t">なぞなぞの もくてきち（ヒント ${Math.min(S.hints, 3)}／3）</div><div class="n">${h.hints().map(R).join('<br>')}</div>`;
    }
  }
  function players() {
    const rk = game.ranking();
    pls.innerHTML = S.players
      .map((p) => {
        const r = rk.findIndex((x) => x.p === p.i) + 1;
        const fx =
          [
            S.pest.on === p.i ? (S.pest.sleep ? '😴' : '👛') : '',
            p.fx.slow ? '🐌' : '',
            p.fx.nori ? '🎵' : '',
            p.items.includes('rock') ? '🪨' : '',
            p.fx.pass ? '🎫' : '',
            p.fx.cat ? '🐱' : '',
            p.fx.sale ? '🏷️' : '',
            p.fx.dice ? '💨' : '',
            p.fx.seed ? '🌱' : '',
            p.fx.deal ? '🎀' : '',
            p.fx.study ? '📘' : '',
            p.bank ? '🐷' : '',
          ]
            .filter(Boolean)
            .slice(0, 3)
            .join('') + (p.friends.length ? `<i>🐾${p.friends.length}</i>` : '');
        return `<button class="pl${p.i === S.turn ? ' now' : ''}" data-p="${p.i}" data-snd="none" style="--c:${COLORS[p.i]}">${fimg(p.char, 'class="fc"')}<div><div class="nm">${p.name}${p.human ? '' : '（CPU）'}</div><div class="mo${shown[p.i] < 0 ? ' neg' : ''}">${money(shown[p.i])}</div></div>${S.players.length > 1 ? `<span class="rk r${r}">${r}<span style="font-size:.7em">い</span></span>` : ''}<span class="fx">${fx}</span></button>`;
      })
      .join('');
  }
  function count(p, to, ms = 450) {
    // 数字を ころがす
    const from = shown[p];
    const e = $(`.pl[data-p="${p}"] .mo`, pls);
    if (!e || from === to) {
      shown[p] = to;
      return;
    }
    const t0 = performance.now();
    const f = (t) => {
      const k = Math.min(1, (t - t0) / ms);
      shown[p] = Math.round(from + (to - from) * k);
      const q = $(`.pl[data-p="${p}"] .mo`, pls);
      if (q) {
        q.textContent = money(shown[p]);
        q.classList.toggle('neg', shown[p] < 0);
      }
      if (k < 1) requestAnimationFrame(f);
      else shown[p] = to;
    };
    requestAnimationFrame(f);
  }
  const all = () => {
    calendar();
    goalBar();
    players();
  };
  all();
  const setAct = (html, cls = '') => {
    act.className = `act ${cls}`;
    act.innerHTML = R(html);
    return act;
  };
  return { root, act, setAct, setGoal, all, calendar, goalBar, players, count, tools, shown };
}

// ふきだし（下に 出る ひとこと）
export function sayBox(root) {
  let cur = null;
  return {
    show(html, { char, emoji, color } = {}) {
      cur?.remove();
      cur = el(
        `<div class="say" style="--c:${color || '#fff'}">${char ? fimg(char) : emoji ? `<span class="em">${emoji}</span>` : ''}<div class="tx">${R(html)}</div></div>`,
      );
      root.append(cur);
    },
    hide() {
      cur?.remove();
      cur = null;
    },
  };
}
export function sheet(root, html, { side = false, cls = '', veil = true } = {}) {
  // まん中（または 右）の 紙
  const v = veil ? el('<div class="veil"></div>') : null;
  const s = el(`<div class="sheet ${side ? 'side' : ''} ${cls}" role="dialog">${html}</div>`);
  if (v) root.append(v);
  root.append(s);
  return {
    el: s,
    veil: v,
    close() {
      v?.remove();
      s.remove();
    },
  };
}
export function chart(players, history, { w = 640, h = 230 } = {}) {
  // そうしさんの 折れ線グラフ（4年生で ならう 形）
  const all = history.flat();
  const max = Math.max(...all, 100);
  const min = Math.min(...all, 0);
  const L = 86;
  const B = 30;
  const T = 16;
  const n = Math.max(...history.map((x) => x.length));
  const X = (i) => L + ((w - L - 26) * i) / Math.max(1, n - 1);
  const Y = (v) => T + (h - T - B) * (1 - (v - min) / (max - min || 1));
  const step = 10 ** Math.floor(Math.log10(max - min || 1));
  const st = (max - min) / step > 5 ? step * 2 : (max - min) / step < 2.5 ? step / 2 : step;
  const g = [];
  for (let v = Math.ceil(min / st) * st; v <= max; v += st) g.push(v);
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="そうしさんの うつりかわり">${g.map((v) => `<line x1="${L}" x2="${w - 18}" y1="${Y(v)}" y2="${Y(v)}" stroke="#e8dfc6"/><text x="${L - 8}" y="${Y(v) + 4}" font-size="13" text-anchor="end" fill="#6b7690">${yen(v, false)}</text>`).join('')}${Array.from({ length: n }, (_, i) => `<text x="${X(i)}" y="${h - 9}" font-size="13" text-anchor="middle" fill="#6b7690">${i ? `${i}年目` : 'はじめ'}</text>`).join('')}${history.map((l, p) => `<polyline points="${l.map((v, i) => `${X(i)},${Y(v)}`).join(' ')}" fill="none" stroke="${COLORS[p]}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>${l.map((v, i) => `<circle cx="${X(i)}" cy="${Y(v)}" r="5" fill="#fff" stroke="${COLORS[p]}" stroke-width="3"/>`).join('')}`).join('')}</svg>`;
}
// 地図 ぜんぶの 形：→ { full（見える はんい）, path（県・国ごとの path。data-a＝id） }。世界は 日本が まん中より 左に くる ように まわす
export function mapPaths(D, geo) {
  const W = D.id === 'world';
  const k = W ? 1 : 0.81;
  const full = W ? [-26, -72, 356, 130] : [122.5 * k, -46, 24 * k, 22.4];
  const path = Object.entries(geo.areas)
    .map(([id, ps]) => {
      const a = D.areas.find((x) => String(x.geo) === id);
      return `<path ${a ? `data-a="${a.id}"` : ''} d="${ps
        .map((p) => {
          const m = p[0].reduce((q, c) => q + c[0], 0) / p[0].length;
          const add = W && m < -30 ? 360 : 0;
          return `M${p[0].map((c) => `${((c[0] + add) * k).toFixed(2)} ${(-c[1]).toFixed(2)}`).join('L')}Z`;
        })
        .join('')}"/>`;
    })
    .join('');
  const seen = new Set(
    Object.entries(geo.areas).flatMap(([id, ps]) =>
      Math.max(
        ...ps.map((p) => {
          const x = p[0].map((c) => c[0]);
          const y = p[0].map((c) => c[1]);
          return Math.max(Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y));
        }),
      ) > 1.6 || !W
        ? [id]
        : [],
    ),
  );
  const dots = W
    ? D.areas
        .filter((a) => !seen.has(String(a.geo)))
        .map((a) => {
          const t = D.towns.find((q) => q.area === a.id);
          return t
            ? `<circle data-a="${a.id}" cx="${((t.lon < -30 ? t.lon + 360 : t.lon) * k).toFixed(2)}" cy="${(-t.lat).toFixed(2)}" r="2.2"/>`
            : '';
        })
        .join('')
    : '';
  return { full, path, dots, k };
}
export function shapeSVG(polys, sphere) {
  // 県・国の 形（クイズ）
  let list = polys.map((p) => p[0]);
  const box = (r) => [
    Math.min(...r.map((q) => q[0])),
    Math.min(...r.map((q) => q[1])),
    Math.max(...r.map((q) => q[0])),
    Math.max(...r.map((q) => q[1])),
  ];
  const area = (r) => {
    const b = box(r);
    return (b[2] - b[0]) * (b[3] - b[1]);
  };
  const big = Math.max(...list.map(area));
  const main = list.find((r) => area(r) === big);
  const mb = box(main);
  const far = (r) => {
    const b = box(r);
    const d = Math.max(0, b[0] - mb[2], mb[0] - b[2], b[1] - mb[3], mb[1] - b[3]);
    return d > Math.max(mb[2] - mb[0], mb[3] - mb[1]) * (sphere ? 0.5 : 1.1);
  };
  list = list.filter((r) => area(r) > big * 0.004 && !far(r));
  const a = list.map(box);
  const b = [
    Math.min(...a.map((q) => q[0])),
    Math.min(...a.map((q) => q[1])),
    Math.max(...a.map((q) => q[2])),
    Math.max(...a.map((q) => q[3])),
  ];
  const c = Math.cos((((b[1] + b[3]) / 2) * Math.PI) / 180);
  const W = (b[2] - b[0]) * c;
  const H = b[3] - b[1];
  const k = 200 / Math.max(W, H);
  return `<svg class="shape" viewBox="-6 -6 ${W * k + 12} ${H * k + 12}" role="img" aria-label="もんだいの 形"><path d="${list.map((r) => `M${r.map((q) => `${((q[0] - b[0]) * c * k).toFixed(1)} ${((b[3] - q[1]) * k).toFixed(1)}`).join('L')}Z`).join('')}" fill="#5cc46b" stroke="#14213a" stroke-width="3" stroke-linejoin="round"/></svg>`;
}
export async function wipe(mid) {
  const w = $('#wipe');
  w.classList.add('on');
  await new Promise((r) => setTimeout(r, 380));
  try {
    await mid?.();
  } finally {
    await new Promise((r) => setTimeout(r, 120));
    w.classList.remove('on');
  }
}
export function toast(html, ms = 1500, cls = '') {
  let n = $('#panel .notes');
  if (!n) {
    n = el('<div class="notes"></div>');
    $('#panel').append(n);
  }
  const t = el(`<div class="toast ${cls}">${R(html)}</div>`);
  n.append(t);
  while (n.children.length > 3) n.firstElementChild.remove();
  setTimeout(() => t.remove(), ms);
}
