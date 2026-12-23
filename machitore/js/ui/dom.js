// 画面の部品（HTML）：ふりがな・顔・上の表示・ふきだし・ボタン。ゲームのルールは知らない
import { formatMoney, SEASON_OF_MONTH } from '../config.js';
import { CHARACTERS, PLAYER_COLORS } from '../characters.js';
import { sfx as SE } from '../sound/sound.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const ruby = (s) => String(s ?? '').replace(/\{([^|{}]+)\|([^{}]+)\}/g, '<ruby>$1<rt>$2</rt></ruby>'); // {漢字|かな} →ふりがな
export const nameWithKana = (t) =>
  /^[ァ-ヶー・ぁ-んA-Za-z. ]+$/.test(t.name) ? t.name : `<ruby>${t.name}<rt>${t.kana}</rt></ruby>`;
export const landmarkPhotoUrl = (id) => new URL(`../../img/lm_${id}.webp`, import.meta.url).href; // ランドマークの写真
export const faceUrl = (c) => new URL(`../../img/face_${c}.webp`, import.meta.url).href;
export const faceImage = (c, x = '') => `<img src="${faceUrl(c)}" alt="${CHARACTERS[c].name}" ${x} draggable="false">`;
export function htmlToElement(html) {
  const t = document.createElement('template');
  t.innerHTML = ruby(html).trim();
  return t.content.firstElementChild;
}
export const SEASON_ICON = ['🌸', '🌻', '🍁', '⛄'];
export const money = (v) => formatMoney(v);

// ボタンの音・二度押しをふせぐ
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
  const { state } = game;
  root.innerHTML = '';
  root.hidden = false;
  const cal = htmlToElement('<button class="cal" data-snd="none" aria-label="ことしの できごと"></button>');
  const goal = htmlToElement('<button class="goalBar" data-snd="none" aria-label="もくてきちを くわしく"></button>');
  const pls = htmlToElement('<div class="pls"></div>');
  const act = htmlToElement('<div class="act"></div>');
  const team = htmlToElement('<div class="team" hidden></div>');
  const tools = htmlToElement(
    `<div class="tools"><button class="ic" data-t="emo" aria-label="スタンプ"><span>😀</span></button><button class="ic" data-t="map" aria-label="ちず"><span>🗺️</span><small>ちず</small></button><button class="ic" data-t="fast" aria-label="はやさ"><span>⏩</span><small></small></button><button class="ic" data-t="menu" aria-label="メニュー"><span>☰</span></button></div>`,
  );
  root.append(cal, goal, pls, tools, act);
  if (state.opts.coop) pls.before(team);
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
  const shown = state.players.map((p) => p.money);
  function calendar() {
    const left = (state.opts.years - state.year) * 12 + ((3 - state.month + 12) % 12) + 1;
    cal.innerHTML = `<span class="se">${SEASON_ICON[SEASON_OF_MONTH[state.month - 1]]}</span><div><div class="mon"><b>${state.month}</b>月 <small style="display:inline">${state.year}年目</small></div><div class="bar"><i style="width:${100 - (left / (state.opts.years * 12)) * 100}%"></i></div><small>のこり ${left}か月</small></div>${state.news || state.fc || state.rb ? `<span class="yB">${state.news ? '📰' : ''}${state.fc ? { typhoon: '🌀', rain: '🌧️', snow: '🌨️' }[state.fc.kind] : ''}${state.rb ? '🌈' : ''}</span>` : ''}`;
    const t = game.team();
    if (t) {
      team.hidden = false;
      team.innerHTML = `<span>🤝 みんなの めあて</span><b>${Math.min(999, Math.floor((t.sum / t.target) * 100))}％</b><i><s style="width:${Math.min(100, (t.sum / t.target) * 100)}%"></s></i>`;
    }
  }
  const vg = {};
  const setGoal = () => {
    vg.node = state.goal;
    vg.from = state.goalFrom;
    vg.known = game.goalKnown();
  };
  setGoal(); // 見せているもくてきち（頭脳は先に進んでいる）
  function goalBar(p = state.turn, at = state.players[p].at) {
    if (vg.node < 0) {
      goal.hidden = true;
      return;
    }
    goal.hidden = false;
    const known = vg.known;
    const t = game.board.towns[game.board.nodes[vg.node].town];
    goal.classList.toggle('rid', !known);
    if (known) {
      const a = game.board.areas[t.area];
      const d = game.dist(vg.node, at);
      const max = Math.max(d, vg.from, 1);
      goal.innerHTML = `<div class="t">もくてきち　${nameWithKana(a)}</div><div class="n">${nameWithKana(t)}</div><div class="track"><span>あと</span><b>${d}</b><span>マス</span><span class="ln"><i style="width:${100 - (d / max) * 100}%"></i>${Array.from({ length: Math.max(0, Math.floor((max - 1) / 5)) }, (_, i) => `<s style="left:${100 - (((i + 1) * 5) / max) * 100}%"></s>`).join('')}</span></div>`;
    } else {
      goal.innerHTML = `<div class="t">なぞなぞの もくてきち（ヒント ${Math.min(state.hints, 3)}／3）</div><div class="n">${h.hints().map(ruby).join('<br>')}</div>`;
    }
  }
  function players() {
    const rk = game.ranking();
    pls.innerHTML = state.players
      .map((p) => {
        const r = rk.findIndex((x) => x.p === p.i) + 1;
        const fx =
          [
            state.pest.on === p.i ? (state.pest.sleep ? '😴' : '👛') : '',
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
        return `<button class="pl${p.i === state.turn ? ' now' : ''}" data-p="${p.i}" data-snd="none" style="--c:${PLAYER_COLORS[p.i]}">${faceImage(p.char, 'class="fc"')}<div><div class="nm">${p.name}${p.human ? '' : '（CPU）'}</div><div class="mo${shown[p.i] < 0 ? ' neg' : ''}">${money(shown[p.i])}</div></div>${state.players.length > 1 ? `<span class="rk r${r}">${r}<span style="font-size:.7em">い</span></span>` : ''}<span class="fx">${fx}</span></button>`;
      })
      .join('');
  }
  function count(p, to, ms = 450) {
    // 数字をころがす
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
    act.innerHTML = ruby(html);
    return act;
  };
  return { root, act, setAct, setGoal, all, calendar, goalBar, players, count, tools, shown };
}

