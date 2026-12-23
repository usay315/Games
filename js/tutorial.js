// はじめての れんしゅう（チュートリアル。docs/tutorial.md）：ロボマルが 1つずつ 教える 7だんかい
//   1 はしる → 2 うつ → 3 ジャスト → 4 ねらう → 5 ★と ひっさつ →（つづける？／しあいへ）→ 6 サーブ → 7 ミラクル
// ・試合の 作り（球出し・サーブ・はねた所・ひっさつ）は js/main.js。ここは だんかいの 表・「できた」の 数え方・光る まる・ロボマルの ことば
// ・main.js が よぶもの
//   start(i)：はじめる（i だんかい目から）・begin()：つぎの だんかいを はじめる・feed()：ロボマルの 球出しの 球
//   ball(res)：1きゅう おわった（はいったか・はねた所）→ つぎに すること { next, t }・update(dt)・skip()・stop()
//   allow('charge' | 'special' | 'miracle')：れんしゅうでも ★を ためる・ひっさつ・ミラクルを ゆるすか
// ・できごと係（js/events.js）の struck・shot・miracle・reset を 聞いて 数える
// ・とまらない：できたら すぐ つぎへ。できなくても tries 回・give 秒で「だいじょうぶ、つぎ いくロボ！」
// ・数字は CONFIG.tutorial。ことばは 1行（小2が 読める ひらがな）。{ロボ}・{ロボね} は 話す人の 語尾（js/navi.js）
// ・「ポン」とは 言わない。見える物で 言う（わが かさなったら・トスの いちばん 上で・ジャスト）
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { clamp, rand, cssColor } from './util.js';

const TUT_STEPS = [
  { id: 'run', name: '走る', icon: 'shoe' },
  { id: 'hit', name: '打つ', icon: 'ball' },
  { id: 'just', name: 'ジャスト', icon: 'ring' },
  { id: 'aim', name: 'ねらう', icon: 'target' },
  { id: 'special', name: 'ひっさつ', icon: 'star' },
  { id: 'serve', name: 'サーブ', icon: 'racket' },
  { id: 'miracle', name: 'ミラクル', icon: 'shoot' },
];

// やることの ことば：[タッチ, キーボード]（1つなら どちらも）
const SAY = {
  run: ['左の 指で 走る{ロボ}。光る 丸へ 行こう{ロボね}！', 'W・A・S・D で 走る{ロボ}。光る 丸へ 行こう{ロボね}！'],
  hit: ['ボールの 横に 立って、右を スワイプで 打つ{ロボ}！', 'ボールの 横に 立って、K で 打つ{ロボ}！'],
  just: ['白い わに 黄色い わが 重なったら 打つ{ロボ}！'],
  aim: [
    'ななめに スワイプすると そっちへ とぶ{ロボ}。マトを ねらおう{ロボね}！',
    'J で 左、L で 右へ とぶ{ロボ}。マトを ねらおう{ロボね}！',
  ],
  special: ['ジャストで 打つと ★が たまる{ロボ}！'],
  special2: [
    '★が いっぱい！ 金色の 方へ ジャストで 打つ{ロボ}！',
    '★が いっぱい！ 金色の 方へ ジャスト{ロボ}！（J・L）',
  ],
  serve: ['右を タップで トス。一番 上で スワイプ{ロボね}！', 'スペースで トス。一番 上で K を おす{ロボ}！'],
  miracle: ['ぼくの ひっさつも、ジャストで 返せる{ロボ}！'],
};
// うまく いかなかった ときの ヒント（ジャストの ずれ：js/main.js の judge）
const MISS = {
  early: 'もう少し 待って 打つ{ロボ}！',
  late: '少し 早めに 打つ{ロボ}！',
  near: 'ボールの 横に 立つ{ロボ}！',
  far: 'もっと ボールに 近づく{ロボ}！',
};

