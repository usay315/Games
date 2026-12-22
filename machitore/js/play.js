// 遊びの 進行：頭脳（engine）の 出来事を 順に 見せ、人の 手・CPUの 手を 受けとって 次へ 進める
import { CONFIG, SEASON } from './config.js';
import { ITEMS } from './items.js';
import { CHARS, COLORS } from './chars.js';
import { createGame } from './engine.js';
import { choose } from './cpu.js';
import { rb } from './quiz.js';
import { createStage } from './stage.js';
import { $, $$, R, nm, fimg, el, money, createHud, sayBox, sheet, toast } from './ui.js';
import { S as SE, playBgm } from './sound.js';
import { PEST, loadGeo, townPanel, quizPanel, itemsPanel, discardPanel, capsulePop, settlePanel, rankPanel, playerPanel, menuPanel, markPanel, SPEEDS, CPU_X, seasonNote } from './panels.js';
import { store, addMark, addTown, addShop, addQuiz, settings, setSetting } from './profile.js';

const KIND = { plus: ['🔵', '青の マス（お金が もらえる）'], minus: ['🔴', '赤の マス（お金が 出ていく）'], capsule: ['💊', 'カプセルの マス'], quiz: ['❓', 'クイズの マス'], happen: ['⚡', 'ハプニングの マス'] };
const V = new URL(import.meta.url).search, FAST = +new URLSearchParams(location.search).get('speed') || 0; // ?speed=60：自動テスト用（待ち時間なし）