// ふきだし（下に出るひとこと）
export function sayBox(root) {
  let cur = null;
  return {
    show(html, { char, emoji, color } = {}) {
      cur?.remove();
      cur = htmlToElement(
        `<div class="say" style="--c:${color || '#fff'}">${char ? faceImage(char) : emoji ? `<span class="em">${emoji}</span>` : ''}<div class="tx">${ruby(html)}</div></div>`,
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
  // まん中（または右）の紙
  const v = veil ? htmlToElement('<div class="veil"></div>') : null;
  const s = htmlToElement(`<div class="sheet ${side ? 'side' : ''} ${cls}" role="dialog">${html}</div>`);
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
  // そうしさんの折れ線グラフ（4年生でならう形）
  const all = history.flat();
  const max = Math.max(...all, 100);
  const min = Math.min(...all, 0);
  const L = 86;
  const board = 30;
  const T = 16;
  const n = Math.max(...history.map((x) => x.length));
  const X = (i) => L + ((w - L - 26) * i) / Math.max(1, n - 1);
  const Y = (v) => T + (h - T - board) * (1 - (v - min) / (max - min || 1));
  const step = 10 ** Math.floor(Math.log10(max - min || 1));
  const st = (max - min) / step > 5 ? step * 2 : (max - min) / step < 2.5 ? step / 2 : step;
  const g = [];
  for (let v = Math.ceil(min / st) * st; v <= max; v += st) g.push(v);
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="そうしさんの うつりかわり">${g.map((v) => `<line x1="${L}" x2="${w - 18}" y1="${Y(v)}" y2="${Y(v)}" stroke="#e8dfc6"/><text x="${L - 8}" y="${Y(v) + 4}" font-size="13" text-anchor="end" fill="#6b7690">${formatMoney(v, false)}</text>`).join('')}${Array.from({ length: n }, (_, i) => `<text x="${X(i)}" y="${h - 9}" font-size="13" text-anchor="middle" fill="#6b7690">${i ? `${i}年目` : 'はじめ'}</text>`).join('')}${history.map((l, p) => `<polyline points="${l.map((v, i) => `${X(i)},${Y(v)}`).join(' ')}" fill="none" stroke="${PLAYER_COLORS[p]}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>${l.map((v, i) => `<circle cx="${X(i)}" cy="${Y(v)}" r="5" fill="#fff" stroke="${PLAYER_COLORS[p]}" stroke-width="3"/>`).join('')}`).join('')}</svg>`;
}
// 地図ぜんぶの形：→ { full（見えるはんい）, path（県・国ごとの path。data-a＝id） }。世界は日本がまん中より左にくるようにまわす
export function mapPaths(mapData, geo) {
  const W = mapData.id === 'world';
  const k = W ? 1 : 0.81;
  const full = W ? [-26, -72, 356, 130] : [122.5 * k, -46, 24 * k, 22.4];
  const path = Object.entries(geo.areas)
    .map(([id, ps]) => {
      const a = mapData.areas.find((x) => String(x.geo) === id);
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
    ? mapData.areas
        .filter((a) => !seen.has(String(a.geo)))
        .map((a) => {
          const t = mapData.towns.find((q) => q.area === a.id);
          return t
            ? `<circle data-a="${a.id}" cx="${((t.lon < -30 ? t.lon + 360 : t.lon) * k).toFixed(2)}" cy="${(-t.lat).toFixed(2)}" r="2.2"/>`
            : '';
        })
        .join('')
    : '';
  return { full, path, dots, k };
}
export function shapeSVG(polys, sphere) {
  // 県・国の形（クイズ）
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
  const happenings = b[3] - b[1];
  const k = 200 / Math.max(W, happenings);
  return `<svg class="shape" viewBox="-6 -6 ${W * k + 12} ${happenings * k + 12}" role="img" aria-label="もんだいの 形"><path d="${list.map((r) => `M${r.map((q) => `${((q[0] - b[0]) * c * k).toFixed(1)} ${((b[3] - q[1]) * k).toFixed(1)}`).join('L')}Z`).join('')}" fill="#5cc46b" stroke="#14213a" stroke-width="3" stroke-linejoin="round"/></svg>`;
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
    n = htmlToElement('<div class="notes"></div>');
    $('#panel').append(n);
  }
  const t = htmlToElement(`<div class="toast ${cls}">${ruby(html)}</div>`);
  n.append(t);
  while (n.children.length > 3) n.firstElementChild.remove();
  setTimeout(() => t.remove(), ms);
}
