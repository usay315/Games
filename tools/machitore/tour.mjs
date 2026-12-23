// まちトレ！の画面の自動巡回：タイトル→マップ→じゅんび→ずかん→クイズ→遊ぶ→けっさん→けっかを、画面の大きさ 6つでじっさいにさわって撮る
//   node tools/machitore/tour.mjs [--only ipad-land,phone-port] [--map japan|world] [--part a|b|c|d|e|f|g|h] [--out フォルダ]
// ・a ＝はじめからけっかまでの流れ、b ＝つづき・ずかんのタブ・えき作り・じゅんび、c ＝カプセル屋・天気・新しいカプセル・出来事のカード・みんなで、d ＝れんしゅう、e ＝じゃんけん・クイズ大会・スタンプ・きっぷ・けっせん、f ＝白地図・空港・温泉、g ＝なぜここ？・旅のしおり・白地図の紙・本当に行った！・はじめての人のひとこと（言わなければぜんぶ）
// ・見ること：ボタンが画面の外・重なり・上に物・小さいボタン・文字の切れ・ふりがなのないむずかしい漢字・エラー・描く回数と三角形
// ・検査の中身（audit）はテニスの巡回（tools/pipeline/lib/tour.mjs）と同じもの。6つを 2つずつ同時に進めて、1分ほど
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startServer, routeCDN } from '../pipeline/lib/server.mjs';
import { launch } from '../pipeline/lib/shots.mjs';
import { VIEWPORTS, TAP_MIN, audit } from '../pipeline/lib/tour.mjs';
import { KANJI_G1, KANJI_G2 } from '../pipeline/lib/kanji.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i < 0 ? d : process.argv[i + 1];
};
const OUT = path.resolve(arg('out', path.join(ROOT, 'assets/_report/machitore')));
const only = arg('only', '')?.split(',').filter(Boolean);
const LIMIT = { calls: 180, triangles: 400000 }; // 1コマに描く量のめやす

// ふりがな（ruby）のない漢字をさがす（ページの中で動く）
const bareKanji = (ok) => {
  const s = new Set(ok);
  const out = {};
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) {
    const p = n.parentElement;
    if (!p || p.closest('script,style,noscript,ruby,.adult,.cap') || !p.getClientRects().length) continue;
    for (const c of n.textContent) {
      if (/[\u4e00-\u9fff]/.test(c) && !s.has(c)) out[c] = n.textContent.trim().slice(0, 24);
    }
  }
  return out;
};