// 光る まる の 絵：外から 色・白・色・白（まん中）。ふちに うすい かげ（どのコートの 色でも 見えるように）
function ringTex(color) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d');
  const c = cssColor(color);
  const disc = (r, fill) => {
    g.beginPath();
    g.arc(128, 128, r * 126, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
  };
  for (const [r, f] of [
    [1, 'rgba(20,24,40,.45)'],
    [0.95, c],
    [0.76, 'rgba(255,255,255,.92)'],
    [0.58, c],
    [0.3, '#ffffff'],
  ]) {
    disc(r, f);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
// まわりの 光の かべ（下が こく、上へ すける。js/practice.js の マトと 同じ）
let fade = null;
function fadeTex() {
  if (fade) return fade;
  const cv = document.createElement('canvas');
  cv.width = 4;
  cv.height = 64;
  const g = cv.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 64);
  gr.addColorStop(0, '#000000');
  gr.addColorStop(1, '#ffffff');
  g.fillStyle = gr;
  g.fillRect(0, 0, 4, 64);
  fade = new THREE.CanvasTexture(cv);
  return fade;
}
// コートの 上の 光る まる 1つ：show（ぽんと 出る）・hit（はじけて きえる）・update
function makeSpot(scene, x, z, r, color, wallH) {
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(r, 48),
    new THREE.MeshBasicMaterial({
      map: ringTex(color),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.set(x, 0.025, z);
  disc.renderOrder = 1;
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(r, r, wallH, 48, 1, true),
    new THREE.MeshBasicMaterial({
      color,
      alphaMap: fadeTex(),
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  wall.position.set(x, wallH / 2, z);
  wall.renderOrder = 1;
  const root = new THREE.Group();
  root.add(disc, wall);
  root.visible = false;
  scene.add(root);
  const sp = { x, z, r, on: false, done: false, pop: -1, grow: 1 };
  sp.show = (v) => {
    sp.on = v;
    sp.done = false;
    sp.pop = -1;
    sp.grow = v ? 0 : 1;
    root.visible = v;
  };
  sp.hit = () => {
    sp.done = true;
    sp.pop = 0;
  };
  sp.update = (dt, t) => {
    if (!root.visible) return;
    let s;
    let a = 1;
    if (sp.pop >= 0) {
      sp.pop += dt / 0.4;
      s = 1 + 0.7 * sp.pop;
      a = Math.max(0, 1 - sp.pop);
      if (sp.pop >= 1) {
        sp.pop = -1;
        sp.on = false;
        root.visible = false;
      }
    } else if (sp.grow < 1) {
      sp.grow = Math.min(1, sp.grow + dt / 0.3);
      s = THREE.MathUtils.smoothstep(sp.grow, 0, 1) * (1 + 0.15 * Math.sin(sp.grow * Math.PI));
    } else s = 1 + 0.05 * Math.sin(t * 5);
    s = Math.max(0.001, s);
    disc.scale.setScalar(s);
    wall.scale.set(s, 1, s);
    disc.material.opacity = a;
    wall.material.opacity = a * (0.5 + 0.25 * Math.sin(t * 4));
  };
  return sp;
}

// api（js/main.js）：G・me・cpu・scene・bus・navi・sfx・fx・stadium・touch と、
//   hold()：ロボマルが ボールを もって まつ・feedNow(delay)：球出しの じゅんび・serve()：じぶんの サーブ
//   cut(t)：とんでいる ボールを とめて t 秒あと つぎの だんかい・over()：おわりの 画面・ask()：5 の あとの「つづける？」
//   setJust(k)：ジャストの はばを k 倍・setCharge(n)：★の かず・msg・hud()・save(i)：つづきの だんかいを 覚える
export function createTutorial(api) {
  const { scene, bus, navi, sfx, fx, stadium, G, me } = api;
  const C = CONFIG.tutorial;
  const S = {
    on: false,
    live: false,
    i: 0,
    from: 0,
    n: 0,
    tries: 0,
    t: 0,
    wait: 0,
    adv: false,
    asked: false,
    ok: false,
    why: null,
    struck: false,
    spot: 0,
    said: '',
    res: [],
    jw0: null,
  };
  const cur = () => TUT_STEPS[Math.min(S.i, TUT_STEPS.length - 1)];
  const conf = () => C[cur().id];
  const text = (k) => {
    const a = SAY[k];
    return a[api.touch || a.length < 2 ? 0 : 1];
  };
  const say = (t, mood = 'happy', voice = null, hold = 2) => navi.say(t, { mood, voice, hold });

  const runSpots = C.run.spots.map(([x, z]) => makeSpot(scene, x, z, C.run.r, 0xffd23f, 0.9));
  const aimSpots = C.aim.spots.map(([x, z]) => makeSpot(scene, x, z, C.aim.r, 0x3da0ff, 0.45));
  const spots = [...runSpots, ...aimSpots];
  const hideSpots = () => {
    for (const sp of spots) sp.show(false);
  };

  // やることの ふきだし（つぎの ひとことまで ずっと 出す）。★が いっぱいに なったら ことばを かえる
  const instrText = () => (cur().id === 'special' && G.charge >= me.mod.charge ? text('special2') : text(cur().id));
  function instr(loud) {
    S.said = instrText();
    const id = cur().id;
    const voice = !loud
      ? null
      : id === 'miracle'
        ? 'just'
        : id === 'special' && G.charge >= me.mod.charge
          ? 'chance'
          : null;
    navi.say(S.said, { mood: loud ? 'happy' : 'normal', hold: Infinity, quiet: !loud, voice });
  }

  // できごと：うった（この 1きゅうで うったか）・うった けっか（ジャスト・ひっさつ）・ミラクル
  bus.on('reset', () => {
    S.struck = false;
  });
  bus.on('struck', (e) => {
    if (S.on && e.by === 'me') S.struck = true;
  });
  bus.on('shot', (e) => {
    if (!S.live) return;
    const id = cur().id;
    if (id === 'hit') {
      S.n++;
      S.ok = true;
    } else if (id === 'just' || id === 'special') {
      const yes = id === 'just' ? e.res === 'just' : e.special;
      if (yes) {
        S.n++;
        S.ok = true;
      } else S.why = id === 'special' && e.res === 'just' && S.said !== instrText() ? 'charged' : e.res; // charged：この ジャストで ★が いっぱいに なった
    } else if (id === 'miracle') S.why = e.res;
    api.hud();
  });
  bus.on('miracle', () => {
    if (S.live && cur().id === 'miracle') {
      S.n++;
      S.ok = true;
      api.hud();
    }
  });

  // だんかいが おわった（how：ok できた・give あきらめた・skip とばした）→ t 秒あと つぎ
  function finish(how = 'ok') {
    const st = cur();
    const big = st.id === 'special' || st.id === 'miracle';
    S.res[S.i] = how;
    S.live = false;
    S.adv = true;
    hideSpots();
    if (how === 'ok') {
      say(big ? 'すごい{ロボ}！ できた{ロボ}！' : 'できた{ロボ}！', 'happy', big ? 'great' : 'done', C.between + 0.4);
      api.msg('できた！', 'good', { ic: st.icon, text: st.name });
      sfx.win();
      stadium.cheer(big ? 1.2 : 0.8);
      fx.burst(new THREE.Vector3(me.pos.x, 2.6, me.pos.z), big ? 70 : 40, big ? 1.1 : 0.8);
    } else if (how === 'give') say('だいじょうぶ、次 行く{ロボ}！', 'happy', 'next', C.between + 0.4);
    else say('次へ 行く{ロボ}！', 'normal', null, 1.4);
    api.hud();
    return { next: 'tut', t: how === 'skip' ? 0.6 : C.between };
  }
  // ボールが とんでいない ときの「つぎへ」：ロボマルが ボールを もって まち、t 秒あと つぎの だんかい
  function finishIdle(how) {
    const nx = finish(how);
    api.hold();
    S.wait = nx.t;
  }

  function begin() {
    if (!S.on) return;
    S.wait = 0;
    if (S.adv) {
      S.adv = false;
      S.i++;
      S.n = 0;
    }
    hideSpots();
    if (S.i >= TUT_STEPS.length) {
      S.live = false;
      api.over();
      return;
    }
    // 5 の あと：「つづける？／しあいへ」（6・7 は むずかしい 子は しなくて よい）
    if (S.i === C.checkpoint && !S.asked && S.from < C.checkpoint) {
      S.asked = true;
      api.save(S.i);
      api.hold();
      api.ask();
      return;
    }
    const id = cur().id;
    S.n = 0;
    S.tries = 0;
    S.t = 0;
    S.ok = false;
    S.why = null;
    S.live = true;
    api.setJust(S.i >= 2 ? C.justWin : 1); // 3 から：ジャストの はばを ひろく
    api.setCharge(id === 'special' ? Math.max(0, me.mod.charge - 1) : 0); // 5：★を 1つ たりない ところから
    instr(true);
    if (id === 'run') {
      api.hold();
      S.spot = 0;
      runSpots[0].show(true);
    } else if (id === 'serve') api.serve();
    else {
      if (id === 'aim') for (const sp of aimSpots) sp.show(true);
      api.feedNow(C.feed.delay + 0.6);
    }
    api.hud();
  }

  return {
    get on() {
      return S.on;
    },
    get step() {
      return S.on ? cur() : null;
    },
    get index() {
      return S.i;
    },
    // i だんかい目から はじめる（つづきから：5 の あとで「しあいへ」を えらんだ 人は 6 から）
    start(i = 0) {
      S.on = true;
      S.live = false;
      S.i = clamp(i, 0, TUT_STEPS.length - 1);
      S.from = S.i;
      S.adv = false;
      S.asked = false;
      S.res = [];
      S.jw0 = me.mod.justWin;
      hideSpots();
      navi.setCast([me.key]); // ロボマルが 教える（じぶんが ロボマルなら ハル）
      say(S.i ? 'つづきから やる{ロボ}！' : 'ピピッ！ いっしょに 練習する{ロボ}！', 'happy', 'hello', C.hello + 0.4);
      api.hold();
      S.wait = C.hello;
    },
    begin,
    allow(what) {
      if (!S.live) return false;
      const id = cur().id;
      return what === 'miracle' ? id === 'miracle' : id === 'special' && (what === 'charge' || what === 'special');
    },
    // ロボマルの 球出し：ゆっくり・あなたの よこへ（3 ジャストは もっと ゆっくり・7 ミラクルは ゆっくりの ひっさつ）
    feed() {
      const F = C.feed;
      const id = cur().id;
      const x = (w) => clamp(me.pos.x * F.follow + rand(-w, w), -3.4, 3.4);
      if (id === 'miracle') {
        const M = C.miracle;
        return { special: true, kind: M.kind, slow: M.slow, x: x(M.x), z: rand(...CONFIG.cpuSpecial.depth) };
      }
      return { x: x(F.x), z: rand(...F.z), time: id === 'just' ? rand(...C.slow) : rand(...F.time) };
    },
    // 1きゅう おわった：r = { ok（あいての コート・サービスボックスに はいった）, x, z（はねた所）, why（ネット・アウト） }
    ball(r) {
      if (!S.live) return { next: 'tut', t: 0.6 };
      const id = cur().id;
      const c = conf();
      S.tries++;
      let good = S.ok;
      S.ok = false;
      if (id === 'aim' && r.ok && r.x !== undefined) {
        const sp = aimSpots.find((s) => s.on && !s.done && Math.hypot(r.x - s.x, r.z - s.z) <= s.r + 0.15);
        if (sp) {
          sp.hit();
          S.n++;
          good = true;
          fx.burst(new THREE.Vector3(sp.x, 0.4, sp.z), 50, 1);
          sfx.perfect();
          stadium.cheer(0.8);
        }
      }
      if (id === 'serve' && r.ok) {
        S.n++;
        good = true;
      }
      api.hud();
      if (S.n >= c.need) return finish('ok');
      if (S.tries >= c.tries) return finish('give');
      const left = c.need - S.n;
      if (good) {
        const rest = id === 'aim' && aimSpots.find((s) => s.on && !s.done);
        say(
          rest ? `ナイス！ 今度は ${rest.x < 0 ? '左' : '右'}の マト{ロボ}！` : `ナイス！ あと ${left}回{ロボ}`,
          'happy',
          'nice',
          1.8,
        );
      } else {
        // ヒント：うたなかった → はしる。ジャストの ずれ → その なおし方
        const why = S.why;
        S.why = null;
        if (why === 'charged') return { next: 'feed', t: CONFIG.practice.next }; // ★が いっぱい：やることの ふきだしが もう かわっている
        const t =
          !S.struck && id !== 'serve'
            ? 'ボールの 方へ 走って 打つ{ロボ}！'
            : id === 'serve'
              ? r.why === 'ネット！'
                ? 'ネット！ 一番 上で 打つ{ロボ}！'
                : 'おしい！ もう一度{ロボ}！'
              : (id === 'just' || id === 'miracle' || (id === 'special' && G.charge < me.mod.charge)) && MISS[why]
                ? MISS[why]
                : id === 'special'
                  ? '金色の 方へ ジャスト{ロボ}！'
                  : id === 'aim'
                    ? 'おしい！ マトを ねらおう{ロボね}！'
                    : 'おしい！ もう一度{ロボ}！';
        say(t, 'normal', null, 2.2);
      }
      return { next: id === 'serve' ? 'serve' : 'feed', t: CONFIG.practice.next };
    },
    update(dt) {
      if (!S.on) return;
      const t = performance.now() / 1000;
      for (const sp of spots) sp.update(dt, t);
      if (S.wait > 0) {
        if ((S.wait -= dt) <= 0) begin();
        return;
      }
      if (!S.live) return;
      S.t += dt;
      const id = cur().id;
      if (id === 'special' && S.said !== instrText()) {
        instr(true);
      } // ★が いっぱいに なった：「きんいろの ほうへ」
      else if (!navi.showing) instr(false); // ほめた・ヒントの あと：やることを 出しなおす
      // 1 はしる：光る まるに 入ったら はじけて、つぎの まる
      if (id === 'run' && G.phase === 'feed') {
        const sp = runSpots[S.spot];
        if (sp?.on && !sp.done && Math.hypot(me.pos.x - sp.x, me.pos.z - sp.z) < sp.r + 0.2) {
          sp.hit();
          S.n++;
          sfx.perfect();
          fx.burst(new THREE.Vector3(sp.x, 0.4, sp.z), 36, 0.8);
          if (S.n >= C.run.need) {
            finishIdle('ok');
            return;
          }
          S.spot++;
          runSpots[S.spot].show(true);
          say(`ナイス！ 次の 丸へ{ロボ}！`, 'happy', 'nice', 1.6);
          api.hud();
        }
      }
      // 時間で つぎへ（ボールが とんでいない ときだけ）
      if (conf().give && S.t > conf().give && (G.phase === 'feed' || G.phase === 'serve')) finishIdle('give');
    },
    // 「つぎへ ▶」：いまの だんかいを とばす
    skip() {
      if (!S.live) return false;
      if (G.live) {
        const nx = finish('skip');
        api.cut(nx.t);
      } else finishIdle('skip');
      return true;
    },
    stop() {
      S.on = false;
      S.live = false;
      S.wait = 0;
      S.adv = false;
      hideSpots();
      if (S.jw0 !== null) {
        me.mod.justWin = S.jw0;
        S.jw0 = null;
      }
    },
    // ジャストの はばの もと（main.js の setJust）
    get justWin0() {
      return S.jw0;
    },
    // てんの 板：「はじめての れんしゅう 3/7」と、できた かず（●○）・★
    hud() {
      const st = cur();
      const c = C[st.id];
      const n = Math.min(S.n, c.need);
      const stars = '★'.repeat(Math.min(G.charge, me.mod.charge)) + '☆'.repeat(Math.max(0, me.mod.charge - G.charge));
      const sub =
        st.id === 'special'
          ? `${st.name}　${stars}`
          : `${st.name}　${'●'.repeat(n)}${'○'.repeat(Math.max(0, c.need - n))}`;
      return {
        big: `はじめての 練習 ${Math.min(S.i + 1, TUT_STEPS.length)}/${TUT_STEPS.length}`,
        ic: st.icon,
        sub,
        n: `${Math.min(S.i + 1, TUT_STEPS.length)}/${TUT_STEPS.length}`,
      };
    },
    // けっか：できた だんかいの かず（とばした・あきらめた ものは 入れない）
    result() {
      const ok = S.res.filter((h) => h === 'ok').length;
      return { ok, done: S.res.filter(Boolean).length, total: TUT_STEPS.length, from: S.from };
    },
  };
}
