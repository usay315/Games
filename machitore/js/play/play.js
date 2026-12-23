// 遊びの進行：頭脳（engine）の出来事を順に見せ、人の手・CPUの手を受けとって次へ進める
import { CONFIG, SEASON_OF_MONTH, CATEGORY_NAME, CATEGORY_ICON } from '../config.js';
import { ITEMS } from '../rules/items.js';
import { CHARACTERS, PLAYER_COLORS } from '../characters.js';
import { createGame } from '../rules/engine.js';
import { chooseAction } from '../rules/cpu.js';
import { withKana } from '../rules/quiz.js';
import { createStage } from '../scene/stage.js';
import {
  $,
  $$,
  ruby,
  nameWithKana,
  faceImage,
  htmlToElement,
  money,
  createHud,
  sayBox,
  sheet,
  toast,
} from '../ui/dom.js';
import { sfx as SE, playBgm, setHorn } from '../sound/sound.js';
import {
  PEST_INFO,
  loadMapShape,
  townPanel,
  quizPanel,
  itemsPanel,
  discardPanel,
  capsulePanel,
  settlePanel,
  rankPanel,
  playerPanel,
  menuPanel,
  landmarkPanel,
  SPEED_OPTIONS,
  CPU_SPEED_RATE,
  seasonNote,
  givePanel,
  goalPanel,
  lessonEndPanel,
  airportPanel,
  jankenPanel,
  jankenResultPanel,
  cupResultPanel,
  duelPanel,
} from '../ui/panels.js';
import {
  card,
  localBody,
  friendBody,
  trioBody,
  newsBody,
  warnBody,
  omikujiBody,
  monthPop,
  yearPanel,
  friendPowerText,
  WEATHER,
  LOCAL_EFFECT_TEXT,
  townName,
  areaName,
  regionName,
  missionText,
  missionIcon,
  missionLine,
} from '../ui/cards.js';
import { speak, hush } from '../sound/voice.js';
import { createEmotes } from './emotes.js';
import { SPOT_INFO } from '../rules/spots.js';
import { seasonOf } from '../sound/tunes.js';
import { equippedGoods } from '../save/tickets.js';
import { createCoach } from './lesson.js';
import { createPlayLog } from './play-log.js';
import {
  store,
  zukan,
  addLandmark,
  addTown,
  addShop,
  addToZukan,
  addQuiz,
  settings,
  setSetting,
  saveGame,
  deleteSave,
  countUp,
  learnFeature,
  checkMedals,
} from '../save/profile.js';

const KIND = {
  plus: ['🔵', '青の マス（お金が もらえる）'],
  minus: ['🔴', '赤の マス（お金が 出ていく）'],
  capsule: ['💊', 'カプセルの マス'],
  quiz: ['❓', 'クイズの マス'],
  happen: ['⚡', 'ハプニングの マス'],
  ...SPOT_INFO,
};
const V = new URL(import.meta.url).search;
const FAST = +new URLSearchParams(location.search).get('speed') || 0; // ?speed=60：自動テスト用（待ち時間なし）