// ずかん・きろく・じぶんのえき・つづき 3つが入った端末（b のじゅんび。ページの中で動く）
const RICH = () => {
  const set = (k, v) => localStorage.setItem(`machitore.${k}`, JSON.stringify(v));
  const of = (l) => Object.fromEntries(l.map((k) => [k, 2]));
  set('zukan', {
    towns: of(['japan:sapporo', 'japan:aomori', 'japan:himeji', 'world:paris', 'world:cairo', 'world:tokyo']),
    shops: of(['japan:sapporo:0', 'japan:aomori:1', 'world:paris:0']),
    marks: of(['japan:himeji', 'world:paris']),
    items: of(['dice2', 'charm', 'tic3', 'air']),
    fests: of(['japan:aomori']),
    locals: of(['japan:akita', 'japan:aomori', 'world:france']),
    friends: of([]),
    trios: {},
    wins: 2,
    plays: 5,
  });
  set('rec', {
    best: {
      'japan:1': { w: 45200, name: 'ユウ', char: 'yu', d: '2026/12/20' },
      'world:3': { w: 182300, name: 'リン', char: 'rin', d: '2026/12/21' },
    },
    top: {
      arrived: { v: 4, name: 'ユウ', char: 'yu', d: '2026/12/20' },
      shops: { v: 12, name: 'ユウ', char: 'yu', d: '2026/12/20' },
    },
    log: [
      {
        d: '2026/12/21',
        map: 'japan',
        years: 1,
        coop: 0,
        rank: [
          { c: 'yu', n: 'ユウ', w: 45200, h: true },
          { c: 'gaku', n: 'ガク', w: 30100 },
          { c: 'rin', n: 'リン', w: 22000 },
          { c: 'king', n: 'キング', w: 18000 },
        ],
      },
      { d: '2026/12/20', map: 'world', years: 3, coop: 2, ok: true, rank: [{ c: 'yu', n: 'ユウ', w: 45200, h: true }] },
    ],
    coop: 1,
    abroad: 0,
    rainbow: 1,
    safe: 1,
    dream: 0,
    star: 1,
    perfect: 0,
  });
  set('medals', { play1: 1, win1: 1, star1: 1, rainbow: 1, coop: 1 });
  set('settings', { pace: 1.6, cpu: 'fast', guide: 'auto' });
  set('feat', { store: 1, rainbow: 1 });
  set('tix', { n: 9, all: 14, have: { 'd-berry': 1, 't-sea': 1 }, on: { dice: 'd-berry' } });
  set('mine', [
    {
      id: 'my1',
      mine: true,
      map: 'japan',
      area: 'nagano',
      name: 'ひみつきち',
      kana: 'ひみつきち',
      lon: 137.9,
      lat: 35.8,
      fact: '「ひみつきち」は、自分で 作った えき。',
      hint: 'だれかが 作った えき',
      shops: [
        ['🍞', 'パンや', 'food', 1],
        ['📚', 'ほんや', 'make', 2],
        ['🎡', 'ゆうえんち', 'sight', 3],
      ],
    },
  ]);
};
// 出ているものに 1つ答える（ページの中で動く）
const STEP = () => {
  const c = (q) => {
    const e = document.querySelector(q);
    if (e && !e.disabled) {
      e.click();
      return true;
    }
    return false;
  };
  if (
    c('[data-n]') ||
    c('[data-h]') ||
    c('.qz .ch') ||
    c('.sheet.town [data-buy]:not(:disabled)') ||
    c('.sheet.town [data-a="leave"]') ||
    c('[data-a="go"]') ||
    c('[data-chip]') ||
    c('.act [data-a="roll"]')
  ) {
    return;
  }
  if (document.querySelector('.act.mv')) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
  else c('.sheet:not(.les) .btn');
};
async function visit(b, url, vp, map, part) {
  const ctx = await b.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: 1,
    hasTouch: vp.touch,
    isMobile: !!vp.mobile,
    reducedMotion: 'reduce',
  });
  await routeCDN(ctx);
  const p = await ctx.newPage();
  const rows = [];
  const errors = [];
  p.setDefaultTimeout(20000);
  p.on('pageerror', (e) => errors.push(String(e.message)));
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await p.addInitScript(
    part !== 'a'
      ? RICH
      : () => {
          localStorage.setItem(
            'machitore.zukan',
            JSON.stringify({
              towns: { 'japan:sapporo': 3, 'japan:aomori': 2 },
              shops: {},
              marks: { 'japan:himeji': 1, 'world:paris': 1 },
              wins: 2,
              plays: 5,
            }),
          );
          localStorage.setItem('machitore.settings', JSON.stringify({ pace: 1.6, cpu: 'fast', guide: 'auto' }));
        },
  );
  await p.goto(`${url}/machitore/index.html?q=low&speed=60`);
  await p.waitForFunction('window.__mt?.ready', null, { timeout: 60000 });
  const go = (k, a) =>
    p.evaluate(
      ([k, a]) => {
        window.__mt.go(k, a);
      },
      [k, a],
    );
  const tap = (q) =>
    p.evaluate((q) => {
      const e = document.querySelector(q);
      if (!e) throw new Error(`ない：${q}`);
      e.click();
    }, q);
  const wait = (ms) => p.waitForTimeout(ms);
  const shot = async (name) => {
    await wait(260);
    await p.screenshot({ path: path.join(OUT, `${vp.id}-${name}.png`) });
    await p.evaluate(() => {
      const l = [...document.querySelectorAll('#panel .sheet')];
      l.at(-1)?.classList.add('overlay');
    });
    const a = await p.evaluate(audit, { okStr: [], tap: TAP_MIN });
    const k = await p.evaluate(bareKanji, [...KANJI_G1, ...KANJI_G2, ...'億兆']);
    await p.evaluate(() => document.querySelectorAll('.overlay').forEach((e) => e.classList.remove('overlay')));
    const r = await p.evaluate(() => {
      const i = window.__mt.play?.stage.renderer.info.render;
      return i ? { calls: i.calls, triangles: i.triangles } : null;
    });
    rows.push({ screen: name, ...a, kanji: k, render: r });
  };
  const x = () => tap('#panel .sheet [data-x]');
  const tab = async (k, n) => {
    await tap(`[data-tab="${k}"]`);
    await p.waitForSelector(`.tabs .on[data-tab="${k}"]`);
    await shot(n);
  };
  try {
    if (part === 'd') {
      // れんしゅう：さいしょから「れんしゅうおわり」まで、じっさいにさわって進む
      await go('lesson');
      await p.waitForSelector('.coach', { timeout: 40000 });
      await p.waitForSelector('[data-a="roll"]', { timeout: 20000 });
      await shot('d01-lesson-roll');
      const seen = {};
      const t0 = Date.now();
      while (Date.now() - t0 < 45000 && !(await p.$('.sheet.les'))) {
        const n = await p.evaluate(() =>
          document.querySelector('.coach')
            ? document.querySelector('.sheet.town')
              ? 'shop'
              : document.querySelector('.act.mv')
                ? 'move'
                : null
            : null,
        );
        if (n && !seen[n]) {
          seen[n] = 1;
          await shot(`d02-lesson-${n}`);
        }
        await p.evaluate(STEP);
        await wait(70);
      }
      await p.waitForSelector('.sheet.les', { timeout: 2000 });
      await shot('d03-lesson-end');
      await tap('.sheet.les [data-r="mode"]');
      await p.waitForSelector('.mode', { timeout: 20000 });
      errors.push(...(await p.evaluate('window.__mt?.errors || []').catch(() => [])));
      await ctx.close();
      return { vp, part, rows, errors: [...new Set(errors)] };
    }
    if (part === 'h') {
      // 自由研究ノート・遊びのようす・はやさしらべ・画質
      await p.evaluate(async () => {
        const [{ createGame }, { chooseAction }, J, W, pf, { createPlayLog }] = await Promise.all([
          import('./js/rules/engine.js'),
          import('./js/rules/cpu.js'),
          import('./data/japan.js'),
          import('./data/world.js'),
          import('./js/save/profile.js'),
          import('./js/play/play-log.js'),
        ]);
        const N = [
          ['yu', 'ユウ'],
          ['rin', 'リン'],
          ['gaku', 'ガク'],
          ['king', 'キング'],
        ];
        [
          [J, 1, 2],
          [W, 1, 4],
          [J, 3, 4],
          [W, 1, 2],
          [J, 1, 3],
        ].forEach(([mapData, years, n], i) => {
          const g = createGame(mapData.default, {
            seed: 30 + i,
            years,
            players: N.slice(0, n).map(([char, name], k) => ({ char, name, human: k < 2 })),
          });
          const w = createPlayLog(g.state, { day: new Date(2026, 6, 20 + i) });
          let t = 0;
          while (g.state.phase !== 'over') {
            const p = g.state.turn;
            const mv = g.state.phase === 'move';
            if (p < 2 && ['roll', 'move'].includes(g.state.phase)) w.act(p, i === 4 && !p ? 40000 : 6000);
            if (mv && p < 2) w.end();
            for (const e of g.apply(chooseAction(g))) {
              if (e.type === 'turn') w.turn(e.p, g.state);
              if (e.type === 'money' && e.why === 'goal') w.goal();
              if (e.type === 'buy' && e.p < 2) {
                g.hear(e.p, e.shop);
                w.hear(e.p, t);
                w.shut((t += i === 4 ? 900 : 5000));
              }
            }
            w.time(9000);
          }
          w.note(true);
          w.note(i !== 4);
          w.over();
          pf.addTrip(g, new Date(2026, 6, 20 + i));
        });
        localStorage.setItem('machitore.ztab', '"rec"');
      });
      await go('zukan');
      await p.waitForSelector('[data-note]');
      await shot('h01-rec');
      await tap('[data-note]');
      await p.waitForSelector('.shi .paper.pE');
      await shot('h02-note');
      const bad = () =>
        p.evaluate(() =>
          [...document.querySelectorAll('.shi .paper')].flatMap((q, i) =>
            q.scrollHeight - q.clientHeight > 1 || q.scrollWidth - q.clientWidth > 1 ? [i + 1] : [],
          ),
        );
      const pages = () => p.evaluate(() => document.querySelectorAll('#paper > .paper').length);
      for (const [m, n] of [
        ['no', 7],
        ['japan', 8],
        ['world', 8],
        ['both', 9],
      ]) {
        await tap(`.shi [data-seg="map"] [data-v="${m}"]`);
        const l = await bad();
        const k = await pages();
        if (l.length) errors.push(`ノートが A4に 入らない（${m}）：${l}ページ`);
        if (k !== n) errors.push(`ノートの まい数が ちがう（${m}）：${k}／${n}`);
      }
      await p.evaluate(() => {
        const q = document.querySelector('.shi .paper.pE').closest('.pBox');
        q.scrollIntoView({ block: 'start' });
      });
      await shot('h03-note-end');
      for (const i of [0, 2, 3, 4]) await tap(`[data-pick] [data-p="${i}"]`);
      if ((await pages()) !== 5) errors.push('ノートの まい数が へらない');
      if ((await bad()).length) errors.push('ノート（1つだけ）が A4に 入らない');
      await p.evaluate(() => {
        document.querySelector('.shi').scrollTop = 0;
      });
      await shot('h04-note-one');
      await tap('.shi [data-x]');
      await go('opt');
      await p.waitForSelector('[data-spd]');
      await p.evaluate(() => document.querySelector('[data-del]').scrollIntoView({ block: 'end' }));
      await shot('h05-option');
      await tap('[data-wat]');
      await p.waitForSelector('.wtP');
      await shot('h06-watch');
      await tap('.wtC [data-i="1"]');
      await shot('h07-watch-ok');
      await x();
      await tap('[data-spd]');
      await p.waitForSelector('[data-m="japan"]');
      await shot('h08-speed-pick');
      if (['ipad-land', 'phone-port'].includes(vp.id)) {
        await tap(`.sheet [data-m="${map}"]`);
        await p.waitForSelector('.spdN');
        await wait(2500);
        await shot('h09-speed-run');
        await p.waitForSelector('.spdP', { timeout: 90000 });
        await wait(500);
      } else {
        const z = (fps, low) => ({ fps, low, n: 99 });
        await x();
        await p.evaluate((r) => localStorage.setItem('machitore.speed', JSON.stringify(r)), {
          d: '2026-12-23',
          map,
          res: { dice: z(59, 52), go: z(41, 28), map: z(24, 15) },
          gfx: { dpr: 1.65, shadow: true, low: false },
          draw: [166, 514581],
          size: [vp.width, vp.height],
          dpr: 2,
        });
        await tap('[data-spd]');
        await tap('[data-old]');
        await p.waitForSelector('.spdP');
      }
      await shot('h10-speed');
      await tap('[data-cp]');
      await wait(200);
      if (!/うつしました|えらんで/.test(await p.textContent('.sheet [data-cp]'))) errors.push('コピーが できない');
      await tap('[data-li]');
      if ((await p.evaluate(() => JSON.parse(localStorage.getItem('machitore.settings')).gfx)) !== 'light') {
        errors.push('画質が かわらない');
      }
      errors.push(...(await p.evaluate('window.__mt?.errors || []').catch(() => [])));
      await ctx.close();
      return { vp, part, rows, errors: [...new Set(errors)] };
    }
    if (part !== 'a') {
      // つづき 3つ：①お店の画面（カプセル屋のまち）②さいころの前（天気・わける・新しいカプセル）③「みんなで」のおわる直前
      const ids = await p.evaluate(
        async ([map, part]) => {
          const [{ createGame }, { chooseAction }, mapData] = await Promise.all([
            import('./js/rules/engine.js'),
            import('./js/rules/cpu.js'),
            import(`./data/${map}.js`),
          ]);
          const mk = (o) =>
            createGame(mapData.default, {
              seed: 5,
              years: 3,
              feat: 'all',
              custom: JSON.parse(localStorage.getItem('machitore.mine')).filter((t) => t.map === map),
              players: [
                { char: 'yu', name: 'ユウ', human: true, quizLv: 1, skin: 'sakura' },
                { char: 'gaku', name: 'ガク', level: 'easy' },
                { char: 'rin', name: 'リン', human: true },
                { char: 'king', name: 'キング', level: 'hard' },
              ],
              ...o,
            });
          const F = mapData.default.friends.map((f) => f.town);
          const T = mapData.default.trios[0];
          const roll = (g, m) => {
            while (!(g.state.month === m && g.state.turn === 0 && g.state.phase === 'roll')) g.apply(chooseAction(g));
          };
          const put = (k, g) =>
            localStorage.setItem(`machitore.${k}`, JSON.stringify({ ...g.state, savedAt: Date.now() }));
          const a = mk({});
          roll(a, 6);
          {
            const p = a.state.players[0];
            const n =
              [...a.board.stores].find((k) => a.board.nodes[k].dream == null && F.includes(a.board.nodes[k].town)) ??
              [...a.board.stores][0];
            Object.assign(p, { at: n, money: 5200, items: ['dice2', 'air', 'phone'] });
            for (const i of a.board.nodes[n].shops.slice(0, 1)) a.state.shops[i] = { o: 0, l: 1 };
            a.state.phase = 'shop';
            a.state.pend = { grown: [], bought: 0, stock: a.happenings.stock(n) };
            put('save', a);
          }
          const c = mk({});
          roll(c, 8);
          {
            const p = c.state.players[0];
            const i = c.board.shops.findIndex((s) => s.cat === 'farm');
            Object.assign(p, {
              money: 9000,
              items: ['air', 'phone', 'mirror', 'bell'],
              friends: F.slice(0, 3),
              bank: 500,
            });
            c.state.shops[i].o = 0;
            c.state.shops[i].l = 2;
            c.state.fc = {
              kind: 'typhoon',
              region: c.board.towns[c.board.shops[i].town].region,
              m: 9,
              odds: 7,
              safe: [],
            };
            c.state.players[2].items = ['dice3'];
            put('save2', c);
          }
          const d = mk({ years: 1, coop: 1 });
          while (!(d.state.month === 3 && d.state.turn === 0 && d.state.phase === 'roll')) d.apply(chooseAction(d));
          d.state.players[0].money = Math.max(1500, d.state.players[0].money);
          put('save3', d); // 持ち金が少ないと「わける」ボタンが出ない
          if (part === 'e') {
            // クイズ大会のとちゅう・じゃんけんのとちゅう
            const h = mk({ seed: 8 });
            const r = Math.random;
            for (let i = 0; i < 9000 && h.state.phase !== 'cup'; i++) h.apply(chooseAction(h));
            void r;
            if (h.state.phase === 'cup') put('save', h);
            const j = mk({ seed: 9 });
            roll(j, 7);
            j.state.players[2].at = j.state.players[0].at;
            j.state.players[0].money = 3000;
            j.state.phase = 'janken';
            j.state.pend = { q: 2, exact: false };
            put('save3', j);
            c.state.players[0].items = ['rock', 'dice2'];
            c.state.players[0].fx.nori = 3;
            put('save2', c);
          }
          if (part === 'f') {
            // 空港のマス・温泉のマスの手前
            const h = mk({ seed: 11 });
            const n = h.board.nodes.find((q) => q.kind === 'airport');
            roll(h, 6);
            Object.assign(h.state.players[0], { at: n.i, money: 9000 });
            h.state.phase = 'airport';
            h.state.pend = null;
            put('save', h);
            const j = mk({ seed: 12 });
            const o = j.board.nodes.find((q) => q.kind === 'onsen');
            roll(j, 1);
            j.state.players[0].at = o.to[0].n;
            put('save2', j);
          }
          return {
            onsen: c.board.nodes.find((q) => q.kind === 'onsen').spot,
            shops: c.board.shops.slice(0, 40).map((s) => s.i),
            friend: F[0],
            area: mapData.default.events[3].area,
            area2: mapData.default.events[3].area,
            trio: T.id,
            tt: T.towns,
            boom: 'fish',
            region: mapData.default.regions[2].id,
          };
        },
        [map, part],
      );
      const show = async (e, q, name) => {
        await p.evaluate((e) => {
          const P = window.__mt.play;
          window.__ok = 0;
          P.hud.setAct('');
          window.__sp ||= Object.getOwnPropertyDescriptor(P.stage, 'speed');
          P.stage.speed = 0.12;
          Object.defineProperty(P.stage, 'speed', { get: () => 0.12, set() {}, configurable: true });
          P.present([e]).then(() => {
            window.__ok = 1;
          });
        }, e);
        await p.waitForSelector(q, { timeout: 70000 });
        await wait(200);
        await shot(name);
        await p.evaluate(() => {
          const T = window.__mt.play.stage;
          Object.defineProperty(T, 'speed', window.__sp);
          T.speed = 60;
        });
        for (let i = 0; i < 60 && !(await p.evaluate('window.__ok')); i++) {
          await p.evaluate(() => document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
          await wait(80);
        }
      };
      if (part === 'e') {
        await go('tix');
        await p.waitForSelector('.tixL');
        await shot('e01-tickets');
        await tap('[data-g="t-sakura"]');
        await shot('e02-ticket-ask');
        await go('title');
        await p.waitForSelector('.title');
        await go('resume', 0);
        await p.waitForSelector('.qz .ch', { timeout: 40000 });
        await shot('e03-cup-quiz');
        await go('title');
        await p.waitForSelector('.title');
        await go('resume', 2);
        await p.waitForSelector('.janB', { timeout: 40000 });
        await shot('e04-janken-ask');
        await tap('[data-h="0"]');
        await wait(200);
        await p.waitForSelector('.janB');
        await shot('e05-janken-ask2');
        await go('title');
        await p.waitForSelector('.title');
        await go('resume', 1);
        await p.waitForSelector('[data-a="roll"]', { timeout: 40000 });
        await tap('[data-t="emo"]');
        await p.waitForSelector('.emoT');
        await shot('e06-emote');
        await tap('[data-e="0"]');
        await p.waitForSelector('.emoB');
        await wait(150);
        await shot('e07-emote-on');
        await show({ type: 'janken', p: 0, q: 1, a: 0, b: 1, win: 0, n: 1, end: true }, '.janV', 'e08-janken');
        await show({ type: 'cup', act: 'open', year: 1 }, '.shout', 'e09-cup-open');
        await show(
          { type: 'cup', act: 'end', all: true, rows: [0, 1, 2, 3].map((q) => ({ p: q, ok: true, d: 800 })) },
          '.cupR',
          'e10-cup-end',
        );
        await show({ type: 'treasure', p: 0, town: ids.tt[0] }, '.shout', 'e11-treasure');
        await show({ type: 'rock', p: 0, town: ids.tt[0] }, '.say', 'e12-rock');
        await show({ type: 'nori', p: 0 }, '.say, .shout', 'e13-nori');
        await show(
          {
            type: 'duel',
            rows: [0, 1, 2, 3].map((q) => ({ p: q, shops: ids.shops.slice(q * 5, q * 5 + 5), v: 3200 + q * 40 })),
          },
          '.duelR',
          'e14-duel',
        );
        await go('title');
        await p.waitForSelector('.title');
        await go('mode');
        await p.waitForSelector(`[data-m="${map}"]`);
        await tap(`[data-m="${map}"]`);
        await p.waitForSelector('[data-start]');
        await tap('[data-seg="years"] [data-v="duel"]');
        await wait(80);
        await shot('e15-setup-duel');
      } else if (part === 'f') {
        // 白地図・東西の地図・空港・温泉
        await go('zukan');
        await p.waitForSelector('[data-t]');
        for (const m of ['japan', 'world']) {
          await tap(`[data-seg="map"] [data-v="${m}"]`);
          await wait(300);
          await tap('[data-tab="white"]');
          await p.waitForSelector('.wMap');
          await shot(`f0${m === 'japan' ? 1 : 2}-white-${m}`);
          await p.evaluate(
            (q) => {
              const e = document.querySelector(q);
              e.dispatchEvent(new MouseEvent('click', { bubbles: true }));
            },
            `.wMap [data-a="${m === 'japan' ? 'hokkaido' : 'singapore'}"]`,
          );
          await shot(`f0${m === 'japan' ? 3 : 4}-white-tap-${m}`);
          await tap(`[data-zm="${m === 'japan' ? 'kyushu' : 'europe'}"]`);
          await shot(`f0${m === 'japan' ? 3 : 4}b-white-zoom-${m}`);
        }
        await go('resume', 0);
        await p.waitForSelector('.sheet.port', { timeout: 40000 });
        await shot('f05-airport');
        await tap('[data-fly]:not(:disabled)');
        await wait(400);
        await go('title');
        await p.waitForSelector('.title');
        await go('resume', 1);
        await p.waitForSelector('[data-a="roll"]', { timeout: 40000 });
        await shot('f06-onsen-near');
        await show({ type: 'onsen', p: 0, town: ids.onsen, pest: true }, '.shout', 'f07-onsen');
        await go('title');
        await p.waitForSelector('.title');
        await p.evaluate(() => localStorage.removeItem('machitore.save3'));
        await go('mode');
        await tap('[data-m="part"]');
        await p.waitForSelector('[data-r]');
        await tap('[data-r^="kinki,chugoku"]');
        await p.waitForSelector('[data-start]');
        await tap('[data-start]');
        await p.waitForSelector('[data-a="roll"]', { timeout: 40000 });
        await wait(400);
        await shot('f08-west');
      } else if (part === 'g') {
        // なぜここ？・旅のしおり・白地図の紙・本当に行った！・はじめての人
        const w = await p.evaluate(async (map) => {
          const [{ createGame }, { chooseAction }, mapData, pf, { storyOfShop }] = await Promise.all([
            import('./js/rules/engine.js'),
            import('./js/rules/cpu.js'),
            import(`./data/${map}.js`),
            import('./js/save/profile.js'),
            import('./js/rules/shop-stories.js'),
          ]);
          const who = [
            { char: 'yu', name: 'ユウ', human: true, quizLv: 1 },
            { char: 'gaku', name: 'ガク', human: true },
            { char: 'rin', name: 'リン' },
            { char: 'king', name: 'キング' },
          ];
          const g = createGame(mapData.default, { seed: 12, years: 3, players: who });
          while (g.state.phase !== 'over') g.apply(chooseAction(g));
          pf.addTrip(g);
          for (const k of g.state.players[0].why) {
            pf.addToZukan('whys', `${map}:${k}`);
            pf.addToZukan('shops', `${map}:${k}`);
          }
          let h;
          const ok = () =>
            h.state.phase === 'shop' &&
            h.state.turn === 0 &&
            h.options().shops?.some((o) => o.can && o.owner < 0 && storyOfShop(h.board, o.i));
          for (let t = 12; t < 32 && !(h && ok()); t++) {
            h = createGame(mapData.default, { seed: t, years: 1, players: who.slice(0, 2) });
            for (const q of h.state.players) q.money = 30000;
            for (let n = 0; h.state.phase !== 'over' && !ok(); n++) h.apply(chooseAction(h));
          }
          localStorage.setItem('machitore.save', JSON.stringify(h.state));
          localStorage.setItem('machitore.ztab', '"rec"');
          localStorage.setItem('machitore.zmap', JSON.stringify(map));
          return h.options().shops.find((o) => o.can && o.owner < 0 && storyOfShop(h.board, o.i)).i;
        }, map);
        await go('zukan');
        await p.waitForSelector('[data-trip]');
        await tap('[data-trip="0"]');
        await p.waitForSelector('.shi .paper');
        await shot('g01-shiori');
        const fit = () =>
          p.evaluate(() => {
            const q = document.querySelector('.shi .paper');
            return q.scrollHeight - q.clientHeight > 1 || q.scrollWidth - q.clientWidth > 1;
          });
        if (await fit()) errors.push('しおりが A4に 入らない');
        await tap('.shi [data-x]');
        await tap('[data-tab="white"]');
        await p.waitForSelector('[data-blank]');
        await tap('[data-blank]');
        await p.waitForSelector('.shi .paper');
        await shot('g02-blank');
        if (await fit()) errors.push('白地図が A4に 入らない');
        await tap('.shi [data-seg="ans"] [data-v="yes"]');
        for (const n of await p.evaluate(() =>
          [...document.querySelectorAll('.shi [data-seg="part"] button')].map((_, i) => i),
        )) {
          await p.evaluate((n) => document.querySelectorAll('.shi [data-seg="part"] button')[n].click(), n);
          if (await fit()) errors.push(`白地図が A4に 入らない：${n}`);
        }
        await shot('g03-blank-answer');
        await tap('.shi [data-x]');
        await tap('[data-tab="shop"]');
        await p.waitForSelector('[data-wy]');
        await shot('g04-z-shop');
        await tap('[data-wy]');
        await shot('g05-z-why');
        await p.evaluate(() => {
          document.querySelector('#panel').innerHTML = '';
        });
        const id = map === 'world' ? 'paris' : 'himeji';
        await tap('[data-tab="real"]');
        await p.waitForSelector('[data-re]');
        await tap(`[data-re="${id}"]`);
        await p.waitForSelector('[data-hold]');
        await shot('g06-real');
        await p.evaluate(() =>
          document
            .querySelector('[data-hold]')
            .dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })),
        );
        await p.waitForSelector('.tn.gold', { timeout: 6000 });
        await wait(2400);
        await shot('g07-real-gold');
        await tap(`[data-re="${id}"]`);
        await shot('g08-real-done');
        await p.evaluate(() => {
          document.querySelector('#panel').innerHTML = '';
        });
        await tap('[data-tab="white"]');
        await p.waitForSelector('.wMap circle');
        await shot('g09-white-gold');
        await go('resume', 0);
        await p.waitForSelector('.sheet.town .whyB', { timeout: 40000 });
        await wait(400);
        await tap(`[data-why="${w}"]`);
        await p.waitForSelector('.whyT');
        await shot('g10-why');
        await tap(`[data-buy="${w}"]`);
        await p.waitForSelector('.shop.mine .whyT');
        await shot('g11-why-bought');
        if (
          await p.evaluate(() => {
            const l = [...document.querySelectorAll('.sheet.town .whyB')].at(-1);
            l.closest('.sheet').scrollTop = 1e5;
            l.scrollIntoView({ block: 'center' });
            const r = l.getBoundingClientRect();
            return !l.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
          })
        ) {
          errors.push('いちばん下の「なぜ ここ？」が おせない');
        }
        await go('title');
        await p.waitForSelector('.title');
        await p.evaluate((map) => {
          for (const k of ['zukan', 'feat', 'save']) localStorage.removeItem(`machitore.${k}`);
          window.__mt.go('start', {
            map,
            slot: 0,
            opts: {
              feat: 0,
              years: 1,
              seed: 5,
              players: [
                { char: 'yu', name: 'ユウ', human: true, quizLv: 1 },
                { char: 'gaku', name: 'ガク' },
              ],
            },
          });
        }, map);
        await p.waitForSelector('.coach', { timeout: 40000 });
        await p.waitForSelector('[data-a="roll"]');
        await wait(300);
        await shot('g12-first');
      } else if (part === 'b') {
        await go('title');
        await shot('b01-title');
        await tap('[data-go="resume"]');
        await shot('b02-saves');
        await x();
        await go('zukan');
        await p.waitForSelector('[data-tab]');
        if (map === 'world') {
          await tap('[data-v="world"]');
          await p.waitForSelector('[data-tab="flag"]');
        }
        for (const [k, n] of [
          ['town', 'b03-z-town'],
          ['mark', 'b04-z-photo'],
          ['shop', 'b05-z-shop'],
          ['friend', 'b06-z-friend'],
          ['local', 'b07-z-local'],
          ['trio', 'b08-z-trio'],
          ['item', 'b09-z-item'],
          ['fest', 'b10-z-fest'],
          ...(map === 'world' ? [['flag', 'b11-z-flag']] : []),
          ['medal', 'b12-z-medal'],
          ['rec', 'b13-z-record'],
        ]) {
          await tab(k, n);
        }
        await tap('[data-tab="local"]');
        await p.waitForSelector('[data-lo]');
        await tap('[data-lo]:not(.no)');
        await shot('b14-z-local-one');
        await tap('#panel .sheet .btn');
        await go('mine');
        await p.waitForSelector('[data-new]');
        await shot('b15-mine');
        await tap('[data-ed="0"]');
        await p.waitForSelector('.mMap path');
        await shot('b16-mine-edit');
        {
          const q = await p.evaluate(() => {
            const b = document.querySelector('path[data-a="iwate"]').getBoundingClientRect();
            return [b.x + b.width / 2, b.y + b.height / 2];
          });
          await p.mouse.click(...q);
        }
        await shot('b17-mine-zoom');
        await tap('[data-ic="0"]');
        await shot('b18-mine-icon');
        await tap('#panel .icG button');
        await go('mode');
        await tap(`[data-m="${map}"]`);
        await p.waitForSelector('[data-start]');
        await tap('[data-seg="team"] [data-v="2"]');
        await p.waitForSelector('[data-skin]');
        await shot('b19-setup');
        await tap('[data-more]');
        await p.waitForSelector('[data-seg="hand"]');
        await tap('[data-seg="hand"] [data-v="1"]');
        await shot('b19-setup-more');
        await p.evaluate(() => {
          const s = document.querySelector('.scr');
          s.scrollTop = s.scrollHeight;
        });
        await shot('b19b-setup-end');
        await tap('[data-skin]');
        await shot('b20-skin');
        await x();
      } else {
        await go('resume', 0);
        await p.waitForSelector('.sheet.town', { timeout: 40000 });
        await shot('b21-store');
        await p.evaluate(() => {
          const s = document.querySelector('.sheet.town');
          s.scrollTop = s.scrollHeight;
        });
        await shot('b22-store-end');
        await tap('[data-sellp]');
        await p.waitForFunction(() => document.querySelectorAll('#panel .sheet').length > 1);
        await shot('b23-sell');
        await tap('#panel .sheet:last-of-type [data-x]');
        await go('title');
        await p.waitForSelector('.title');
        await go('resume', 1);
        await p.waitForSelector('[data-a="prep"]', { timeout: 40000 });
        await shot('b24-prep');
        await tap('.goalBar');
        await p.waitForSelector('.gp');
        await shot('b26-goal');
        await x();
        await tap('.cal');
        await p.waitForSelector('.ypS');
        await shot('b25-year');
        await x();
        await tap('.pl');
        await shot('b27-friends');
        await x();
        await tap('[data-t="menu"]');
        await p.waitForSelector('[data-seg="years"]');
        await p.evaluate(() => {
          const s = document.querySelector('#panel .sheet');
          s.scrollTop = s.scrollHeight;
        });
        await shot('b28-menu');
        await x();
        for (const [i, n] of [
          [0, 'b29-air'],
          [1, 'b30-phone'],
        ]) {
          await wait(120);
          await tap('[data-a="bag"]');
          await p.waitForSelector('.items [data-k]');
          await tap(`.items [data-k="${i}"]`);
          await p.waitForFunction(() => document.querySelector('#panel .sheet:last-of-type [data-v]'));
          await shot(n);
          await tap('#panel .sheet:last-of-type [data-x]');
          await wait(120);
          await p.evaluate(() => document.querySelector('#panel .sheet [data-x]')?.click());
        }
        const ev = {
          friend: { type: 'friend', p: 0, town: ids.friend },
          local: { type: 'local', p: 0, area: ids.area, hot: true },
          trio: { type: 'trio', p: 0, id: ids.trio, n: 1, town: ids.tt[0] },
          news: { type: 'news', id: 'boom', cat: 'fish', year: 2 },
          warn: { type: 'warn', kind: 'typhoon', region: ids.region, m: 9, odds: 7, safe: [] },
          omikuji: { type: 'omikuji', rows: [0, 1, 2, 3].map((q) => ({ p: q, k: q, d: 100 * (4 - q) })) },
        };
        await p.evaluate(() => {
          localStorage.setItem(
            'machitore.feat',
            JSON.stringify(
              Object.fromEntries(['store', 'cat', 'weather', 'news', 'rainbow', 'line'].map((k) => [k, 1])),
            ),
          );
          window.__mt.play.stage.speed = 0.12;
        });
        for (const [k, e] of Object.entries(ev)) {
          await p.evaluate((e) => {
            const P = window.__mt.play;
            window.__ok = 0;
            P.stage.speed = 0.12;
            if (e.type === 'warn') P.game.state.fc = e;
            if (e.type === 'news') P.game.state.news = { ...e, got: [] };
            if (e.type === 'trio') P.game.state.players[0].visited[e.town] = 1;
            P.present([e]).then(() => {
              window.__ok = 1;
            });
          }, e);
          await p.waitForSelector('.sheet.evs');
          await wait(250);
          await shot(`b31-${k}`);
          await p.evaluate(() => {
            window.__mt.play.stage.speed = 60;
          });
          for (let i = 0; i < 60 && !(await p.evaluate('window.__ok')); i++) {
            await p.evaluate(() => document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
            await wait(80);
          }
        }
        for (const [k, e, q] of [
          ['mission', { type: 'mission', p: 0, m: { k: 'dir', w: 'E', from: ids.tt[0], n: 0, t: 1 } }, '.toast.nt'],
          ['msdone', { type: 'msdone', p: 0, m: { k: 'areas', n: 3, t: 3 }, last: true }, '.shout'],
          ['half', { type: 'half', p: 0, left: 9 }, '.toast.nt'],
        ]) {
          await p.evaluate((e) => {
            const P = window.__mt.play;
            localStorage.setItem(
              'machitore.feat',
              JSON.stringify({ ...JSON.parse(localStorage.getItem('machitore.feat')), mission: 1 }),
            );
            window.__ok = 0;
            P.hud.setAct('');
            P.stage.speed = 0.12;
            P.present([e]).then(() => {
              window.__ok = 1;
            });
          }, e);
          await p.waitForSelector(q);
          await shot(`b31-${k}`);
          await p.evaluate(() => {
            window.__mt.play.stage.speed = 60;
          });
          for (let i = 0; i < 60 && !(await p.evaluate('window.__ok')); i++) {
            await p.evaluate(() => document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
            await wait(80);
          }
        }
        await go('title');
        await p.waitForSelector('.title');
        await go('resume', 2);
        await p.waitForSelector('.team', { timeout: 40000 });
        await p.waitForSelector('[data-a="roll"]', { timeout: 40000 });
        await shot('b32-coop');
        await tap('[data-a="give"]');
        await p.waitForSelector('.pick');
        await shot('b32b-give');
        await x();
        await wait(150);
        const g0 = Date.now();
        while (Date.now() - g0 < 40000 && !(await p.$('.winner'))) {
          await p.evaluate(() => {
            const c = (q) => {
              const e = document.querySelector(q);
              if (e && !e.disabled) {
                e.click();
                return true;
              }
              return false;
            };
            if (c('[data-n]') || c('[data-h]') || c('.qz .ch') || c('.sheet .foot .btn') || c('.sheet .btn.big')) {
              return;
            }
            if (c('[data-a="go"]')) return;
            if (document.querySelector('.act.mv')) {
              document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
              return;
            }
            c('.sheet.town [data-a="leave"]') || c('.act [data-a="roll"]') || c('.sheet .items [data-k]');
          });
          await wait(60);
        }
        await p.waitForSelector('.winner', { timeout: 2000 });
        await shot('b33-coop-result');
      }
      errors.push(...(await p.evaluate('window.__mt?.errors || []').catch(() => [])));
      await ctx.close();
      return { vp, part, rows, errors: [...new Set(errors)] };
    }
    await shot('01-title');
    await go('mode');
    await shot('02-mode');
    await tap('[data-m="part"]');
    await p.waitForSelector('[data-r]');
    await shot('03-part');
    await tap('[data-go]');
    await tap(`[data-m="${map}"]`);
    await p.waitForSelector('[data-start]');
    await shot('04-setup');
    await tap('[data-face]');
    await shot('05-face');
    await tap('.faces [data-c="mio"]');
    await go('zukan');
    await p.waitForSelector('[data-t]');
    await shot('06-zukan');
    await tap('[data-t="aomori"]');
    await shot('07-zukan-town');
    await tap('.sheet button');
    await tap('[data-tab="mark"]');
    await p.waitForSelector('[data-lm]');
    await tap('[data-lm="himeji"]');
    await shot('07b-zukan-photo');
    await tap('.sheet button');
    await tap('[data-lm="tokyo"]');
    await shot('07c-zukan-nophoto');
    await tap('.sheet button');
    await go('how');
    await shot('08-how');
    await go('opt');
    await shot('09-option');
    await go('train');
    await shot('10-train');
    await tap('[data-start]');
    await p.waitForSelector('.qz .ch');
    await shot('11-quiz');
    await tap('.qz .ch');
    await p.waitForSelector('[data-n]');
    await shot('12-answer');
    await p.evaluate(() => {
      document.querySelector('#panel').innerHTML = '';
    });
    // けっさんの直前まで頭脳だけで進めて、「つづきから」で入る（保存と再開も確かめる）
    await p.evaluate(async (map) => {
      const [{ createGame }, { chooseAction }, mapData] = await Promise.all([
        import('./js/rules/engine.js'),
        import('./js/rules/cpu.js'),
        import(`./data/${map}.js`),
      ]);
      const g = createGame(mapData.default, {
        seed: 12,
        years: 1,
        players: [
          { char: 'yu', name: 'ユウ', human: true, quizLv: 1 },
          { char: 'gaku', name: 'ガク', level: 'easy' },
          { char: 'rin', name: 'リン' },
          { char: 'king', name: 'キング', level: 'hard' },
        ],
      });
      while (!(g.state.month === 3 && g.state.turn === 0 && g.state.phase === 'roll')) g.apply(chooseAction(g));
      localStorage.setItem('machitore.save', JSON.stringify(g.state));
    }, map);
    await go('title');
    await shot('13-title-saved');
    await go('resume');
    await p.waitForSelector('[data-a="roll"]', { timeout: 40000 });
    await shot('14-roll');
    await tap('[data-t="menu"]');
    await shot('15-menu');
    await tap('.sheet [data-x]');
    await p.evaluate((map) => {
      const { stage } = window.__mt.play;
      const m = stage.markOf(map === 'world' ? 'cairo' : 'himeji');
      stage.look(m.frame.p, { now: true });
    }, map);
    await wait(200);
    await p.evaluate((map) => {
      const { stage } = window.__mt.play;
      const m = stage.markOf(map === 'world' ? 'cairo' : 'himeji');
      const q = stage.project(m.frame, 1);
      stage.handlers.onTap(q.x, q.y);
    }, map);
    await p.waitForSelector('.sheet.lm');
    await shot('15b-landmark');
    await tap('.sheet [data-x]');
    await tap('.pl');
    await shot('16-player');
    await tap('.sheet [data-x]');
    await tap('[data-a="bag"]');
    await shot('17-bag');
    await tap('.sheet [data-x]');
    await wait(150);
    await tap('[data-a="roll"]');
    await p.waitForSelector('[data-a="go"]');
    await wait(500);
    await shot('18-move');
    const seen = {};
    const t0 = Date.now();
    while (Date.now() - t0 < 45000) {
      // あとは出てきたものに答えて、けっかまで
      const s = await p.evaluate(() => {
        const v = (q) => {
          const e = document.querySelector(q);
          return e && !e.disabled && e.offsetParent !== null;
        };
        return v('.winner')
          ? 'over'
          : v('[data-n]')
            ? 'next'
            : v('.qz .ch')
              ? 'quiz'
              : v('.sheet.town')
                ? 'town'
                : v('[data-a="go"]') || v('.act.mv')
                  ? 'move'
                  : v('.act [data-a="roll"]')
                    ? 'roll'
                    : v('.sheet .foot .btn') || v('.sheet .btn.big')
                      ? 'ok'
                      : v('.sheet .btn')
                        ? 'other'
                        : v('.sheet button')
                          ? 'pick'
                          : null;
      });
      if (!s) {
        await wait(60);
        continue;
      }
      const name =
        s === 'ok'
          ? (await p.evaluate(() => document.querySelector('.sheet h2')?.textContent || '')).includes('けっさん')
            ? 'settle'
            : 'rank'
          : s;
      if (['town', 'settle', 'rank', 'over'].includes(name) && !seen[name]) {
        seen[name] = 1;
        if (name !== 'over') await wait(350);
        await shot({ town: '19-town', settle: '20-settle', rank: '21-rank', over: '22-result' }[name]);
      }
      if (s === 'over') break;
      await p.evaluate((s) => {
        const c = (q) => document.querySelector(q)?.click();
        if (s === 'move') {
          const g = document.querySelector('[data-a="go"]');
          if (!g.disabled) g.click();
          else if (document.querySelector('[data-chip]')) c('[data-chip]');
          else {
            const { game } = window.__mt.play;
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
            void game;
          }
        } else {
          c(
            {
              next: '[data-n]',
              quiz: '.qz .ch',
              town: '.sheet.town [data-a="leave"], .sheet.town [data-a="close"]',
              roll: '.act [data-a="roll"]',
              ok: '.sheet .foot .btn, .sheet .btn.big',
              other: '.sheet .btn',
              pick: '.sheet button',
            }[s],
          );
        }
      }, s);
      await wait(60);
    }
    for (const n of ['settle', 'rank', 'over']) if (!seen[n]) errors.push(`画面に 着かなかった：${n}`);
  } catch (e) {
    errors.push(String(e.message).split('\n')[0]);
    await p.screenshot({ path: path.join(OUT, `${vp.id}-${part}-99-error.png`) });
  }
  errors.push(...(await p.evaluate('window.__mt?.errors || []').catch(() => [])));
  await ctx.close();
  return { vp, part, rows, errors: [...new Set(errors)] };
}