export async function startPlay({ D, opts, canvas, onQuit, onOver }) {
  const game = createGame(D, opts), { S, B } = game, geo = loadGeo(D.id), panel = $('#panel'), float = $('#float');
  const stage = await createStage(canvas, game, D, { url: V, font: "'MT Head', sans-serif" }), say = sayBox($('#panel'));
  let dead = false, watching = false, overview = false; const taps = new Set();
  const P = (i) => S.players[i], C = (i) => COLORS[i], name = (i) => `<b style="color:${C(i)}">${P(i).name}</b>`;
  const hints = () => { const t = B.towns[B.nodes[S.goal].town], a = B.areas[t.area], r = D.regions.find((x) => x.id === t.region); return [t.hint, `${r.name}に あるよ`, D.id === 'world' ? `国は ${rb(a.name, a.kana)}` : `${rb(a.name, a.kana)}に あるよ`].slice(0, Math.max(1, S.hints)); };
  const hud = createHud($('#hud'), game, { hints, map: toggleMap, fast: cycleSpeed, menu: openMenu, player: (p) => { if (!busyPanel()) playerPanel(panel, game, p); } });
  const busyPanel = () => !!$('.sheet:not(.cp):not(.town)', panel);
  // はやさ：pace（ぜんぶの 番）× CPUの 番の はやさ。「とばす」は この 番だけでも 使える
  const fastB = $('[data-t="fast"]', hud.tools), spdName = () => { fastB.lastElementChild.textContent = SPEEDS.find((s) => s[0] === settings().pace)?.[1] || ''; }; spdName();
  let jump = false; const brief = () => settings().scene === 'short';
  function setSpeed(human) { const s = settings(); stage.speed = FAST || (human ? s.pace : jump || s.cpu === 'skip' ? CPU_X.skip : s.pace * (CPU_X[s.cpu] || 1)); }
  const refresh = () => { spdName(); setSpeed(!watching); };
  function cycleSpeed() { const i = SPEEDS.findIndex((s) => s[0] === settings().pace), n = SPEEDS[(i + 1) % SPEEDS.length]; setSetting('pace', n[0]); refresh(); toast(`すすむ はやさ：<b>${n[1]}</b>`, 1000); }
  function skipBar(on) { if (!on || FAST || settings().cpu === 'skip') { hud.setAct(''); return; } hud.setAct('<button class="btn skipT" data-a="jump">⏭ この 番を とばす</button>', 'cpu').onclick = (e) => { if (!e.target.closest('[data-a="jump"]')) return; jump = true; setSpeed(false); hud.setAct(''); skip(); }; }
  async function openMenu() { if (busyPanel()) return; const r = await menuPanel(panel, game, { onSpeed: refresh }); if (r === 'quit') { save(); onQuit(); } }
  const save = () => { if (S.phase !== 'over' && S.phase !== 'start') store.set('save', S); };

  // ---------- 見わたす・タップで 先へ ----------
  function toggleMap(b) { overview = !overview; b?.classList.toggle('on', overview); const e = $('[data-t="map"]', hud.tools); e.classList.toggle('on', overview); if (overview) { const g = game.goalKnown() ? B.nodes[S.goal] : null, me = B.nodes[P(S.turn).at]; const m = stage.geo.sphere ? { lon: me.lon, lat: Math.max(-35, Math.min(45, me.lat)) } : S.regions || !g ? null : stage.geo.home; if (m) stage.look(m, { dist: stage.V.all, pitch: 66 }); else stage.fit(B.townIds.map((t) => B.towns[t].node), { max: stage.V.all }); } else focus(S.turn); }
  const closeMap = () => { if (overview) { overview = false; $('[data-t="map"]', hud.tools).classList.remove('on'); } };
  const focus = (p, o) => { closeMap(); stage.lookP(p, o); };
  const pause = (ms) => (dead ? Promise.resolve() : new Promise((ok) => { let f = () => { taps.delete(f); ok(); }; taps.add(f); stage.wait(ms * (brief() ? 0.55 : 1)).then(() => f()); }));
  const skip = () => { for (const f of [...taps]) f(); };
  const ptr = (e) => { if (!e.target.closest('button, .sheet')) skip(); }; document.addEventListener('pointerdown', ptr);

  // ---------- うかぶ 字・もくてきちの やじるし ----------
  const fls = new Set();
  function floatText(at, html, neg) { const e = el(`<div class="fl ${neg ? 'neg' : ''}" style="opacity:0">${html}</div>`); float.append(e); const f = { e, at, t: performance.now(), d: 1500 / Math.max(1, stage.speed * 0.8) }; fls.add(f); }
  const arrow = el('<div class="dirArrow" hidden><i></i></div>'); float.append(arrow);
  stage.ui.onFrame = () => {
    const now = performance.now();
    for (const f of fls) { const k = (now - f.t) / f.d; if (k >= 1) { f.e.remove(); fls.delete(f); continue; } const q = stage.project(typeof f.at === 'function' ? f.at() : f.at, 3.6 + k * 2.4); f.e.style.left = `${q.x}px`; f.e.style.top = `${q.y}px`; f.e.style.opacity = k > 0.75 ? (1 - k) * 4 : 1; }
    const show = S.phase === 'move' && P(S.turn).human && game.goalKnown() && !watching; let q; if (show) q = stage.project(S.goal, 1);
    arrow.hidden = !show || q.on; if (!arrow.hidden) { const w = canvas.clientWidth, h = canvas.clientHeight; let dx = q.x - w / 2, dy = q.y - h / 2; if (q.back) { dx = -dx; dy = -dy; } const k = Math.min((w / 2 - 60) / Math.max(1, Math.abs(dx)), (h / 2 - 170) / Math.max(1, Math.abs(dy))); arrow.style.left = `${w / 2 + dx * k}px`; arrow.style.top = `${h / 2 + dy * k}px`; arrow.firstElementChild.innerHTML = `🚩 あと${game.dist(S.goal, P(S.turn).at)}`; }
  };
  const over = (p) => () => { const t = stage.tokens[p]; return { p: t.pos.clone().addScaledVector(t.up, t.h), up: t.up }; };
  function shout(html, ms = 1500, small = '') { const e = el(`<div class="shout">${R(html)}${small ? `<small>${R(small)}</small>` : ''}</div>`); panel.append(e); return pause(ms).then(() => e.remove()); }
  async function tell(html, o = {}, ms = 1500) { say.show(html, o); await pause(ms); say.hide(); }

  // ---------- 出来事を 見せる ----------
  const quizOpen = { q: null };
  const E = {
    async start(e) { const t = B.towns[e.town]; S.players.forEach((p) => { stage.rest(p.i, true); hud.count(p.i, e.money, 900); }); stage.lookP(0, { dist: stage.V.start * 1.15 }); SE.whistle(); await shout('しゅっぱつ！', 1500, `${rb(t.name, t.kana)}から スタート`); if (!brief()) await tell(`みんなに <b>${money(e.money)}</b>と カプセルを くばったよ。お店を 買って、もうけを ふやそう！`, { emoji: '🎒' }, 2600); },
    async goal(e, { human }) {
      stage.setGoal(); hud.setGoal(); hud.goalBar(); const t = B.towns[B.nodes[e.node].town], a = B.areas[t.area], r = D.regions.find((x) => x.id === t.region);
      if (!e.known) { SE.month(); await shout('なぞなぞの もくてきち', 1300); await tell(`ヒント①「${t.hint}」。どこの まちかな？`, { emoji: '🕵️' }, 4200); return; }
      stage.look({ lon: B.nodes[e.node].lon, lat: B.nodes[e.node].lat }, { dist: stage.V.start * 1.3, k: human ? 3 : 5 }); await pause(700); SE.arrive(); stage.spray(stage.map.nodeFrame[e.node], 40, { colors: stage.CONF, speed: 13, life: 1.6 });
      await shout(rb(t.name, t.kana), 1700, `つぎの もくてきち（${r.name}${t.name === a.name ? '' : `・${rb(a.name, a.kana)}`}）`); const m = stage.markOf(t.id); if (m) stage.bounce(m); if (!brief()) await tell(R(t.fact), { emoji: '🚩' }, 2600);
    },
    async month(e) {
      stage.season(e.month); hud.calendar(); hud.goalBar(); SE.month(); const first = e.month % 3 === 0 || S.round === 0;
      if (S.opts.riddle && S.round > 0) { if (e.known && S.hints === CONFIG.riddleHints + 1) { stage.setGoal(); hud.setGoal(); hud.goalBar(); await tell('ヒントが ぜんぶ 出た！ もくてきちが 地図で 光ったよ', { emoji: '🚩' }, 1800); } else if (!e.known) await tell(`あたらしい ヒント「${hints().at(-1)}」`, { emoji: '🕵️' }, 1900); }
      const last = S.opts.years === S.year && ((3 - e.month + 12) % 12) + 1; if (last === 6) { playBgm('last'); await shout('のこり 半年！', 1300); }
      if (first && S.players.some((p) => p.human)) toast(`${['🌸', '🌻', '🍁', '⛄'][SEASON[e.month - 1]]} ${seasonNote(e.month)}`, 2300 / Math.max(1, stage.speed * 0.6)); else toast(`${e.month}月`, 800);
    },
    async turn(e) { hud.all(); const p = P(e.p); watching = !p.human; jump = jump && watching; setSpeed(p.human); skipBar(watching); focus(e.p); if (S.players.filter((q) => q.human).length > 1 || !p.human) { if (stage.speed < 6 && (p.human || !brief())) { const c = el(`<div class="turnCard" style="--c:${C(e.p)}">${fimg(p.char)}${p.name}の ばん</div>`); panel.append(c); if (p.human) SE.whistle(); await pause(p.human ? 1000 : 620); c.remove(); } } },
    async roll(e) { SE.dice(); await stage.roll(e.dice, SE.diceHit); if (e.dice.length > 1 || e.slow) await tell(e.slow ? `🐌 のろのろ… はんぶんで <b>${e.n}</b>` : `${e.dice.join(' ＋ ')} ＝ <b>${e.n}</b>`, {}, 1000); else await pause(320); await stage.hideDice(); },
    async move(e, { rest }) { // とちゅうで ひろう お金・うつる カラッポンも、その マスで 見せる
      const drops = {}, touch = rest.find((x) => x.e === 'touch'); for (const x of rest) { if (x.e === 'money' && x.why === 'drop') { drops[x.node] = x; x.done = true; } } if (touch && !touch.by) touch.done = true; const tn = touch && !touch.by ? e.path.find((n) => S.players[touch.to].at === n) : -1, wait = [];
      stage.setMarks([]); stage.setPath(0, null); let i = 0; const n = e.path.length;
      SE.whistle();
      await stage.travel(e.p, e.from, e.path, { step: Math.max(150, 270 - n * 8), onStep: (k) => { SE.step(i++); hud.goalBar(e.p, k); if (drops[k]) { SE.coin(4); stage.spray(stage.map.nodeFrame[k], 16); floatText(k, `💰＋${money(drops[k].d)}`); hud.count(e.p, drops[k].left); stage.syncBags(); } if (k === tn) { SE.touch(); wait.push(stage.pestTo(touch.to)); floatText(k, '👛 うつった！', true); } } });
      await stage.rest(e.p); stage.settleAll(e.p); await Promise.all(wait); if (touch && !touch.by) { hud.players(); await tell(`${PEST.name}が ${name(touch.from)}から ${name(touch.to)}に うつった！`, { emoji: '👛' }, 1500); }
    },
    async money(e) {
      if (['income', 'leader', 'debt', 'buy', 'grow', 'cheer', 'harvest'].includes(e.why)) { if (['cheer', 'harvest'].includes(e.why)) floatText(over(e.p), `＋${money(e.d)}`); hud.count(e.p, e.left); return; }
      const up = e.d > 0; up ? SE.coin(e.why === 'goal' ? 8 : 3) : SE.lose(); floatText(over(e.p), `${up ? '＋' : ''}${money(e.d)}`, !up); hud.count(e.p, e.left); if (up) stage.spray(stage.at(e.p), Math.min(40, 8 + Math.floor(e.d / 80))); if (e.cat) toast('🐱 まねきねこ！ 3ばい', 1000);
      await pause(e.why === 'goal' ? 1700 : 1050);
    },
    async land(e) { if (P(e.p).human && !store.get('seen', {})[e.kind]) { store.set('seen', { ...store.get('seen', {}), [e.kind]: 1 }); await tell({ plus: '<b>青の マス</b>：お金が もらえる！ 夏は とくに たくさん もらえるよ', minus: '<b>赤の マス</b>：お金が 出ていく…。冬は とくに 大きいよ', capsule: '<b>カプセルの マス</b>：べんりな カプセルが もらえる', quiz: '<b>クイズの マス</b>：せいかいすると お金が もらえる', happen: '<b>ハプニングの マス</b>：何が {起|お}きるかな？' }[e.kind], { emoji: KIND[e.kind][0] }, 2600); } },
    async town(e) { // 専用の 3D が ある まちに はじめて 来たら、カメラが よって 記念写真
      if (!P(e.p).human) return; e.isNew = addTown(D.id, e.town); const m = stage.markOf(e.town); if (!m) return; const first = addMark(D.id, e.town); if (!first && !e.first) return;
      closeMap(); stage.look(m.frame.p, { dist: stage.V.start * 0.5, pitch: stage.V.pitch - 12, k: 3 }); SE.star(); stage.bounce(m); await pause(first ? 1100 : 400); if (!first) { floatText({ p: m.frame.p, up: m.frame.up }, `📸 ${R(m.name)}`); await pause(900); return; }
      SE.special(); stage.spray(m.frame, 34, { colors: stage.CONF, speed: 12, life: 1.6 }); const c = markPanel(panel, game, D, m, { auto: true, first }); await pause(4600); c.close();
    },
    async arrive(e) {
      const t = B.towns[B.nodes[e.node].town]; focus(e.p, { dist: stage.V.start * 0.72 }); SE.arrive(); stage.hop(e.p, 3); for (let i = 0; i < 4; i++) stage.wait(i * 260).then(() => stage.spray(stage.at(e.p), 36, { colors: stage.CONF, speed: 14, life: 1.8 }));
      await shout('とうちゃく！', 1900, `${P(e.p).name}が ${rb(t.name, t.kana)}に 一番のり`); if (e.bonus.includes('exact')) { SE.star(); await shout('ぴったり！', 1100, 'ごほうびが ＋30％'); } if (e.bonus.includes('riddle')) { SE.star(); await shout('めいたんてい！', 1200, 'ヒントが 少ない うちに {着|つ}いた ごほうび'); }
    },
    async fest(e) { const t = B.towns[e.town]; SE.fest(); stage.spray(stage.at(e.p), 40, { colors: stage.CONF, speed: 12, life: 1.6 }); await shout(t.fest.name, 1700, `🏮 ${t.fest.m}月の おまつりに 来た！`); },
    async capsule(e) { SE.capsule(); await pause(360); SE.open(); const s = capsulePop(panel, e.item, name(e.p)); await pause(P(e.p).human ? 1700 : 900); s.close(); },
    async quiz(e) { if (!P(e.p).human && stage.speed < 6) { say.show(`${name(e.p)}が クイズに ちょうせん中…`, { char: P(e.p).char, color: C(e.p) }); await pause(700); say.hide(); } },
    async answer(e) {
      const pl = P(e.p); if (pl.human) { addQuiz(D.id, pl.quizLv, e.q, e.ok); if (quizOpen.q) { const m = e.why === 'pest' ? (e.ok ? '' : `<span class="ngT">${PEST.name}の いたずらが くるぞ…</span>`) : ''; await quizOpen.q.reveal(e.choice, e.ok, m); quizOpen.q.close(); quizOpen.q = null; } return; }
      e.ok ? SE.right() : SE.wrong(); if (stage.speed < 6) await tell(`${e.q.text}<br>${name(e.p)}：${e.q.choices[e.choice]} → <b>${e.ok ? 'せいかい！' : `ざんねん（${e.q.choices[e.q.answer]}）`}</b>`, { char: pl.char, color: C(e.p) }, 2100);
    },
    async happen(e) {
      const p = name(e.p), b = e.shop != null ? B.shops[e.shop] : null, H = { wind: ['💨', 'おいかぜ！', '{次|つぎ}の さいころが 1こ ふえる'], find: ['💰', 'お金を ひろった！', 'こうばんに とどけたら お{礼|れい}を もらった'], gift: ['🎁', 'プレゼント！', 'カプセルを もらった'], sale: ['🏷️', '大バーゲン！', '{次|つぎ}に 買う お店が はんがく'], lost: ['👛', 'さいふを {落|お}とした！', '近くの マスに ちらばった。ひろった 人の ものに なるよ'], fog: ['🌫️', 'こい きり！', '{次|つぎ}の さいころは はんぶん'], balloon: ['🎈', 'ききゅうが 来た！', 'どこかの まちへ つれて いって もらおう'], party: ['🎉', 'みんなで パーティー！', 'ぜんいんが お金を もらった'], tv: ['📺', 'テレビに 出た！', b ? `「${b.name}」が 大人気` : ''], snow: ['⛄', '雪まつり！', '雪だるま コンテストで しょう金'], beach: ['🏖️', '海びらき！', 'すいかわり 大会で しょう金'] }[e.id];
      SE.special(); const s = sheet(panel, `<div class="hapP"><span class="e">${H[0]}</span><h2>${R(H[1])}</h2><p>${R(H[2])}</p><small>${p}</small></div>`, { veil: false, cls: 'cp' }); await pause(P(e.p).human ? 2100 : 1100); s.close(); if (e.spots) stage.syncBags();
    },
    async fly(e) { SE.fly(); closeMap(); await stage.fly(e.p, e.from, e.to); await stage.rest(e.p); hud.goalBar(e.p); },
    async burst(e) { SE.coin(8); stage.syncBags(); for (const n of e.spots) stage.spray(stage.map.nodeFrame[n], 10); await tell(`${PEST.name}の おなかから <b>${money(e.total)}</b>が とび出した！ 地図に ちらばった ふくろは、だれでも ひろえるよ`, { emoji: '💰' }, 2600); },
    async pest(e) { SE.pest(); focus(e.p); hud.players(); await stage.pestTo(e.p); await tell(`もくてきちから いちばん 遠い ${name(e.p)}に、${PEST.name}が くっついた！`, { emoji: '👛' }, 1900); },
    async touch(e) { if (e.done) return; SE.touch(); await stage.pestTo(e.to); hud.players(); await tell(`${PEST.name}を ${name(e.to)}に うつした！`, { emoji: '🧹' }, 1300); },
    async mischief(e) {
      const f = PEST.form[e.form], T = { eat: `${f}が お金を ぱくっ！ <b>${money(e.d || 0)}</b> 食べられた`, gobble: `${f}が 大あばれ！ <b>${money(e.d || 0)}</b>と「${e.item ? ITEMS[e.item].name : ''}」を 食べられた`, item: `${f}が カプセル「${e.item ? ITEMS[e.item].name : ''}」を 食べちゃった`, slow: `${f}が 足に からまる… {次|つぎ}の さいころが はんぶん`, empty: `${f}は お金を さがしたけど、おさいふは 空っぽ！ {助|たす}かった`, nap: `${f}は おひるね中。今月は 何も しなかった`, gift: `${f}が おなかの お金を 少し くれた！`, sleep: `${f}は ぐっすり ねている` }[e.act];
      focus(e.p, { dist: stage.V.start * 0.8 }); if (['eat', 'gobble', 'item'].includes(e.act)) { e.form === 'giga' ? SE.giga() : SE.bite(); stage.pest.bite(); } else SE.pest(); await tell(T, { emoji: { sleep: '😴', nap: '😴', gift: '🎁' }[e.act] || '👛' }, 1800);
    },
    async shield(e) { SE.shield(); stage.spray(stage.at(e.p), 20, { colors: ['#6ff7ff', '#ffffff'], speed: 10 }); await tell(e.by === 'charm' ? `🧿 おまもりが ${name(e.p)}を {守|まも}った！` : `${name(e.p)}は いたずらを ふせいだ！`, { emoji: '🛡️' }, 1200); },
    async evolve(e) { e.form === 'giga' ? SE.giga() : SE.pest(); stage.setPest(e.p); if (e.form === 'giga') playBgm('giga'); else if (e.tired) bgm(); await shout(PEST.form[e.form], 1500, e.tired ? 'つかれて 小さく なった' : e.form === 'giga' ? 'お金を たくさん 食べるぞ！ だれかに うつそう' : 'ひとまわり 大きく なった'); },
    async buy(e) { const b = B.shops[e.shop]; SE.build(); if (P(e.p).human) addShop(D.id, e.shop); stage.repaint(B.towns[b.town].area); hud.players(); await stage.popShop(e.shop); floatText(stageSlot(e.shop), `${b.icon} ${R(b.name)}`); if (!P(e.p).human) await tell(`${name(e.p)}が ${rb(B.towns[b.town].name, B.towns[b.town].kana)}の「${b.name}」を 買った`, { char: P(e.p).char, color: C(e.p) }, 1000); },
    async grow(e) { const b = B.shops[e.shop]; SE.build(); if (e.price === 0) { const s = B.nodes[b.node]; stage.look({ lon: s.lon, lat: s.lat }); await pause(500); } await stage.popShop(e.shop, 0.7); floatText(stageSlot(e.shop), `${'⭐'.repeat(e.level)} もうけ ＋`); if (!P(e.p).human || e.price === 0) await tell(`${name(e.p)}の「${b.name}」が ⭐${e.level}に {育|そだ}った！`, { char: P(e.p).char, color: C(e.p) }, 1000); if (e.price === 0) focus(e.p); },
    async star(e) { const t = B.towns[e.town]; stage.syncStars(); SE.star(); stage.spray(stage.at(e.p), 40, { colors: stage.CONF, speed: 12, life: 1.5 }); await shout('まちの スター！', 1500, `${rb(t.name, t.kana)}の お店が ぜんぶ そろった。もうけ 2{倍|ばい}`); },
    async discard(e) { toast(`${ITEMS[e.item].icon} ${ITEMS[e.item].name}を すてた`, 900); },
    async item(e) { const I = ITEMS[e.item]; SE.special(); hud.players(); await tell(`${name(e.p)}は ${I.icon} <b>${I.name}</b>を {使|つか}った！`, { char: P(e.p).char, color: C(e.p) }, 1100); hud.players(); },
    async swap(e) { SE.fly(); await Promise.all([stage.rest(e.p), stage.rest(e.target)]); focus(e.p); hud.goalBar(e.p); await tell(`${name(e.p)}と ${name(e.target)}の {場所|ばしょ}が いれかわった！`, { emoji: '🔄' }, 1200); },
    async sleep() { stage.setPest(); hud.players(); await tell(`${PEST.name}は おなかいっぱい。3か月 ねむるよ`, { emoji: '🍩' }, 1300); },
    async snail(e) { hud.players(); await tell(`${name(e.target)}の さいころが 2か月 はんぶん…`, { emoji: '🐌' }, 1300); },
    async trade(e) { await tell(`「${ITEMS[e.got].name}」を もらって、${e.give ? `「${ITEMS[e.give].name}」を わたした` : 'お{礼|れい}を 言った'}`, { emoji: '🎁' }, 1500); },
    async cheer(e) { SE.star(); await tell(`📣 <b>おうえん！</b> ${e.rows.map((r) => `${name(r.p)} ＋${money(r.d)}`).join('　')}`, { emoji: '📣' }, 2100); },
    async harvest(e) { SE.coin(5); await tell(`<b>${e.month}月の しゅうかく！</b><br>${e.rows.map((r) => `${name(r.p)} ${r.shops.slice(0, 5).map((i) => B.shops[i].icon).join('')} ＋${money(r.total)}`).join('　')}`, { emoji: '🌾' }, 2300); },
    async settle(e) { playBgm('win'); SE.star(); if (S.players.some((p) => p.human)) await settlePanel(panel, game, D, e); },
    async rank(e) { if (S.players.some((p) => p.human)) await rankPanel(panel, game, e); S.players.forEach((p) => hud.count(p.i, p.money)); if (!e.last) bgm(); },
    async over() {},
  };
  const stageSlot = (i) => ({ p: stage.slotOf(i).p, up: stage.slotOf(i).up });
  function bgm() { const left = (S.opts.years - S.year) * 12 + ((3 - S.month + 12) % 12) + 1; playBgm(S.pest.on >= 0 && game.pestForm() === 'giga' ? 'giga' : left <= 6 ? 'last' : 'play'); }
  async function present(ev) { for (let i = 0; i < ev.length; i++) { if (dead) return; const e = ev[i]; if (e.done) continue; await E[e.e]?.(e, { rest: ev.slice(i + 1), human: P(S.turn).human }); } }

  // ---------- 地図の まち・ランドマークを タップ ----------
  function tapMap(x, y) { if ($('.sheet', panel)) return; const m = stage.markAt(x, y), t = stage.nearest(x, y, B.townIds.map((q) => B.towns[q].node), 40), q = t != null && stage.project(t), d = m && stage.project(m.frame, 1); if (m && (t == null || Math.hypot(d.x - x, d.y - y) < Math.hypot(q.x - x, q.y - y))) { SE.toggle(); stage.bounce(m); markPanel(panel, game, D, m); } else if (t != null) townPanel(panel, game, D, B.nodes[t].town); }

  // ---------- 人の 手 ----------
  const lv = (p) => P(p).quizLv, guide = (p) => { const g = settings().guide; return g === 'on' || g === true || (g !== 'off' && lv(p) === 1); };
  function humanRoll(p) {
    return new Promise((ok) => {
      const pl = P(p), n = pl.items.length, inc = game.shopsOf(p).reduce((s, i) => s + game.income(i), 0), on = S.pest.on === p, d = 1 + (pl.fx.pass ? 1 : 0) + (pl.fx.dice || 0);
      const A = hud.setAct(`<button class="btn sun" data-a="bag">🎒<span>カプセル<small>${n}こ</small></span></button><button class="btn red big pulse" data-a="roll">🎲 さいころ${d > 1 ? ` ×${d}` : ''}</button><div class="info slim"><b>${on ? `👛 ${PEST.name}つき！` : `1年の もうけ ${money(inc)}`}</b><span>${on ? (S.pest.sleep ? 'いまは ねむって いる' : 'すれちがうと うつせるよ') : pl.fx.slow ? '🐌 さいころ はんぶん' : `${S.month}月・${pl.name}の ばん`}</span></div>`);
      const done = (a) => { document.removeEventListener('keydown', key); hud.setAct(''); ok(a); }, key = (e) => { if ((e.key === ' ' || e.key === 'Enter') && !busyPanel()) { e.preventDefault(); done({ type: 'roll' }); } }; document.addEventListener('keydown', key);
      A.onclick = async (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'roll') done({ type: 'roll' }); else if (a === 'bag' && !busyPanel()) { const r = await itemsPanel(panel, game); if (r) done({ type: 'item', ...r }); } };
      abort = () => done(null); if (!store.get('seen', {}).roll) { store.set('seen', { ...store.get('seen', {}), roll: 1 }); toast(`🎲 さいころを ふって、🚩もくてきちを めざそう！`, 3600); }
    });
  }
  function humanMove(p) {
    return new Promise((ok) => {
      const { n, to } = game.options(), list = [...to.keys()].map((k) => ({ n: k, town: B.nodes[k].kind === 'town' })), dg = game.goalKnown() ? stage.distFrom(S.goal) : null; let sel = null;
      const best = dg && guide(p) ? list.reduce((a, b) => (dg[b.n] < dg[a.n] || (dg[b.n] === dg[a.n] && b.town) ? b : a)).n : null, here = P(p).at;
      stage.setMarks(list, best); closeMap(); stage.map.focusLabels([here, S.goal, ...list.map((m) => m.n)]); stage.shift(0, 0.05); stage.fit([here, ...list.map((m) => m.n)], { min: stage.V.start * 0.85, max: stage.V.start * 2.6 });
      const info = (k) => { const N = B.nodes[k], len = to.get(k).length, gd = dg ? `もくてきちまで あと <b class="in">${dg[k]}</b>マス${len < n && k !== S.goal ? '' : ''}` : ''; if (N.kind !== 'town') return `<b>${KIND[N.kind][0]} ${KIND[N.kind][1]}</b><span>${gd}</span>`; const t = B.towns[N.town], sh = N.shops, free = sh.filter((i) => S.shops[i].o < 0); return `<b>${k === S.goal && dg ? '🚩 ' : '🚉 '}${nm(t)}${k === S.goal && dg && len === n ? ' <span class="badge">ぴったり！</span>' : ''}</b><span>${sh.map((i) => B.shops[i].icon).join('')} ${free.length ? `買える お店 ${free.length}つ` : 'お店は ぜんぶ 売れた'}　${gd}</span>`; };
      // おりられる まちの ボタン（目的地に 近い じゅん。地図が こみあって いても 選べる）
      const chips = list.filter((m) => m.town).sort((a, b) => (dg ? dg[a.n] - dg[b.n] : to.get(b.n).length - to.get(a.n).length)).slice(0, 14).map((m) => m.n); let scroll = 0;
      const chipH = () => (chips.length > 1 ? `<div class="chips">${chips.map((k) => { const N = B.nodes[k], mineN = N.shops.filter((i) => S.shops[i].o === p).length, free = N.shops.filter((i) => S.shops[i].o < 0).length; return `<button data-chip="${k}" data-snd="none" class="${k === sel ? 'on' : ''}">${k === S.goal && dg ? '🚩' : mineN && free ? '🌟' : free ? '🏪' : '🚉'} ${nm(B.towns[N.town])}${dg ? `<small>あと${dg[k]}</small>` : ''}</button>`; }).join('')}</div>` : '');
      const draw = () => { scroll = $('.chips', hud.act)?.scrollLeft ?? scroll; hud.setAct(`${chipH()}<div class="num"><span>${n}</span></div><div class="info">${sel == null ? `<b>行き先を タップ</b><span>${list.some((m) => m.town) ? '🚉 まちには、とちゅうでも おりられるよ' : `ちょうど ${n}マス {進|すす}めるよ`}${best != null ? '。⭐は 近道' : ''}</span>` : info(sel)}</div><button class="btn red big ${sel == null ? '' : 'pulse'}" data-a="go" ${sel == null ? 'disabled' : ''}>行く</button>`, 'mv').onclick = (e) => { const c = e.target.closest('[data-chip]'); if (c) { pick(+c.dataset.chip); return; } if (e.target.closest('[data-a="go"]') && sel != null) done({ type: 'move', node: sel }); }; const c = $('.chips', hud.act); if (c) c.scrollLeft = scroll; };
      const pick = (k) => { if (k === sel) { done({ type: 'move', node: k }); return; } sel = k; SE.toggle(); stage.setPath(here, to.get(k)); draw(); };
      const done = (a) => { stage.ui.onTap = null; document.removeEventListener('keydown', key); stage.setMarks([]); stage.setPath(0, null); stage.map.focusLabels(null); stage.shift(); hud.setAct(''); SE.ok(); ok(a); };
      const key = (e) => { if (busyPanel()) return; const i = list.findIndex((m) => m.n === sel); if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Tab') { e.preventDefault(); sel = null; pick(list[(i + (e.key === 'ArrowLeft' ? -1 : 1) + list.length) % list.length].n); } else if ((e.key === 'Enter' || e.key === ' ') && sel != null) { e.preventDefault(); done({ type: 'move', node: sel }); } }; document.addEventListener('keydown', key);
      stage.ui.onTap = (x, y) => { const k = stage.nearest(x, y, list.map((m) => m.n), Math.max(44, canvas.clientWidth * 0.045)); if (k != null) pick(k); else tapMap(x, y); };
      if (list.length === 1) { sel = list[0].n; stage.setPath(here, to.get(sel)); } draw(); abort = () => done(null);
    });
  }
  let shop = null, abort = null;
  async function humanAct() {
    const p = S.turn, o = game.options();
    if (S.phase === 'roll') { stage.ui.onTap = tapMap; const a = await humanRoll(p); stage.ui.onTap = null; $('.sheet.town .row [data-a="close"], .sheet.lm [data-x]', panel)?.click(); return a; }
    if (S.phase === 'move') return humanMove(p);
    if (S.phase === 'quiz') { if (o.why === 'pest') SE.pest(); quizOpen.q = quizPanel(panel, game, D, o.q, { why: o.why, geo: await geo, char: P(p).char, name: P(p).name }); return { type: 'answer', choice: await quizOpen.q.ask() }; }
    if (S.phase === 'shop') { if (!shop) { const t = B.nodes[P(p).at].town; stage.look(stage.at(p).p, { dist: stage.V.start * 0.62, pitch: stage.V.pitch - 6 }); stage.shift(...(innerWidth < innerHeight * 0.8 ? [0, 0.22] : [0.2, 0])); shop = townPanel(panel, game, D, t, { play: true, first: P(p).visited[t] === 1, quizLv: lv(p) }); } const a = await shop.next(); if (a.type === 'leave') { shop.close(); shop = null; stage.shift(); } return a; }
    if (S.phase === 'discard') return { type: 'discard', index: await discardPanel(panel, game) };
    return null;
  }
  async function cpuAct() {
    if (S.phase === 'roll') await pause(260); const a = choose(game);
    if (S.phase === 'move') { const { to } = game.options(); stage.setMarks([...to.keys()].map((k) => ({ n: k, town: B.nodes[k].kind === 'town' }))); stage.setPath(P(S.turn).at, to.get(a.node)); await pause(560); }
    return a;
  }
  // ---------- 進行 ----------
  async function run() {
    bgm(); if (S.phase === 'start') await present(game.apply({ type: 'start' })); else { hud.all(); const p = P(S.turn); watching = !p.human; setSpeed(p.human); skipBar(watching); focus(S.turn, { now: true }); await tell('つづきから {始|はじ}めるよ！', { emoji: '📖' }, 1200); }
    save();
    while (!dead && S.phase !== 'over') { const a = await (P(S.turn).human ? humanAct() : cpuAct()); if (dead || !a) return; const ev = game.apply(a); save(); await present(ev); if (shop) shop.render(); }
    if (dead) return; store.del('save'); onOver(game, stage);
  }
  function dispose() { dead = true; skip(); document.removeEventListener('pointerdown', ptr); shop?.close(); abort?.(); float.innerHTML = ''; panel.innerHTML = ''; $('#hud').hidden = true; $('#hud').innerHTML = ''; stage.dispose(); }
  return { game, stage, hud, run, dispose, D };
}
export { CHARS, $$ };