export async function startPlay({ mapData, opts, canvas, onQuit, onOver, slot = 0, lesson = false }) {
  const game = createGame(mapData, opts);
  const { state, board } = game;
  const geo = loadMapShape(mapData.id);
  const panel = $('#panel');
  const float = $('#float');
  const stage = await createStage(canvas, game, mapData, {
    url: V,
    font: "'MT Head', sans-serif",
    dieSkin: equippedGoods('dice'),
  });
  const say = sayBox($('#panel'));
  let dead = false;
  let watching = false;
  let overview = false;
  let dash = false;
  const trail = equippedGoods('trail');
  setHorn(equippedGoods('horn')?.id);
  const coach = lesson
    ? createCoach(game)
    : !zukan().plays && !store.get('feat', {}).lesson && state.round < CONFIG.calm && state.players.some((p) => p.human)
      ? createCoach(game, { months: CONFIG.calm })
      : null;
  const taps = new Set();
  const eye = createPlayLog(state, { save: !lesson && !FAST });
  let trace = null;
  const P = (i) => state.players[i];
  const C = (i) => PLAYER_COLORS[i];
  const name = (i) => `<b style="color:${C(i)}">${P(i).name}</b>`;
  const hints = () => {
    const t = board.towns[board.nodes[state.goal].town];
    const a = board.areas[t.area];
    const r = mapData.regions.find((x) => x.id === t.region);
    return [
      t.hint,
      `${r.name}に あるよ`,
      mapData.id === 'world' ? `国は ${withKana(a.name, a.kana)}` : `${withKana(a.name, a.kana)}に あるよ`,
    ].slice(0, Math.max(1, state.hints));
  };
  const hud = createHud($('#hud'), game, {
    hints,
    emo: () => emo.open(),
    map: toggleMap,
    fast: cycleSpeed,
    menu: openMenu,
    year: () => {
      if (!busyPanel()) yearPanel(panel, game, mapData);
    },
    goal: () => {
      if (state.goal >= 0 && state.phase !== 'start' && !busyPanel()) {
        SE.toggle();
        goalPanel(panel, game, mapData, { hints });
      }
    },
    player: (p) => {
      if (!busyPanel()) playerPanel(panel, game, p);
    },
  });
  const busyPanel = () => !!$('.sheet:not(.cp):not(.town)', panel);
  // はやさ：pace（ぜんぶの番）× CPUの番のはやさ。「とばす」はこの番だけでも使える
  const fastB = $('[data-t="fast"]', hud.tools);
  const spdName = () => {
    fastB.lastElementChild.textContent = SPEED_OPTIONS.find((s) => s[0] === settings().pace)?.[1] || '';
  };
  spdName();
  let jump = false;
  const brief = () => settings().scene === 'short';
  function setSpeed(human) {
    const s = settings();
    stage.speed =
      FAST || (human ? s.pace : jump || s.cpu === 'skip' ? CPU_SPEED_RATE.skip : s.pace * (CPU_SPEED_RATE[s.cpu] || 1));
  }
  const refresh = () => {
    spdName();
    setSpeed(!watching);
  };
  function cycleSpeed() {
    const i = SPEED_OPTIONS.findIndex((s) => s[0] === settings().pace);
    const n = SPEED_OPTIONS[(i + 1) % SPEED_OPTIONS.length];
    setSetting('pace', n[0]);
    refresh();
    toast(`すすむ はやさ：<b>${n[1]}</b>`, 1000);
  }
  function skipBar(on) {
    if (!on || FAST || settings().cpu === 'skip') {
      hud.setAct('');
      return;
    }
    hud.setAct('<button class="btn skipT" data-a="jump">⏭ この 番を とばす</button>', 'cpu').onclick = (e) => {
      if (!e.target.closest('[data-a="jump"]')) return;
      jump = true;
      setSpeed(false);
      hud.setAct('');
      skip();
    };
  }
  async function openMenu() {
    if (busyPanel()) return;
    const r = await menuPanel(panel, game, {
      onSpeed: refresh,
      onTune: bgm,
      onGfx: stage.setGraphics,
      onYears: (y) => {
        game.setYears(y);
        hud.calendar();
        save();
      },
      onPlayer: swap,
    });
    if (r === 'quit') {
      save();
      onQuit();
    }
  }
  const save = () => {
    if (!lesson && state.phase !== 'over' && state.phase !== 'start') saveGame(slot, state);
  };

  // とちゅうで人と CPUを入れかえる：いままさにその人の番なら、番のつづきから入れかわる
  function swap(p, human) {
    game.setHuman(p, human);
    hud.players();
    save();
    if (p === state.turn && stop && !['quiz', 'cup', 'janken'].includes(state.phase)) {
      shop?.close();
      shop = null;
      stage.shift();
      watching = !human;
      setSpeed(human);
      skipBar(watching);
      stop();
    }
  }
  const medal = () => {
    for (const m of checkMedals()) toast(`🏅 <b>メダル</b> ${m.icon} ${m.name}`, 2600 / Math.max(1, stage.speed * 0.5));
  };
  const first = (f, html, emoji) => {
    if (!learnFeature(f) || !html) return null;
    const t = performance.now();
    return tell(`<span class="badge">あたらしい！</span> ${html}`, { emoji }, 4200).then(() => {
      eye.note(performance.now() - t < CONFIG.playLog.quick * 1000);
      return true;
    });
  }; // 新しい遊びは、出たときに 1回だけせつめい

  // ---------- 見わたす・タップで先へ ----------
  function toggleMap(b) {
    overview = !overview;
    b?.classList.toggle('on', overview);
    const e = $('[data-t="map"]', hud.tools);
    e.classList.toggle('on', overview);
    if (overview) {
      const g = game.goalKnown() ? board.nodes[state.goal] : null;
      const me = board.nodes[P(state.turn).at];
      const m = stage.geo.sphere
        ? { lon: me.lon, lat: Math.max(-35, Math.min(45, me.lat)) }
        : state.regions || !g
          ? null
          : stage.geo.home;
      if (m) stage.look(m, { dist: stage.viewRange.all, pitch: 66 });
      else {
        stage.fit(
          board.townIds.map((t) => board.towns[t].node),
          { max: stage.viewRange.all },
        );
      }
    } else focus(state.turn);
  }
  const closeMap = () => {
    if (overview) {
      overview = false;
      $('[data-t="map"]', hud.tools).classList.remove('on');
    }
  };
  const focus = (p, o) => {
    closeMap();
    stage.lookAtPlayer(p, o);
  };
  const pause = (ms) =>
    dead
      ? Promise.resolve()
      : new Promise((ok) => {
          const f = () => {
            taps.delete(f);
            ok();
          };
          taps.add(f);
          stage.wait(ms * (brief() ? 0.55 : 1)).then(() => f());
        });
  const talk = (html, on = !watching) => (on && stage.speed < 3 ? speak(html) * stage.speed * (brief() ? 1.8 : 1) : 0); // 読み上げ：声が終わるまで待つ（さわれば先へ）
  const skip = () => {
    for (const f of [...taps]) f();
  };
  const ptr = (e) => {
    if (!e.target.closest('button, .sheet')) skip();
  };
  document.addEventListener('pointerdown', ptr);

  // ---------- うかぶ字・もくてきちのやじるし ----------
  const fls = new Set();
  function floatText(at, html, neg) {
    const e = htmlToElement(`<div class="fl ${neg ? 'neg' : ''}" style="opacity:0">${html}</div>`);
    float.append(e);
    const f = { e, at, t: performance.now(), d: 1500 / Math.max(1, stage.speed * 0.8) };
    fls.add(f);
  }
  const emo = createEmotes({
    state,
    hud,
    alive: () => !dead,
    bubble: (p, html) => {
      const e = htmlToElement(`<div class="fl emo" style="opacity:0">${html}</div>`);
      float.append(e);
      fls.add({ e, at: over(p), t: performance.now(), d: 2400, up: 5.2, w: e.offsetWidth / 2 + 8 });
    },
  });
  const arrow = htmlToElement('<div class="dirArrow" hidden><i></i></div>');
  float.append(arrow);
  stage.handlers.onFrame = () => {
    const now = performance.now();
    for (const f of fls) {
      const k = (now - f.t) / f.d;
      if (k >= 1) {
        f.e.remove();
        fls.delete(f);
        continue;
      }
      const q = stage.project(typeof f.at === 'function' ? f.at() : f.at, f.up || 3.6 + k * 2.4);
      if (f.w) {
        q.x = Math.min(innerWidth - f.w, Math.max(f.w, q.x));
        q.y = Math.min(innerHeight * 0.72, Math.max(110, q.y));
      }
      f.e.style.left = `${q.x}px`;
      f.e.style.top = `${q.y}px`;
      f.e.style.opacity = k > 0.75 ? (1 - k) * 4 : 1;
    }
    const show = state.phase === 'move' && P(state.turn).human && game.goalKnown() && !watching;
    let q;
    if (show) q = stage.project(state.goal, 1);
    arrow.hidden = !show || q.on;
    if (!arrow.hidden) {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      let dx = q.x - w / 2;
      let dy = q.y - h / 2;
      if (q.back) {
        dx = -dx;
        dy = -dy;
      }
      const k = Math.min((w / 2 - 60) / Math.max(1, Math.abs(dx)), (h / 2 - 170) / Math.max(1, Math.abs(dy)));
      arrow.style.left = `${w / 2 + dx * k}px`;
      arrow.style.top = `${h / 2 + dy * k}px`;
      arrow.firstElementChild.innerHTML = `🚩 あと${game.dist(state.goal, P(state.turn).at)}`;
    }
  };
  function pop(at, icons) {
    // 名物がとび出す（絵文字）
    const q = stage.project(at, 1.5);
    const n = icons.length;
    icons.forEach((c, i) => {
      const a = ((i + 0.5) / n - 0.5) * 2.2;
      const e = htmlToElement(
        `<i class="popE" style="left:${q.x}px;top:${q.y}px;--x:${(Math.sin(a) * 9).toFixed(1)}em;--y:${(-7 - Math.cos(a) * 4 - (i % 3)).toFixed(1)}em;--r:${(i % 2 ? 1 : -1) * 40}deg;animation-delay:${(i * 0.09).toFixed(2)}s">${c}</i>`,
      );
      float.append(e);
      setTimeout(() => e.remove(), 2600);
    });
  }
  async function show(body, { human = true, long = 3400, short = 1700, isFirst = true, cls = '' } = {}) {
    if (!human && stage.speed >= 6) return;
    const c = card(panel, body, cls);
    await pause(Math.max(human ? (isFirst ? long : short) : 1500, talk(body, human)));
    c.close();
  } // カード：さわると先へ
  const fx = (kind, ms) => {
    const e = htmlToElement(`<div class="wx ${kind}"></div>`);
    $('#float').append(e);
    setTimeout(() => e.remove(), ms);
  };
  const regionTowns = (r) => board.townIds.filter((t) => board.towns[t].region === r).map((t) => board.towns[t].node);
  const over = (p) => () => {
    const t = stage.tokens[p];
    return { p: t.pos.clone().addScaledVector(t.up, t.h), up: t.up };
  };
  function shout(html, ms = 1500, small = '') {
    const e = htmlToElement(`<div class="shout">${ruby(html)}${small ? `<small>${ruby(small)}</small>` : ''}</div>`);
    panel.append(e);
    return pause(Math.max(ms, talk(`${html}。${small}`))).then(() => e.remove());
  }
  async function tell(html, o = {}, ms = 1500) {
    say.show(html, o);
    await pause(Math.max(ms, talk(html)));
    say.hide();
  }
  const note = (html, ms = 2400) => {
    if (stage.speed < 6) {
      talk(html);
      toast(html, ms / Math.max(1, stage.speed * 0.6), 'nt');
    }
  }; // 待たせないお知らせ（上に出て、じどうで消える）
  let coachE = null;
  const teach = (phase) => {
    coachE?.remove();
    coachE = null;
    const t = coach?.tip(phase);
    if (t) {
      coachE = htmlToElement(`<div class="coach">${faceImage('gaku')}<div>${ruby(t)}</div></div>`);
      $('#float').append(coachE);
      talk(t, true);
    }
  };

  // ---------- 出来事を見せる ----------
  const quizOpen = { q: null };
  const E = {
    async start(e) {
      const t = board.towns[e.town];
      state.players.forEach((p) => {
        stage.rest(p.i, true);
        hud.count(p.i, e.each?.[p.i] ?? e.money, 900);
      });
      stage.lookAtPlayer(0, { dist: stage.viewRange.start * 1.15 });
      SE.whistle();
      await shout('しゅっぱつ！', 1500, `${withKana(t.name, t.kana)}から スタート`);
      if (!brief()) {
        await tell(
          `みんなに <b>${money(e.money)}</b>と カプセルを くばったよ。お店を 買って、もうけを ふやそう！`,
          { emoji: '🎒' },
          2600,
        );
      }
      if (state.opts.coop && !brief()) {
        const t = game.team();
        await tell(
          `<b>みんなで</b>：みんなの そうしさんを 足して <b>${money(t.target)}</b>を めざそう！ お金は わけ合えるよ`,
          { emoji: '🤝' },
          4200,
        );
      }
    },
    async goal(e, { human }) {
      stage.setGoal();
      hud.setGoal();
      hud.goalBar();
      const t = board.towns[board.nodes[e.node].town];
      const a = board.areas[t.area];
      const r = mapData.regions.find((x) => x.id === t.region);
      if (!e.known) {
        SE.month();
        await shout('なぞなぞの もくてきち', 1300);
        await tell(`ヒント①「${t.hint}」。どこの まちかな？`, { emoji: '🕵️' }, 4200);
        return;
      }
      if (!brief() && stage.speed < 3) {
        // ルーレット：近くのまちを光が走って、だんだんおそくなって止まる
        const near = board.townIds
          .map((t) => board.towns[t].node)
          .filter((n) => n !== e.node)
          .sort((a, b) => far(a, e.node) - far(b, e.node))
          .slice(0, 18);
        const pickN = near.sort(() => Math.random() - 0.5).slice(0, 8);
        SE.capsule();
        stage.fit([e.node, ...pickN], { k: 7, max: stage.viewRange.far * 1.2 });
        await pause(260);
        await stage.roulette(e.node, pickN, SE.spin);
      }
      stage.look(
        { lon: board.nodes[e.node].lon, lat: board.nodes[e.node].lat },
        { dist: stage.viewRange.start * 1.3, k: human ? 3 : 5 },
      );
      await pause(stage.speed < 3 ? 320 : 700);
      SE.arrive();
      stage.spray(stage.map.nodeFrame[e.node], 40, { colors: stage.confettiColors, speed: 13, life: 1.6 });
      await shout(
        withKana(t.name, t.kana),
        1350,
        `つぎの もくてきち（${r.name}${t.name === a.name ? '' : `・${withKana(a.name, a.kana)}`}）`,
      );
      const m = stage.markOf(t.id);
      if (m) stage.bounce(m);
      if (!brief()) note(`🚩 ${t.fact || t.hint}`, 5200);
    },
    async month(e) {
      stage.season(e.month);
      hud.calendar();
      hud.goalBar();
      SE.month();
      const first = e.month % 3 === 0 || state.round === 0;
      if (state.opts.riddle && state.round > 0) {
        if (e.known && state.hints === CONFIG.riddleHints + 1) {
          stage.setGoal();
          hud.setGoal();
          hud.goalBar();
          await tell('ヒントが ぜんぶ 出た！ もくてきちが 地図で 光ったよ', { emoji: '🚩' }, 1800);
        } else if (!e.known) await tell(`あたらしい ヒント「${hints().at(-1)}」`, { emoji: '🕵️' }, 1900);
      }
      const last = state.opts.years === state.year && ((3 - e.month + 12) % 12) + 1;
      if (last === 6) {
        playBgm('last');
        await shout('のこり 半年！', 1300);
      }
      monthPop(
        panel,
        e.month,
        e.month === 7 ? '夏休み：みんなの {次|つぎ}の さいころが 1こ ふえる' : first ? seasonNote(e.month) : '',
        (first || e.month === 7 ? 3000 : 1700) / Math.max(1, stage.speed * 0.5),
      );
    },
    async turn(e) {
      hud.all();
      eye.turn(e.p, state);
      const p = P(e.p);
      if (p.human) bgm();
      watching = !p.human;
      jump = jump && watching;
      setSpeed(p.human);
      skipBar(watching);
      focus(e.p);
      if (state.players.filter((q) => q.human).length > 1 || !p.human) {
        if (stage.speed < 6 && (p.human || !brief())) {
          const c = htmlToElement(
            `<div class="turnCard" style="--c:${C(e.p)}">${faceImage(p.char)}${p.name}の ばん</div>`,
          );
          panel.append(c);
          if (p.human) SE.whistle();
          await pause(p.human ? 720 : 480);
          c.remove();
        }
      }
    },
    async roll(e) {
      dash = e.dice.length >= 3;
      SE.dice();
      await stage.roll(e.dice, SE.diceHit);
      if (e.twin) {
        SE.star();
        await shout('ゾロ目！', 900, '🍀 ラッキー！ お金も もらえる');
      }
      if (e.plus) {
        await tell(
          `${e.dice.join(' ＋ ')}${e.slow ? '（はんぶん）' : ''} ${e.plus > 0 ? `＋ ${e.plus} 🎵` : `− ${-e.plus} 🪨`} ＝ <b>${e.n}</b>`,
          {},
          760,
        );
      } else if (e.dice.length > 1 || e.slow) {
        await tell(
          e.slow ? `🐌 のろのろ… はんぶんで <b>${e.n}</b>` : `${e.dice.join(' ＋ ')} ＝ <b>${e.n}</b>`,
          {},
          640,
        );
      } else await pause(200);
      await stage.hideDice();
    },
    async move(e, { rest }) {
      // とちゅうでひろうお金・うつるカラッポンも、そのマスで見せる
      const drops = {};
      const areas = {};
      const h = P(e.p).human;
      const touch = rest.find((x) => x.type === 'touch');
      for (const x of rest) {
        if (x.type === 'money' && x.why === 'drop') {
          drops[x.node] = x;
          x.done = true;
        }
        if (x.type === 'newarea' && e.path.includes(x.node)) {
          areas[x.node] = x;
          x.done = true;
        }
      }
      if (touch && !touch.by) touch.done = true;
      const tn = touch && !touch.by ? e.path.find((n) => state.players[touch.to].at === n) : -1;
      const wait = [];
      stage.setMarks([]);
      stage.setPath(0, null);
      let i = 0;
      const n = e.path.length;
      SE.whistle();
      await stage.travel(e.p, e.from, e.path, {
        step: Math.max(dash ? 95 : 125, 245 - n * 11),
        fast: dash,
        onStep: (k) => {
          if (h && areas[k]) newArea(areas[k]);
          SE.step(i++);
          hud.goalBar(e.p, k);
          if (trail && h) stage.spray(stage.map.nodeFrame[k], 7, { colors: trail.colors, speed: 6, life: 0.9 });
          if (drops[k]) {
            SE.coin(4);
            stage.spray(stage.map.nodeFrame[k], 16);
            floatText(k, `💰＋${money(drops[k].d)}`);
            hud.count(e.p, drops[k].left);
            stage.syncBags();
          }
          if (k === tn) {
            SE.touch();
            wait.push(stage.pestTo(touch.to));
            floatText(k, '👛 うつった！', true);
          }
          if (state.rb == null && stage.rainbowNode() === k) {
            SE.rainbow();
            stage.spray(stage.map.nodeFrame[k], 40, { colors: stage.confettiColors, speed: 13, life: 1.6 });
          }
        },
      });
      await stage.rest(e.p);
      stage.settleAll(e.p);
      await Promise.all(wait);
      if (touch && !touch.by) {
        hud.players();
        await tell(`${PEST_INFO.name}が ${name(touch.from)}から ${name(touch.to)}に うつった！`, { emoji: '👛' }, 1500);
      }
    },
    async money(e) {
      if (
        [
          'income',
          'leader',
          'debt',
          'buy',
          'grow',
          'cheer',
          'close',
          'harvest',
          'catday',
          'storm',
          'omikuji',
          'bank',
          'store',
          'prep',
          'give',
          'cake',
          'half',
          'areas',
          'jan',
          'cup',
          'sellshop',
        ].includes(e.why)
      ) {
        if (
          [
            'half',
            'areas',
            'jan',
            'cup',
            'cheer',
            'close',
            'harvest',
            'catday',
            'storm',
            'omikuji',
            'give',
            'cake',
          ].includes(e.why)
        ) {
          floatText(over(e.p), `${e.d > 0 ? '＋' : ''}${money(e.d)}`, e.d < 0);
        }
        hud.count(e.p, e.left);
        return;
      }
      const up = e.d > 0;
      up ? SE.coin(e.why === 'goal' ? 8 : 3) : SE.lose();
      floatText(over(e.p), `${up ? '＋' : ''}${money(e.d)}`, !up);
      hud.count(e.p, e.left);
      if (up) stage.spray(stage.tokenFrame(e.p), Math.min(40, 8 + Math.floor(e.d / 80)));
      if (e.cat) toast('🐱 まねきねこ！ 3ばい', 1000);
      await pause(
        e.why === 'goal' ? 900 : ['local', 'trio', 'expo', 'rainbow', 'mission', 'fest'].includes(e.why) ? 420 : 620,
      );
    },
    // ---- 長いたびの楽しみ：ミッション・スタンプ・半分 ----
    newarea(e) {
      if (P(e.p).human) newArea(e);
    },
    async areas(e) {
      if (P(e.p).human) SE.star();
      note(
        `${mapData.id === 'world' ? '🌐 国' : '🗾 {県|けん}'}の スタンプが <b>${e.n}こ</b>！ ${name(e.p)}に ごほうび`,
      );
    },
    async half(e) {
      SE.coin(4);
      hud.goalBar(e.p);
      note(`🏁 <b>半分 こえた！</b> ${name(e.p)}は あと ${e.left}マス`);
    },
    async mission(e) {
      if (!P(e.p).human) return;
      SE.news();
      const isFirst = await first(
        'mission',
        '<b>よりみち ミッション</b>：もくてきちへ 行く とちゅうの 小さな 目あて。できたら お金が もらえる。上の 赤い ところを タップすると、いつでも 見られるよ',
        '📌',
      );
      note(
        `📌 ${name(e.p)}の ミッション<br><b>${missionIcon(e.m)} ${missionText(e.m, board)}</b>`,
        isFirst ? 5000 : 3800,
      );
    },
    async msdone(e) {
      hud.players();
      if (!P(e.p).human && stage.speed >= 3) return;
      SE.arrive();
      stage.spray(stage.tokenFrame(e.p), 34, { colors: stage.confettiColors, speed: 12, life: 1.6 });
      if (P(e.p).human) {
        await shout(
          'ミッション クリア！',
          1000,
          `📌 ${missionText(e.m, board)}${e.last ? '（びりの 人は 1.5{倍|ばい}）' : ''}`,
        );
      } else note(`📌 ${name(e.p)}が ミッションを クリア！`);
    },
    async onsen(e) {
      SE.heal?.() || SE.friend();
      hud.players();
      stage.spray(stage.tokenFrame(e.p), 24, { colors: ['#ffffff', '#ffe3d6', '#ffd0b8'], speed: 5, life: 1.8 });
      stage.setPest();
      const t = townName(board.towns[e.town]);
      if (!P(e.p).human) {
        note(`♨️ ${name(e.p)}は ${t}の 近くの {温泉|おんせん}で ひと休み`);
        return;
      }
      await shout(
        'いい ゆだな〜',
        1300,
        `♨️ ${t}の 近くの {温泉|おんせん}：つぎの さいころが 1こ ふえる${e.pest ? '。カラッポンも ぐっすり' : ''}`,
      );
    },
    // ---- 家族でもりあがる ----
    async janken(e) {
      const h = P(e.p).human || P(e.q).human;
      if (h) learnFeature('janken');
      if (e.win >= 0 && !h) emo.cpu(1, -1, e.win);
      if (!h) {
        if (e.end) {
          note(
            `✊ ${name(e.p)}と ${name(e.q)}が じゃんけん！ ${e.win >= 0 ? `${name(e.win)}の {勝|か}ち` : 'なかよし{賞|しょう}'}`,
          );
        }
        return;
      }
      SE.dice();
      await shout('じゃん けん…', 620);
      SE.special();
      const s = jankenResultPanel(panel, game, e);
      if (e.win >= 0) {
        P(e.win).human ? SE.right() : SE.pop();
        stage.spray(stage.tokenFrame(e.win), 26, { colors: stage.confettiColors, speed: 11, life: 1.4 });
      }
      await pause(e.end ? 1500 : 900);
      s.close();
    },
    async cup(e) {
      if (e.act === 'open') {
        hud.setAct('');
        setSpeed(true);
        SE.news();
        playBgm('win');
        await shout(
          'クイズ大会！',
          1500,
          `🏆 ${e.year}年目の おわり：みんな 1{問|もん}ずつ。ぜんいん せいかいで おまけ！`,
        );
      } else if (e.act === 'answer') {
        if (P(e.p).human && quizOpen.q) {
          addQuiz(mapData.id, P(e.p).quizLv, e.q, e.ok);
          talk(`${e.ok ? 'せいかい！' : 'おしい！'}${e.q.why}`, true);
          await quizOpen.q.reveal(e.choice, e.ok, '');
          quizOpen.q.close();
          quizOpen.q = null;
        }
      } else {
        e.all ? SE.arrive() : SE.star();
        const s = cupResultPanel(panel, game, e);
        if (e.all)
          for (const r of e.rows)
            stage.spray(stage.tokenFrame(r.p), 30, { colors: stage.confettiColors, speed: 12, life: 1.6 });
        await pause(2800);
        s.close();
        emo.cpu(e.all ? 0 : 5);
        bgm();
      }
    },
    async nori(e) {
      SE.fest();
      hud.players();
      stage.spray(stage.tokenFrame(e.p), 34, { colors: stage.confettiColors, speed: 12, life: 1.6 });
      await first(
        'nori',
        `<b>ノリノリ</b>：はなれて まけて いる 人が なれる。3か月 さいころに <b>＋${CONFIG.party.nori.plus}</b>、赤の マスでも へらない！`,
        '🎵',
      );
      note(`🎵 <b>ノリノリ！</b> ${name(e.p)}は 3か月 さいころ ＋${CONFIG.party.nori.plus}`, 3000);
      emo.cpu(5, -1, e.p);
    },
    async noriguard(e) {
      SE.shield();
      floatText(over(e.p), '🎵 へらない！');
      await pause(600);
    },
    async rock(e) {
      hud.players();
      if (!P(e.p).human) return;
      learnFeature('rock');
      SE.special();
      const t = board.towns[e.town];
      const n = board.nodes[t.node];
      stage.look({ lon: n.lon, lat: n.lat }, { dist: stage.viewRange.start * 1.2, k: 4 });
      await tell(
        `🪨 <b>ふしぎな 石</b>を <b>${townName(t)}</b>へ はこぼう！ さいころは 1 {減|へ}るけど、{宝物|たからもの}かも（あと ${game.dist(t.node, P(e.p).at)}マス）`,
        { emoji: '🔬' },
        3000,
      );
      focus(e.p);
    },
    async treasure(e) {
      SE.special();
      hud.players();
      stage.spray(stage.tokenFrame(e.p), 50, { colors: ['#ffd23f', '#fff6c2', '#6ff7ff'], speed: 14, life: 1.9 });
      await shout(
        '{宝物|たからもの}だった！',
        1700,
        `💎 ${P(e.p).name}が ふしぎな 石を ${townName(board.towns[e.town])}へ とどけた`,
      );
      emo.cpu(0, e.p);
    },
    async bag(e) {
      SE.build();
      hud.players();
      toast(`🎒 カプセルを <b>${e.size}こ</b>まで {持|も}てるように なった！`, 1600);
    },
    async soldshop(e) {
      const b = board.shops[e.shop];
      SE.sold();
      stage.setShop(e.shop);
      stage.syncStars();
      stage.repaint(board.towns[b.town].area);
      hud.players();
      toast(`${b.icon} ${ruby(b.name)}を ${money(e.price)}で 売った`, 1500);
    },
    async duel(e) {
      SE.news();
      for (const r of e.rows) {
        for (const i of r.shops) {
          stage.setShop(i);
          stage.repaint(board.towns[board.shops[i].town].area);
        }
      }
      const s = duelPanel(panel, game, e);
      await pause(5200);
      s.close();
      hud.players();
    },
    async land(e) {
      if (P(e.p).human && !store.get('seen', {})[e.kind]) {
        store.set('seen', { ...store.get('seen', {}), [e.kind]: 1 });
        await tell(
          {
            onsen: '<b>{温泉|おんせん}の マス</b>：つかれが とれて、つぎの さいころが 1こ ふえるよ',
            airport:
              '<b>{空港|くうこう}の マス</b>：お金を はらうと、ほかの {空港|くうこう}の まちへ とべるよ。とばなくても いい',
            plus: '<b>青の マス</b>：お金が もらえる！ 夏は とくに たくさん もらえるよ',
            minus: '<b>赤の マス</b>：お金が 出ていく…。冬は とくに 大きいよ',
            capsule: '<b>カプセルの マス</b>：べんりな カプセルが もらえる',
            quiz: '<b>クイズの マス</b>：せいかいすると お金が もらえる',
            happen: '<b>ハプニングの マス</b>：何が {起|お}きるかな？',
          }[e.kind],
          { emoji: KIND[e.kind][0] },
          2600,
        );
      }
    },
    async town(e) {
      // 専用の 3D があるまちにはじめて来たら、カメラがよって記念写真
      if (!P(e.p).human || board.towns[e.town].mine) return;
      e.isNew = addTown(mapData.id, e.town);
      const m = stage.markOf(e.town);
      if (!m) return;
      const first = addLandmark(mapData.id, e.town);
      if (!first && !e.first) return;
      closeMap();
      stage.look(m.frame.p, { dist: stage.viewRange.start * 0.5, pitch: stage.viewRange.pitch - 12, k: 3 });
      SE.star();
      stage.bounce(m);
      await pause(first ? 800 : 300);
      if (!first) {
        floatText({ p: m.frame.p, up: m.frame.up }, `📸 ${ruby(m.name)}`);
        await pause(600);
        return;
      }
      SE.special();
      stage.spray(m.frame, 34, { colors: stage.confettiColors, speed: 12, life: 1.6 });
      const c = landmarkPanel(panel, game, mapData, m, { auto: true, first });
      await pause(3000);
      c.close();
    },
    async arrive(e) {
      const t = board.towns[board.nodes[e.node].town];
      const ar = board.areas[t.area];
      focus(e.p, { dist: stage.viewRange.start * 0.72 });
      SE.arrive();
      setTimeout(() => {
        if (!dead) {
          pop(
            e.node,
            [
              ...new Set([
                ...(ar.famous || []).map((f) => f.icon),
                ...board.nodes[e.node].shops.map((i) => board.shops[i].icon),
              ]),
            ].slice(0, 7),
          );
        }
      }, 350 / stage.speed);
      stage.hop(e.p, 3);
      for (let i = 0; i < 4; i++) {
        stage
          .wait(i * 260)
          .then(() => stage.spray(stage.tokenFrame(e.p), 36, { colors: stage.confettiColors, speed: 14, life: 1.8 }));
      }
      emo.cpu(P(e.p).human ? 0 : 1, P(e.p).human ? e.p : -1, P(e.p).human ? null : e.p);
      await shout('とうちゃく！', 1500, `${P(e.p).name}が ${withKana(t.name, t.kana)}に 一番のり`);
      if (e.bonus.includes('exact')) {
        SE.star();
        await shout('ぴったり！', 800, 'ごほうびが ＋30％');
      }
      if (e.bonus.includes('riddle')) {
        SE.star();
        await shout('めいたんてい！', 1200, 'ヒントが 少ない うちに {着|つ}いた ごほうび');
      }
      if (e.bonus.includes('friend')) toast('🐾 なかまの おかげで ごほうび アップ！', 1500);
    },
    async close(e) {
      SE.coin(3);
      note(
        `👏 <b>おしい！{賞|しょう}</b>：近くまで 来て いたので もらえるよ<br>${e.rows.map((r) => `${name(r.p)} あと ${r.left}マス`).join('・')}`,
        4200,
      );
      await pause(500);
    },
    async fest(e) {
      const t = board.towns[e.town];
      if (P(e.p).human) addToZukan('fests', `${mapData.id}:${e.town}`);
      SE.fest();
      stage.spray(stage.tokenFrame(e.p), 40, { colors: stage.confettiColors, speed: 12, life: 1.6 });
      await shout(t.fest.name, 1300, `🏮 ${t.fest.m}月の おまつりに 来た！`);
    },
    async capsule(e) {
      if (P(e.p).human) addToZukan('items', e.item.replace(/^tic\d/, 'tic3'));
      if (['cheer', 'omikuji', 'friend'].includes(e.why)) {
        SE.open();
        floatText(over(e.p), `💊 ${ruby(ITEMS[e.item].name)}`);
        return;
      }
      SE.capsule();
      await pause(360);
      SE.open();
      const s = capsulePanel(panel, e.item, name(e.p));
      await pause(P(e.p).human ? 1150 : 700);
      s.close();
    },
    async quiz(e) {
      if (!P(e.p).human && stage.speed < 6) {
        say.show(`${name(e.p)}が クイズに ちょうせん中…`, { char: P(e.p).char, color: C(e.p) });
        await pause(700);
        say.hide();
      }
    },
    async answer(e) {
      const pl = P(e.p);
      if (pl.human) {
        addQuiz(mapData.id, pl.quizLv, e.q, e.ok);
        if (quizOpen.q) {
          const m =
            e.why === 'pest' ? (e.ok ? '' : `<span class="ngT">${PEST_INFO.name}の いたずらが くるぞ…</span>`) : '';
          {
            talk(`${e.ok ? 'せいかい！' : 'おしい！'}${e.q.why}`, true);
            await quizOpen.q.reveal(e.choice, e.ok, m);
          }
          quizOpen.q.close();
          quizOpen.q = null;
        }
        return;
      }
      e.ok ? SE.right() : SE.wrong();
      if (stage.speed < 6) {
        await tell(
          `${e.q.text}<br>${name(e.p)}：${e.q.choices[e.choice]} → <b>${e.ok ? 'せいかい！' : `ざんねん（${e.q.choices[e.q.answer]}）`}</b>`,
          { char: pl.char, color: C(e.p) },
          2100,
        );
      }
    },
    async happen(e) {
      const p = name(e.p);
      const b = e.shop != null ? board.shops[e.shop] : null;
      const happenings = {
        wind: ['💨', 'おいかぜ！', '{次|つぎ}の さいころが 1こ ふえる'],
        find: ['💰', 'お金を ひろった！', 'こうばんに とどけたら お{礼|れい}を もらった'],
        gift: ['🎁', 'プレゼント！', 'カプセルを もらった'],
        sale: ['🏷️', '大バーゲン！', '{次|つぎ}に 買う お店が はんがく'],
        lost: ['👛', 'さいふを {落|お}とした！', '近くの マスに ちらばった。ひろった 人の ものに なるよ'],
        fog: ['🌫️', 'こい きり！', '{次|つぎ}の さいころは はんぶん'],
        balloon: ['🎈', 'ききゅうが 来た！', 'どこかの まちへ つれて いって もらおう'],
        party: ['🎉', 'みんなで パーティー！', 'ぜんいんが お金を もらった'],
        tv: ['📺', 'テレビに 出た！', b ? `「${b.name}」が 大人気` : ''],
        snow: ['⛄', '雪まつり！', '雪だるま コンテストで しょう金'],
        beach: ['🏖️', '海びらき！', 'すいかわり 大会で しょう金'],
      }[e.id];
      SE.special();
      const s = sheet(
        panel,
        `<div class="hapP"><span class="e">${happenings[0]}</span><h2>${ruby(happenings[1])}</h2><p>${ruby(happenings[2])}</p><small>${p}</small></div>`,
        { veil: false, cls: 'cp' },
      );
      await pause(P(e.p).human ? 1700 : 900);
      s.close();
      if (e.spots) stage.syncBags();
    },
    async fly(e) {
      SE.fly();
      closeMap();
      await stage.fly(e.p, e.from, e.to);
      await stage.rest(e.p);
      hud.goalBar(e.p);
    },
    async burst(e) {
      SE.coin(8);
      stage.syncBags();
      for (const n of e.spots) stage.spray(stage.map.nodeFrame[n], 10);
      note(
        `💰 ${PEST_INFO.name}の おなかから <b>${money(e.total)}</b>！ ちらばった ふくろは、だれでも ひろえるよ`,
        3800,
      );
      await pause(700);
    },
    async pest(e) {
      emo.cpu(2, -1, e.p);
      SE.pest();
      focus(e.p);
      hud.players();
      note(`👛 もくてきちから いちばん 遠い ${name(e.p)}に、<b>${PEST_INFO.name}</b>が くっついた！`, 3000);
      await stage.pestTo(e.p);
      await pause(350);
    },
    async touch(e) {
      if (e.done) return;
      SE.touch();
      await stage.pestTo(e.to);
      hud.players();
      await tell(`${PEST_INFO.name}を ${name(e.to)}に うつした！`, { emoji: '🧹' }, 1300);
    },
    async mischief(e) {
      const f = PEST_INFO.form[e.form];
      const T = {
        eat: `${f}が お金を ぱくっ！ <b>${money(e.d || 0)}</b> 食べられた`,
        gobble: `${f}が 大あばれ！ <b>${money(e.d || 0)}</b>と「${e.item ? ITEMS[e.item].name : ''}」を 食べられた`,
        item: `${f}が カプセル「${e.item ? ITEMS[e.item].name : ''}」を 食べちゃった`,
        slow: `${f}が 足に からまる… {次|つぎ}の さいころが はんぶん`,
        empty: `${f}は お金を さがしたけど、おさいふは 空っぽ！ {助|たす}かった`,
        nap: `${f}は おひるね中。今月は 何も しなかった`,
        gift: `${f}が おなかの お金を 少し くれた！`,
        sleep: `${f}は ぐっすり ねている`,
      }[e.act];
      focus(e.p, { dist: stage.viewRange.start * 0.8 });
      if (['eat', 'gobble', 'item'].includes(e.act)) {
        e.form === 'giga' ? SE.giga() : SE.bite();
        stage.pest.bite();
      } else SE.pest();
      await tell(T, { emoji: { sleep: '😴', nap: '😴', gift: '🎁' }[e.act] || '👛' }, 1800);
    },
    async shield(e) {
      SE.shield();
      stage.spray(stage.tokenFrame(e.p), 20, { colors: ['#6ff7ff', '#ffffff'], speed: 10 });
      await tell(
        e.by === 'friend'
          ? `${game.happenings.friendOf(e.town).icon} なかまの「${game.happenings.friendOf(e.town).name}」が ${name(e.p)}を {守|まも}った！`
          : e.by === 'charm'
            ? `🧿 おまもりが ${name(e.p)}を {守|まも}った！`
            : `${name(e.p)}は いたずらを ふせいだ！`,
        { emoji: '🛡️' },
        1200,
      );
    },
    async evolve(e) {
      e.form === 'giga' ? SE.giga() : SE.pest();
      stage.setPest(e.p);
      if (e.form === 'giga') playBgm('giga');
      else if (e.tired) bgm();
      await shout(
        PEST_INFO.form[e.form],
        1500,
        e.soap
          ? '🧼 きれいに なって、チビに もどった！'
          : e.tired
            ? 'つかれて 小さく なった'
            : e.form === 'giga'
              ? 'お金を たくさん 食べるぞ！ だれかに うつそう'
              : 'ひとまわり 大きく なった',
      );
    },
    async buy(e) {
      const b = board.shops[e.shop];
      if (b.cat === 'dream') return;
      SE.build();
      if (P(e.p).human && !board.towns[b.town].mine) {
        addShop(mapData.id, `${b.town}:${board.nodes[b.node].shops.indexOf(e.shop)}`);
      }
      if (board.nodes[b.node].i !== P(e.p).at) {
        stage.look({ lon: board.nodes[b.node].lon, lat: board.nodes[b.node].lat });
        await pause(600);
      }
      stage.repaint(board.towns[b.town].area);
      hud.players();
      await stage.popShop(e.shop);
      floatText(stageSlot(e.shop), `${b.icon} ${ruby(b.name)}`);
      if (!P(e.p).human) {
        await tell(
          `${name(e.p)}が ${withKana(board.towns[b.town].name, board.towns[b.town].kana)}の「${b.name}」を 買った`,
          { char: P(e.p).char, color: C(e.p) },
          1000,
        );
      }
    },
    async grow(e) {
      const b = board.shops[e.shop];
      SE.build();
      if (e.price === 0) {
        const s = board.nodes[b.node];
        stage.look({ lon: s.lon, lat: s.lat });
        await pause(500);
      }
      await stage.popShop(e.shop, 0.7);
      floatText(stageSlot(e.shop), `${'⭐'.repeat(e.level)} もうけ ＋`);
      if (!P(e.p).human || e.price === 0) {
        await tell(
          `${name(e.p)}の「${b.name}」が ⭐${e.level}に {育|そだ}った！`,
          { char: P(e.p).char, color: C(e.p) },
          1000,
        );
      }
      if (e.price === 0) focus(e.p);
    },
    async star(e) {
      const t = board.towns[e.town];
      if (P(e.p).human) countUp('star');
      stage.syncStars();
      SE.star();
      stage.spray(stage.tokenFrame(e.p), 40, { colors: stage.confettiColors, speed: 12, life: 1.5 });
      await shout('まちの スター！', 1200, `${withKana(t.name, t.kana)}の お店が ぜんぶ そろった。もうけ 2{倍|ばい}`);
    },
    async discard(e) {
      if (e.auto && !P(e.p).human) return;
      toast(
        e.auto
          ? `カプセルが いっぱいで ${ITEMS[e.item].icon}を 手ばなした`
          : `${ITEMS[e.item].icon} ${ITEMS[e.item].name}を すてた`,
        900,
      );
    },
    async item(e) {
      const I = ITEMS[e.item];
      SE.special();
      hud.players();
      await tell(
        `${name(e.p)}は ${I.icon} <b>${I.name}</b>を {使|つか}った！`,
        { char: P(e.p).char, color: C(e.p) },
        750,
      );
      hud.players();
    },
    async swap(e) {
      SE.fly();
      await Promise.all([stage.rest(e.p), stage.rest(e.target)]);
      focus(e.p);
      hud.goalBar(e.p);
      await tell(`${name(e.p)}と ${name(e.target)}の {場所|ばしょ}が いれかわった！`, { emoji: '🔄' }, 1200);
    },
    async sleep() {
      stage.setPest();
      hud.players();
      await tell(`${PEST_INFO.name}は おなかいっぱい。3か月 ねむるよ`, { emoji: '🍩' }, 1300);
    },
    async snail(e) {
      hud.players();
      await tell(`${name(e.target)}の さいころが 2か月 はんぶん…`, { emoji: '🐌' }, 1300);
    },
    async trade(e) {
      await tell(
        `「${ITEMS[e.got].name}」を もらって、${e.give ? `「${ITEMS[e.give].name}」を わたした` : 'お{礼|れい}を 言った'}`,
        { emoji: '🎁' },
        1500,
      );
    },
    async cheer(e) {
      SE.star();
      note(`📣 <b>おうえん！</b> ${e.rows.map((r) => `${name(r.p)} ＋${money(r.d)}`).join('　')}`, 3200);
      await pause(250);
    },
    async harvest(e) {
      SE.coin(5);
      note(
        `🌾 <b>${e.month}月の しゅうかく！</b><br>${e.rows
          .map(
            (r) =>
              `${name(r.p)} ${r.shops
                .slice(0, 5)
                .map((i) => board.shops[i].icon)
                .join('')} ＋${money(r.total)}`,
          )
          .join('<br>')}`,
        3400,
      );
      await pause(250);
    },
    async settle(e) {
      playBgm('win');
      SE.star();
      if (state.players.some((p) => p.human)) await settlePanel(panel, game, mapData, e);
    },
    async rank(e) {
      if (state.players.some((p) => p.human)) await rankPanel(panel, game, e);
      state.players.forEach((p) => hud.count(p.i, p.money));
      if (!e.last) bgm();
    },
    async over() {},
    // ---- 土地の出来事・なかま・年ごとの出来事 ----
    async friend(e) {
      const f = game.happenings.friendOf(e.town);
      const h = P(e.p).human;
      const isFirst = h && addToZukan('friends', `${mapData.id}:${e.town}`);
      SE.friend();
      stage.spray(stage.tokenFrame(e.p), 30, { colors: stage.confettiColors, speed: 11, life: 1.5 });
      hud.players();
      await show(friendBody(f, board.towns[e.town], { stamp: '<span class="stamp">なかまに<br>なった！</span>' }), {
        human: h,
        long: 4600,
        isFirst,
      });
    },
    async help(e) {
      const f = game.happenings.friendOf(e.town);
      SE.friend();
      floatText(over(e.p), f.icon);
      toast(
        `${f.icon} ${f.name}：${{ dice: 'さいころを 1こ ふやして くれた！', gift: 'カプセルを くれた！' }[e.pw] || friendPowerText(e.pw)}`,
        1500,
      );
      await pause(500);
    },
    async local(e) {
      const v = mapData.events.find((x) => x.area === e.area);
      const h = P(e.p).human;
      const isFirst = h && addToZukan('locals', `${mapData.id}:${e.area}`);
      SE.special();
      if (h && !isFirst) {
        note(`${v.icon} <b>${v.name}</b>（${areaName(board.areas[e.area])}）<br>${LOCAL_EFFECT_TEXT[v.do]}`, 3600);
        await pause(300);
      } else {
        await show(
          `${localBody(v, board.areas[e.area], {
            hot: e.hot,
            stamp: isFirst ? '<span class="stamp">はじめて！</span>' : '',
          })}<p class="evD">${LOCAL_EFFECT_TEXT[v.do]}</p>`,
          { human: h, long: 4000 },
        );
      }
      if (v.do === 'dice' || v.do === 'sale') hud.players();
    },
    async trio(e) {
      const t = mapData.trios.find((x) => x.id === e.id);
      const h = P(e.p).human;
      const isFirst = h && addToZukan('trios', `${mapData.id}:${e.id}:${e.town}`);
      SE.star();
      await show(
        trioBody(
          t,
          board.towns,
          t.towns.filter((q) => P(e.p).visited[q]),
        ),
        { human: h, long: 3600, short: 1800, isFirst },
      );
      if (e.n === 3) {
        SE.arrive();
        stage.spray(stage.tokenFrame(e.p), 50, { colors: stage.confettiColors, speed: 13, life: 1.8 });
        await shout('ぜんぶ めぐった！', 1500, `${t.icon} ${t.name}`);
      }
    },
    async expo(e) {
      SE.fest();
      await shout('はくらん会！', 1400, `🎪 ${townName(board.towns[e.town])}の 会場に {着|つ}いた`);
    },
    async rainbow(e) {
      if (e.act === 'come') {
        const n = board.nodes[e.at];
        SE.rainbow();
        stage.look({ lon: n.lon, lat: n.lat }, { dist: stage.viewRange.start * 1.1, k: 5 });
        await pause(500);
        await stage.rainbow('come', e);
        await shout('にじいろ{列車|れっしゃ}！', 1500, '🌈 {追|お}いついたら いい ことが あるよ');
        await first(
          'rainbow',
          '<b>にじいろ{列車|れっしゃ}</b>と 同じ マスを 通ると、お金と カプセルが もらえる。3か月で いなく なるよ',
          '🌈',
        );
        focus(state.turn);
      } else if (e.act === 'catch') {
        if (P(e.p).human) countUp('rainbow');
        SE.rainbow();
        stage.rainbow('catch', e);
        await shout(
          'つかまえた！',
          1500,
          `🌈 ${P(e.p).name}が にじいろ{列車|れっしゃ}に {追|お}いついた${e.last ? '（びりの 人は 1.5{倍|ばい}）' : ''}`,
        );
      } else if (e.act === 'bye') {
        stage.rainbow('bye', e);
        await pause(200);
        toast('🌈 にじいろ{列車|れっしゃ}は 空へ 帰って いった', 1400);
      } else stage.rainbow('move', e); // 待たない（番のじゃまをしない）
    },
    async news(e) {
      SE.news();
      hud.calendar();
      hud.players();
      await first(
        'news',
        '年の はじめに、1年 つづく <b>ニュース</b>が 出る。日づけの ところを タップすると、いつでも 見られるよ',
        '📰',
      );
      await show(newsBody(e, board), { human: state.players.some((p) => p.human), long: 4600, cls: 'nw' });
      if (e.town) {
        const n = board.nodes[board.towns[e.town].node];
        stage.look({ lon: n.lon, lat: n.lat }, { dist: stage.viewRange.start });
        await pause(1000);
        focus(state.turn);
      }
    },
    async stars(e) {
      stage.syncBags();
      SE.star();
      for (const n of e.spots) stage.spray(stage.map.nodeFrame[n], 10);
      toast('🌠 ながれ星が 5つの マスに おちた！', 1500);
      await pause(400);
    },
    async catday(e) {
      SE.coin(5);
      await first(
        'cat',
        'もって いる お店の <b>しゅるい</b>で、お金が 入る ことが ある。どの しゅるいを あつめる？',
        CATEGORY_ICON[e.cat],
      );
      const W = {
        farm: '大{豊作|ほうさく}！',
        fish: '大りょう！',
        food: '行れつが できた！',
        make: 'ちゅうもんが いっぱい！',
        sight: 'おきゃくさんが いっぱい！',
        tech: '大はつめい！',
      };
      note(
        `${CATEGORY_ICON[e.cat]} <b>${CATEGORY_NAME[e.cat]} ${W[e.cat]}</b><br>${e.rows.map((r) => `${name(r.p)} お店${r.shops.length} ＋${money(r.d)}`).join('<br>')}`,
        3400,
      );
      await pause(250);
    },
    async warn(e) {
      SE.month();
      hud.calendar();
      stage.fit(regionTowns(e.region), { k: 5 });
      const h = state.players.some(
        (p) => p.human && game.shopsOf(p.i).some((i) => board.towns[board.shops[i].town].region === e.region),
      );
      await show(warnBody(e, mapData), {
        human: state.players.some((p) => p.human),
        long: h ? 5200 : 2600,
        short: 2600,
        isFirst: learnFeature('weather') || h,
      });
      focus(state.turn);
    },
    async storm(e) {
      hud.calendar();
      stage.fit(regionTowns(e.region), { k: 5 });
      await pause(400);
      if (!e.hit) {
        SE.star();
        await tell(
          `${regionName(mapData, e.region)}の ${WEATHER[e.kind][1]}は <b>それた！</b> よかったね（10回に ${e.odds}回の よほうだった）`,
          { emoji: '☀️' },
          2300,
        );
        focus(state.turn);
        return;
      }
      SE.wind();
      fx(e.kind, 2600 / Math.min(3, stage.speed));
      await shout(`${WEATHER[e.kind][1]}が 来た！`, 1300, `${WEATHER[e.kind][0]} ${regionName(mapData, e.region)}`);
      for (const r of e.rows) if (r.by && P(r.p).human) countUp('safe');
      if (e.rows.length) {
        await tell(
          e.rows
            .map((r) =>
              r.by
                ? `${name(r.p)}：🛡️ ${{ prep: 'そなえて いたので', friend: 'なかまの おかげで', roof: '☂️ かさの おかげで' }[r.by]} ぶじ！ お{礼|れい} ＋${money(r.d)}`
                : `${name(r.p)}：お店 ${r.n}つを なおす お金 ${money(r.d)}`,
            )
            .join('<br>'),
          { emoji: WEATHER[e.kind][0] },
          3000,
        );
      }
      focus(state.turn);
    },
    async prep(e) {
      SE.shield();
      hud.players();
      await tell(
        `${name(e.p)}は ${regionName(mapData, e.region)}の お店を そなえた！${e.price ? `（${money(e.price)}）` : ' なかまが 手つだって くれて、ただ！'}`,
        { emoji: '☂️' },
        1500,
      );
    },
    async line(e) {
      const [a, b] = [board.towns[e.a], board.towns[e.b]];
      SE.whistle();
      stage.fit([a.node, b.node], { k: 5, min: stage.viewRange.start });
      await pause(500);
      await stage.openLine(e.k);
      SE.build();
      await shout(
        e.kind === 'air' ? '新しい 空の 道！' : '新しい {線路|せんろ}！',
        1100,
        `${townName(a)} 〜 ${townName(b)}`,
      );
      await first('line', '10月に 新しい 道が できる。近道に なるかも！（この {遊|あそ}びの 中だけの 道だよ）', '🛤️');
      hud.goalBar();
      focus(state.turn);
    },
    async omikuji(e) {
      SE.fest();
      await show(omikujiBody(state, e.rows), { human: state.players.some((p) => p.human), long: 3600, cls: 'om' });
    },
    async bloom(e) {
      SE.star();
      stage.spray(stage.tokenFrame(e.p), 30, { colors: ['#ff8fb8', '#ffd23f', '#8fe04a'], speed: 11, life: 1.6 });
      await tell(`${name(e.p)}の まほうの たねから、お金の 花が さいた！`, { emoji: '🌻' }, 1600);
    },
    async bought(e) {
      SE.coin(3);
      if (P(e.p).human) addToZukan('items', e.item.replace(/^tic\d/, 'tic3'));
      hud.count(e.p, e.left);
      if (!P(e.p).human) {
        await tell(
          `${name(e.p)}は カプセル{屋|や}で ${ITEMS[e.item].icon} ${ITEMS[e.item].name}を 買った`,
          { char: P(e.p).char, color: C(e.p) },
          900,
        );
      }
    },
    async sold(e) {
      SE.sold();
      toast(`${ITEMS[e.item].icon} ${money(e.price)}で 売れた`, 1000);
    },
    async give(e) {
      SE.friend();
      await tell(
        `${name(e.p)}が ${name(e.target)}に <b>${money(e.v)}</b>を わけた。ありがとう！`,
        { emoji: '🤝' },
        1600,
      );
    },
    async bank(e) {
      SE.coin(4);
      await tell(
        `<b>${money(e.v)}</b>を ちょきんばこへ。けっさんで 2わり ふえて もどって くるよ`,
        { emoji: '🐷' },
        1800,
      );
    },
    async flag(e) {
      const b = board.shops[e.shop];
      const n = board.nodes[b.node];
      stage.look({ lon: n.lon, lat: n.lat });
      await pause(450);
      SE.fest();
      floatText(stageSlot(e.shop), '🎏 大売り出し！');
      stage.spray({ ...stage.tokenFrame(e.p), ...stageSlot(e.shop) }, 24, { colors: stage.confettiColors });
      await pause(900);
      focus(e.p);
    },
    async bell(e) {
      SE.month();
      await tell(`${name(e.target)}を ここへ よんだ！`, { emoji: '🔔' }, 900);
      SE.fly();
      await stage.fly(e.target, e.from, e.to);
      await stage.rest(e.target);
      stage.settleAll();
      hud.goalBar();
    },
    async again(e) {
      SE.whistle();
      await shout('もう一回！', 1000, `${P(e.p).name}の 番が つづく`);
    },
    async chase(e) {
      SE.shield();
      await tell(
        `${name(e.p)}と ${name(e.with)}が 力を 合わせて、${PEST_INFO.name}を ねむらせた！`,
        { emoji: '😴' },
        1700,
      );
    },
    async dream(e) {
      if (P(e.p).human) countUp('dream');
      const b = board.shops[e.shop];
      stage.look(stage.shopFrame(e.shop).p, { dist: stage.viewRange.start * 0.6, k: 3 });
      await pause(700);
      SE.special();
      await stage.popShop(e.shop);
      SE.arrive();
      for (let i = 0; i < 4; i++) {
        stage
          .wait(i * 240)
          .then(() =>
            stage.spray({ ...stage.tokenFrame(e.p), ...stageSlot(e.shop) }, 44, {
              colors: stage.confettiColors,
              speed: 15,
              life: 2,
            }),
          );
      }
      hud.players();
      await shout(
        `${b.name}！`,
        2300,
        `🗼 ${P(e.p).name}が たてた！ みんなの 青の マスが ${CONFIG.dream.plus}{倍|ばい}`,
      );
    },
  };
  function newArea(x) {
    const a = board.areas[x.area];
    const f = (a.famous || [])[0];
    addToZukan('areas', `${mapData.id}:${x.area}`);
    SE.pop();
    floatText(x.node, `${f ? f.icon : '📍'} ${ruby(areaName(a))}`);
  }
  const stageSlot = (i) => ({ p: stage.shopFrame(i).p, up: stage.shopFrame(i).up });
  let area = null;
  const far = (a, b) => {
    const A = stage.map.nodeFrame[a].p;
    const Z = stage.map.nodeFrame[b].p;
    return A.distanceTo(Z);
  };
  function bgm() {
    const left = (state.opts.years - state.year) * 12 + ((3 - state.month + 12) % 12) + 1;
    playBgm(
      state.pest.on >= 0 && game.pestForm() === 'giga'
        ? 'giga'
        : left <= 6
          ? 'last'
          : settings().tune === 'area'
            ? `area:${(area = P(state.turn).human || !area ? game.regionOf(P(state.turn).at) : area)}:${seasonOf(state.month)}`
            : 'play',
    );
  }
  async function present(ev) {
    for (let i = 0; i < ev.length; i++) {
      if (dead) return;
      const e = ev[i];
      const h = P(state.turn).human;
      const t = stage.stats.t;
      if (e.type === 'money' && e.why === 'goal') eye.goal();
      if (e.done) continue;
      await E[e.type]?.(e, { rest: ev.slice(i + 1), human: h });
      trace?.push([e.type === 'money' ? `money:${e.why}` : e.type, e.p ?? -1, stage.stats.t - t]);
    }
  } // trace：道具（tools/machitore/pace.mjs）が、何に何秒かかったか見る

  // ---------- 地図のまち・ランドマークをタップ ----------
  function tapMap(x, y) {
    if ($('.sheet', panel)) return;
    const m = stage.markAt(x, y);
    const t = stage.nearest(
      x,
      y,
      board.townIds.map((q) => board.towns[q].node),
      40,
    );
    const q = t != null && stage.project(t);
    const d = m && stage.project(m.frame, 1);
    if (m && (t == null || Math.hypot(d.x - x, d.y - y) < Math.hypot(q.x - x, q.y - y))) {
      SE.toggle();
      stage.bounce(m);
      landmarkPanel(panel, game, mapData, m);
    } else if (t != null) townPanel(panel, game, mapData, board.nodes[t].town, { onWhy: (w) => talk(w.text, true) });
  }

  // ---------- 人の手 ----------
  const lv = (p) => P(p).quizLv;
  const guide = (p) => {
    const g = settings().guide;
    return g === 'on' || g === true || (g !== 'off' && lv(p) === 1);
  };
  function humanRoll(p) {
    return new Promise((ok) => {
      const pl = P(p);
      const n = pl.items.length;
      const inc = game.shopsOf(p).reduce((s, i) => s + game.income(i), 0);
      const on = state.pest.on === p;
      const d = 1 + (pl.fx.pass ? 1 : 0) + (pl.fx.dice || 0);
      const o = game.options();
      const more = [
        o.prep &&
          `<button data-a="prep" ${o.prep.can ? '' : 'disabled'}>☂️ そなえる<small>${WEATHER[o.prep.kind][0]} ${regionName(mapData, o.prep.region)}・${o.prep.cost ? money(o.prep.cost) : 'ただ'}</small></button>`,
        o.give && '<button data-a="give">🤝 お金を わける</button>',
      ]
        .filter(Boolean)
        .join('');
      const A = hud.setAct(
        `${more ? `<div class="chips">${more}</div>` : ''}<button class="btn sun" data-a="bag">🎒<span>カプセル<small>${n}こ</small></span></button><button class="btn red big pulse" data-a="roll">🎲 さいころ${d > 1 ? ` ×${d}` : ''}</button><div class="info slim"><b>${on ? `👛 ${PEST_INFO.name}つき！` : `1年の もうけ ${money(inc)}`}</b><span>${on ? (state.pest.sleep ? 'いまは ねむって いる' : 'すれちがうと うつせるよ') : pl.fx.slow ? '🐌 さいころ はんぶん' : `${state.month}月・${pl.name}の ばん`}</span></div>`,
      );
      const md = game.party.mod(p);
      const dr = game.goalKnown() ? game.dist(state.goal, pl.at) : 99;
      const dg = dr - md;
      const mt = md ? `（${md > 0 ? `🎵 ＋${md}` : `🪨 −${-md}`}）` : '';
      if (!on && !pl.fx.slow) {
        const i = $('.info', A);
        if (dg <= 6 * d) {
          i.innerHTML = ruby(
            `<b>🚩 あと ${dr}マス！</b><span>${dg <= 1 ? 'どの 目でも {着|つ}く' : dg <= 6 && d === 1 ? `<b class="in">${dg}</b>${dg < 6 ? ' いじょうの 目' : 'の 目'}で {着|つ}く` : `ごうけい <b class="in">${dg}</b> いじょうで {着|つ}く`}${mt}</span>`,
          );
        } else if (md) {
          i.lastElementChild.innerHTML = ruby(
            md > 0
              ? `🎵 ノリノリ！ さいころ ＋${md}（あと ${pl.fx.nori}か月）`
              : `🪨 石が {重|おも}くて さいころ −${-md}`,
          );
        } else if (pl.ms) i.lastElementChild.innerHTML = ruby(`📌 ${missionLine(pl.ms, board)}`);
      }
      const done = (a) => {
        document.removeEventListener('keydown', key);
        hud.setAct('');
        ok(a);
      };
      const key = (e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !busyPanel()) {
          e.preventDefault();
          done({ type: 'roll' });
        }
      };
      document.addEventListener('keydown', key);
      A.onclick = async (e) => {
        const a = e.target.closest('[data-a]')?.dataset.a;
        if (a === 'roll') done({ type: 'roll' });
        else if (a === 'bag' && !busyPanel()) {
          const r = await itemsPanel(panel, game);
          if (r) done({ type: 'item', ...r });
        } else if (a === 'prep') done({ type: 'prep' });
        else if (a === 'give' && !busyPanel()) {
          const r = await givePanel(panel, game);
          if (r) done(r);
        }
      };
      abort = () => {
        abort = null;
        done(null);
      };
      if (!coach && !store.get('seen', {}).roll) {
        store.set('seen', { ...store.get('seen', {}), roll: 1 });
        toast(`🎲 さいころを ふって、🚩もくてきちを めざそう！`, 3600);
      }
    });
  }
  function humanMove(p) {
    return new Promise((ok) => {
      const { n, to } = game.options();
      const list = [...to.keys()].map((k) => ({ n: k, town: board.nodes[k].kind === 'town' }));
      const dg = game.goalKnown() ? stage.distFrom(state.goal) : null;
      let sel = null;
      const best =
        dg && guide(p) ? list.reduce((a, b) => (dg[b.n] < dg[a.n] || (dg[b.n] === dg[a.n] && b.town) ? b : a)).n : null;
      const here = P(p).at;
      stage.setMarks(list, best);
      closeMap();
      stage.map.focusLabels([here, state.goal, ...list.map((m) => m.n)]);
      stage.shift(0, 0.05);
      stage.fit([here, ...list.map((m) => m.n)], {
        min: stage.viewRange.start * 0.85,
        max: stage.viewRange.start * 2.6,
      });
      const info = (k) => {
        const N = board.nodes[k];
        const len = to.get(k).length;
        const gd = dg
          ? `もくてきちまで あと <b class="in">${dg[k]}</b>マス${len < n && k !== state.goal ? '' : ''}`
          : '';
        if (N.kind !== 'town') return `<b>${KIND[N.kind][0]} ${KIND[N.kind][1]}</b><span>${gd}</span>`;
        const t = board.towns[N.town];
        const sh = N.shops;
        const free = sh.filter((i) => state.shops[i].o < 0);
        return `<b>${k === state.goal && dg ? '🚩 ' : '🚉 '}${nameWithKana(t)}${k === state.goal && dg && len === n ? ' <span class="badge">ぴったり！</span>' : ''}</b><span>${sh.map((i) => board.shops[i].icon).join('')} ${free.length ? `買える お店 ${free.length}つ` : 'お店は ぜんぶ 売れた'}　${gd}</span>`;
      };
      // おりられるまちのボタン（目的地に近いじゅん。地図がこみあっていても選べる）
      const chips = list
        .filter((m) => m.town)
        .sort((a, b) => (dg ? dg[a.n] - dg[b.n] : to.get(b.n).length - to.get(a.n).length))
        .slice(0, 14)
        .map((m) => m.n);
      let scroll = 0;
      const chipH = () =>
        chips.length > 1
          ? `<div class="chips">${chips
              .map((k) => {
                const N = board.nodes[k];
                const mineN = N.shops.filter((i) => state.shops[i].o === p).length;
                const free = N.shops.filter((i) => state.shops[i].o < 0).length;
                return `<button data-chip="${k}" data-snd="none" class="${k === sel ? 'on' : ''}">${k === state.goal && dg ? '🚩' : mineN && free ? '🌟' : free ? '🏪' : '🚉'} ${nameWithKana(board.towns[N.town])}${dg ? `<small>あと${dg[k]}</small>` : ''}</button>`;
              })
              .join('')}</div>`
          : '';
      const draw = () => {
        scroll = $('.chips', hud.act)?.scrollLeft ?? scroll;
        hud.setAct(
          `${chipH()}<div class="num"><span>${n}</span></div><div class="info">${sel == null ? `<b>行き先を タップ</b><span>${list.some((m) => m.town) ? '🚉 まちには、とちゅうでも おりられるよ' : `ちょうど ${n}マス {進|すす}めるよ`}${best != null ? '。⭐は 近道' : ''}</span>` : info(sel)}</div><button class="btn red big ${sel == null ? '' : 'pulse'}" data-a="go" ${sel == null ? 'disabled' : ''}>行く</button>`,
          'mv',
        ).onclick = (e) => {
          const c = e.target.closest('[data-chip]');
          if (c) {
            pick(+c.dataset.chip);
            return;
          }
          if (e.target.closest('[data-a="go"]') && sel != null) done({ type: 'move', node: sel });
        };
        const c = $('.chips', hud.act);
        if (c) c.scrollLeft = scroll;
      };
      const pick = (k) => {
        if (k === sel) {
          done({ type: 'move', node: k });
          return;
        }
        sel = k;
        SE.toggle();
        stage.setPath(here, to.get(k));
        draw();
      };
      const done = (a) => {
        stage.handlers.onTap = null;
        document.removeEventListener('keydown', key);
        stage.setMarks([]);
        stage.setPath(0, null);
        stage.map.focusLabels(null);
        stage.shift();
        hud.setAct('');
        SE.ok();
        ok(a);
      };
      const key = (e) => {
        if (busyPanel()) return;
        const i = list.findIndex((m) => m.n === sel);
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Tab') {
          e.preventDefault();
          sel = null;
          pick(list[(i + (e.key === 'ArrowLeft' ? -1 : 1) + list.length) % list.length].n);
        } else if ((e.key === 'Enter' || e.key === ' ') && sel != null) {
          e.preventDefault();
          done({ type: 'move', node: sel });
        }
      };
      document.addEventListener('keydown', key);
      stage.handlers.onTap = (x, y) => {
        const k = stage.nearest(
          x,
          y,
          list.map((m) => m.n),
          Math.max(44, canvas.clientWidth * 0.045),
        );
        if (k != null) pick(k);
        else tapMap(x, y);
      };
      if (list.length === 1) {
        sel = list[0].n;
        stage.setPath(here, to.get(sel));
      }
      draw();
      abort = () => {
        abort = null;
        done(null);
      };
    });
  }
  let shop = null;
  let abort = null;
  let stop = null;
  async function humanAct() {
    const p = state.turn;
    const o = game.options();
    if (state.phase !== 'shop' || !shop) teach(state.phase);
    if (state.phase === 'roll') {
      stage.handlers.onTap = tapMap;
      const a = await humanRoll(p);
      stage.handlers.onTap = null;
      $('.sheet.town .row [data-a="close"], .sheet.lm [data-x]', panel)?.click();
      return a;
    }
    if (state.phase === 'move') return humanMove(p);
    if (state.phase === 'quiz') {
      if (o.why === 'pest') SE.pest();
      const qv = `${o.q.text}。${o.q.choices.join('。')}`;
      talk(qv, true);
      quizOpen.q = quizPanel(panel, game, mapData, o.q, {
        why: o.why,
        geo: await geo,
        char: P(p).char,
        name: P(p).name,
      });
      return { type: 'answer', choice: await quizOpen.q.ask() };
    }
    if (state.phase === 'shop') {
      if (!shop) {
        const t = board.nodes[P(p).at].town;
        stage.look(stage.tokenFrame(p).p, { dist: stage.viewRange.start * 0.62, pitch: stage.viewRange.pitch - 6 });
        stage.shift(...(innerWidth < innerHeight * 0.8 ? [0, 0.22] : [0.2, 0]));
        if (board.stores.has(P(p).at) && game.options().store) {
          await first(
            'store',
            '<b>カプセル{屋|や}さん</b>：{線路|せんろ}が {集|あつ}まる まちで、すきな カプセルを 買えるよ',
            '💊',
          );
        }
        if (P(p).visited[t] === 1) talk(board.towns[t].fact, true);
        shop = townPanel(panel, game, mapData, t, {
          play: true,
          first: P(p).visited[t] === 1,
          quizLv: lv(p),
          onWhy: (w) => {
            eye.hear(p, performance.now());
            talk(w.text, true);
          },
          onShut: () => eye.shut(performance.now()),
        });
      }
      const a = await shop.next();
      if (a.type !== 'buy') eye.shut(performance.now());
      if (a.type === 'leave') {
        shop.close();
        shop = null;
        stage.shift();
        medal();
      }
      return a;
    }
    if (state.phase === 'airport') return { type: 'flyto', node: await airportPanel(panel, game, o) };
    if (state.phase === 'janken') return { type: 'janken', ...(await jankenPanel(panel, game, p, o.q, o.n)) };
    if (state.phase === 'cup') {
      const w = P(o.who);
      setSpeed(true);
      talk(`${o.q.text}。${o.q.choices.join('。')}`, true);
      quizOpen.q = quizPanel(panel, game, mapData, o.q, {
        why: 'cup',
        geo: await geo,
        char: w.char,
        name: `${w.name}の ばん`,
      });
      return { type: 'answer', choice: await quizOpen.q.ask() };
    }
    if (state.phase === 'discard') return { type: 'discard', index: await discardPanel(panel, game) };
    return null;
  }
  async function cpuAct() {
    if (state.phase === 'roll') await pause(260);
    if (state.phase === 'janken' && P(state.pend.q).human) {
      return { ...chooseAction(game), ...(await jankenPanel(panel, game, state.turn, state.pend.q, state.pend.n)) };
    }
    const a = chooseAction(game);
    if (state.phase === 'move') {
      const { to } = game.options();
      stage.setMarks([...to.keys()].map((k) => ({ n: k, town: board.nodes[k].kind === 'town' })));
      stage.setPath(P(state.turn).at, to.get(a.node));
      await pause(560);
    }
    return a;
  }
  // ---------- 進行 ----------
  async function run() {
    bgm();
    if (state.phase === 'start') await present(game.apply({ type: 'start' }));
    else {
      hud.all();
      const p = P(state.turn);
      watching = !p.human;
      setSpeed(p.human);
      skipBar(watching);
      focus(state.turn, { now: true });
      await tell('つづきから {始|はじ}めるよ！', { emoji: '📖' }, 1200);
    }
    save();
    const all = [];
    let lap = performance.now();
    while (!dead && state.phase !== 'over') {
      const who = game.actor();
      const t0 = performance.now();
      const mine = state.turn;
      const first3 = P(who).human && ['roll', 'move'].includes(state.phase);
      const a = await Promise.race([
        P(game.actor()).human ? humanAct() : cpuAct(),
        new Promise((ok) => {
          stop = () => {
            abort?.();
            ok(null);
          };
        }),
      ]);
      stop = null;
      if (dead) return;
      if (first3 && who === mine) eye.act(who, performance.now() - t0);
      eye.time(performance.now() - lap);
      lap = performance.now();
      if (!a) continue;
      if (a.type === 'move' && first3) eye.end();
      const ev = game.apply(a);
      save();
      eye.put();
      coachE?.remove();
      await present(ev);
      if (shop) shop.render();
      if (lesson) all.push(...ev);
      if (lesson && coach.watch(all) && !shop && !dead) {
        playBgm('win');
        const to = await lessonEndPanel(panel, coach.watch(all));
        if (!dead) onQuit(to);
        return;
      }
    }
    if (dead) return;
    eye.over();
    deleteSave(slot);
    onOver(game, stage);
  }
  function dispose() {
    dead = true;
    hush();
    emo.close();
    skip();
    document.removeEventListener('pointerdown', ptr);
    shop?.close();
    abort?.();
    float.innerHTML = '';
    panel.innerHTML = '';
    $('#hud').hidden = true;
    $('#hud').innerHTML = '';
    stage.dispose();
  }
  return {
    game,
    stage,
    hud,
    run,
    dispose,
    mapData,
    present,
    set trace(l) {
      trace = l;
    },
  }; // present：道具（画面の巡回）が出来事を 1つずつ出して見るため
}
export { CHARACTERS, $$ };