const { url, server } = await startServer();
const t0 = Date.now();
fs.mkdirSync(OUT, { recursive: true });
const list = VIEWPORTS.filter((v) => !only.length || only.includes(v.id));
const res = [];
const b = await launch();
const P = arg('part', '') ? [arg('part')] : ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const jobs = P.flatMap((k) => list.map((v) => ({ v, k, m: arg('map', VIEWPORTS.indexOf(v) % 2 ? 'world' : 'japan') })));
const q = [...jobs];
await Promise.all(
  [0, 1].map(async () => {
    while (q.length) {
      const j = q.shift();
      res.push(await visit(b, url, j.v, j.m, j.k));
    }
  }),
);
await b.close();
server.close();
let bad = 0;
const md = ['# まちトレ！ 画面の 巡回', ''];
for (const r of jobs.map((j) => res.find((x) => x.vp === j.v && x.part === j.k))) {
  const L = [];
  for (const e of r.errors) L.push(`エラー：${e}`);
  for (const s of r.rows) {
    for (const k of ['outside', 'overlap', 'covered', 'overflow', 'textOutside', 'small']) {
      for (const x of s[k]) {
        if (
          !(k === 'covered' && /^div\.row /.test(x.by)) &&
          !(/whyB/.test(x.a + x.b + x.el) && /つぎへ|とじる/.test(x.a + x.b + x.by))
        ) {
          L.push(
            `${s.screen} ${{ outside: '画面の 外', overlap: '重なり', covered: '上に 物', overflow: '文字が 切れる', textOutside: '文字が 外', small: '小さい' }[k]}：${JSON.stringify(x)}`,
          );
        }
      }
    }
    for (const [c, t] of Object.entries(s.kanji)) L.push(`${s.screen} ふりがななし：${c}「${t}」`);
    if (s.render && (s.render.calls > LIMIT.calls || s.render.triangles > LIMIT.triangles)) {
      L.push(`${s.screen} 描く 量：${JSON.stringify(s.render)}`);
    }
  }
  const u = [...new Set(L)];
  const mx = r.rows.reduce(
    (m, s) => (s.render ? [Math.max(m[0], s.render.calls), Math.max(m[1], s.render.triangles)] : m),
    [0, 0],
  );
  bad += u.length;
  md.push(
    `## ${r.vp.name}・${r.part}（${r.rows.length}画面・最大 ${mx[0]}回・${Math.round(mx[1] / 1000)}千三角形）`,
    ...(u.length ? u.map((x) => `- ${x}`) : ['- 気になる ところ なし']),
    '',
  );
}
fs.writeFileSync(path.join(OUT, 'tour.md'), md.join('\n'));
console.log(md.join('\n'));
console.log(
  `${bad ? `気になる ところ ${bad}` : 'ぜんぶ よし'}・${((Date.now() - t0) / 1000).toFixed(0)}秒・${path.relative(ROOT, OUT)}`,
);
process.exit(bad ? 1 : 0);
