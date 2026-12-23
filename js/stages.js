// コート4つ × てんき6つ（docs/modes-screens.md の「中身の表」。ハプニング天気 3つは docs/next-ideas.md）
// ・コート：面の色・つや（js/scene.js の setCourt）と、球の手ざわり（CONFIG.physics の まさつ・はね返り にかける数字）
//   ビーチは まわりの 景色も かわる（砂はま・海・ヤシの木・小物：js/beach.js）
//   ボールの計算（js/ball.js）・CPU の読み・軌道の線は、どれも CONFIG.physics を見るので、ずれない
// ・てんき：光（js/light.js の値。はれ＝assets/lookdev/default.json）・背景の空の絵・照明塔のランプ
//   ゆうがた・よるの素材は、えらんだときに読む（マニフェストの "load": "select"）。試合の前の「コート＆てんき」の画面で読み終える
// ・チャンピオン・タワー：10階の表（TOWER）。階ごとに あいて・コート・てんき・CPU のつよさ・しあいの長さ（docs/modes-screens.md）
// ・トーナメント：カップ3つの表（CUPS）と、しあいの回（ROUNDS）。組み合わせ・ほかの しあいは js/tournament.js
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { setLookWeather } from './look.js';
import { assetInfo, loadSky } from './assets.js';

// コート：surface・apron（外まわり）の色、rough（つや）、wear（すり減りの色）、mow（しばふの刈りあと：帯1組の長さ m・暗い帯の明るさ）
//   bounce・friction：はね返り・まさつに かける数字。dust：バウンドの砂ぼこりの色（null は いつもの色）
//   ハードを 1 として、クレーは「遅く・高く」、しばふは「速く・低く」（はねたあとの速さ・高さが およそ1〜2割かわる）
export const COURTS = {
  hard: { name: 'ハード', sub: 'ふつうに はずむ', swatch: 0x2f74c9, bounce: 1.0, friction: 1.0, dust: null },
  clay: {
    name: 'クレー',
    sub: 'ゆっくり・高く はずむ',
    swatch: 0xc4673f,
    surface: 0xc4673f,
    apron: 0xb65e3a,
    rough: 0.95,
    apronRough: 0.95,
    wear: 0xffd8c0,
    bounce: 1.06,
    friction: 1.25,
    dust: 0xc8643c,
  },
  grass: {
    name: 'しばふ',
    sub: '速く・ひくく すべる',
    swatch: 0x4f9c45,
    surface: 0x5fae4a,
    apron: 0x56a242,
    rough: 0.92,
    apronRough: 0.92,
    wear: 0xc9a46e,
    mow: { period: CONFIG.court.length / 8, dark: 214 },
    bounce: 0.9,
    friction: 0.8,
    dust: 0x9fc47a,
  },
  // ビーチ（12/6）：砂の絵（sand：js/beach.js が はじめて えらんだときに 読む）・まわりは 砂はまと 海。ふかふかで「ゆっくり・ひくく」
  beach: {
    name: 'ビーチ',
    sub: 'ふかふか・ゆっくり ひくく',
    swatch: 0xe6c189,
    surface: 0xeac88c,
    apron: 0xcb9a5c,
    rough: 0.97,
    apronRough: 0.97,
    wear: 0xfff3dc,
    sand: true,
    ground: 'sand',
    bounce: 0.9,
    friction: 1.2,
    dust: 0xe9d3a2,
  },
  // うちゅう（12/9。docs/space-court.md）：月の 上の スタジアム。重力が ひくく、ボールが ふわ〜っと ゆっくり（CONFIG.space）
  //   space：景色（星空・地球・月の 地面。js/space.js）・weather：天気は えらべず、いつも これ（WEATHERS.space）・glow：ラインの 光
  space: {
    name: 'うちゅう',
    sub: 'ふわふわ・ゆっくり 高く',
    swatch: 0x5a3aa0,
    surface: 0x5a3aa0,
    apron: 0x2f2a4a,
    rough: 0.86,
    apronRough: 0.9,
    wear: 0xd7c8ff,
    space: true,
    ground: 'space',
    weather: 'space',
    glow: CONFIG.space.lineGlow,
    bounce: 1.06,
    friction: 0.9,
    dust: CONFIG.space.dust,
  },
};
// えらべる 天気（うちゅうの 天気は うちゅうコートの ときだけ）・コートに あわせた 天気
export const pickWeathers = () => Object.keys(WEATHERS).filter((k) => !WEATHERS[k].only);
export const weatherFor = (court, weather) =>
  COURTS[court]?.weather || (WEATHERS[weather] && !WEATHERS[weather].only ? weather : 'sunny');

// てんき：look は光の値（default.json に重ねる。書いていない所は「はれ」のまま）
//   hdri：空の光（マニフェストの id。ないときは昼の空の光を、look.env.intensity で弱めて使う）
//   sky：背景の空の絵 { id, u（絵の中の太陽・月の横の位置 0〜1）, az（それを置く方角。0＝手前、90＝右、180＝奥） }
//   lights：照明塔のランプを光らせる
//   太陽の方角：ゆうがたは左の奥（試合のカメラから、夕やけの空が左上に見える）。よるの「太陽」は照明（手前の上から白い光）
export const WEATHERS = {
  sunny: { name: '晴れ', icon: 'sun' },
  sunset: {
    name: '夕方',
    icon: 'sunset',
    hdri: 'env.sunset',
    sky: { id: 'sky.sunset', u: 0.643, az: 250 },
    look: {
      env: { intensity: 0.55 },
      hemi: { intensity: 0.55, sky: '#f0a890', ground: '#5d4a3a' },
      sun: { azimuth: 250, elevation: 14, intensity: 2.4, color: '#ff9e58' },
      fog: { color: '#cf9a90', near: 50, far: 160 },
    },
  },
  night: {
    name: '夜',
    icon: 'moon',
    sky: { id: 'sky.night', u: 0.598, az: 200 },
    lights: true,
    look: {
      env: { intensity: 0.2 },
      hemi: { intensity: 0.35, sky: '#53639a', ground: '#1c232e' },
      sun: { azimuth: 330, elevation: 62, intensity: 2.1, color: '#eef2ff' },
      fog: { color: '#0e1424', near: 26, far: 82 },
    },
  },
  // ハプニング天気（12/9。じゆうに しあいの「コート＆てんき」だけ。タワー・カップは つかわない）
  //   happen：js/weather.js の 動き（wind：風と 木の葉・矢印、rain：雨つぶと 水の輪、storm：rain ＋ ピカッ・ゴロゴロ）。sub：カードの ひとこと
  //   phys：はね返り・まさつに かける数字（コートの 数字に さらに かける）。grip：キャラの 走りだし・止まりの 速さ（CONFIG.physics.grip）
  //   wet：コートの ぬれ（0〜1。js/scene.js：ざらざらを へらして つや・色を 少し こく。うつりこみは 使わない）。dust：バウンドの しぶきの 色
  //   くもり空の 光は、昼の 空の 光（HDRI）を 弱めて 使う
  wind: { name: '風', icon: 'wind', sub: 'ボールが 流される', happen: 'wind' },
  rain: {
    name: '雨',
    icon: 'rain',
    sub: 'すべる・ひくく はねる',
    happen: 'rain',
    sky: { id: 'sky.rain', u: 0.6, az: 160 },
    phys: { bounce: 0.88, friction: 0.8 },
    grip: 0.85,
    wet: 1,
    dust: 0xdcecff,
    look: {
      env: { intensity: 0.42 },
      hemi: { intensity: 0.8, sky: '#b4bfcc', ground: '#454a52' },
      sun: { azimuth: 160, elevation: 58, intensity: 0.95, color: '#e2e8f0' },
      fog: { color: '#7f8996', near: 34, far: 120 },
    },
  },
  storm: {
    name: 'かみなり',
    icon: 'storm',
    sub: '雨＋ピカッ！',
    happen: 'storm',
    sky: { id: 'sky.rain', u: 0.6, az: 160 },
    phys: { bounce: 0.88, friction: 0.8 },
    grip: 0.85,
    wet: 1,
    dust: 0xdcecff,
    look: {
      env: { intensity: 0.34 },
      hemi: { intensity: 0.68, sky: '#9aa5b6', ground: '#383d46' },
      sun: { azimuth: 160, elevation: 58, intensity: 0.75, color: '#d4dbe8' },
      fog: { color: '#5f6876', near: 28, far: 100 },
    },
  },
  // うちゅう（うちゅうコートの ときだけ。only）：空は 星空の 絵（js/space.js が 描く：sky.make）。太陽は 白く 強く・空の 光は 青く 弱く・照明塔は 点く
  space: {
    name: 'うちゅう',
    icon: 'planet',
    only: 'space',
    sky: { make: 'space', u: 0.5, az: 180 },
    lights: true,
    look: {
      env: { intensity: 0.22 },
      hemi: { intensity: 0.55, sky: '#6f80c8', ground: '#3a3a48' },
      sun: { azimuth: 300, elevation: 38, intensity: 2.5, color: '#f4f6ff' },
      fog: { color: '#080b1a', near: 80, far: 240 },
    },
  },
};

// チャンピオン・タワー（下から1かい → 10かい）
//   cpu：あいて（自分と同じキャラのときは alt）、variant：ダーク・ゴールド・きょだい・ぼうそう（CONFIG.variants）、boss：ボスの階（らんにゅう・ボスの曲）
//   mid：ちゅうボス（12/6。3かい きょだいロボマル・8かい ぼうそうレックス。1ゲーム。大ボス（5・10かい）と こうたいに 来る）
//   hp：ボス HP バトル（12/9 ⑤。点の かわりに ボスの HP と じぶんの ハート。CONFIG.bossHp）。ボスの HP の 大きさ
//   level：CPU のつよさ（0＝よわい、1＝ふつう、2＝つよい、2 より上＝もっと。CONFIG.cpuLevels のあいだ・その先を計算する：towerLevel）
//   format：しあいの長さ（js/match.js。ふつうの階は1ゲーム、ボスは3ゲーム先取）
//   ボスのあとの階（6かい）は、ひとやすみで少しだけ よわい
//   12/13：4かい 0.9→0.7・8かい 1.6→1.1・9かい 2.0→1.9・10かい 2.4→1.55（まけても やさしく ならなく なった かわり。docs/plan.md の バランス調整）
//   12/15（G-2b）：CPU の ギアで 強く なった ぶん 4かい 0.7→0.65・6かい 1.4→1.3・7かい 1.6→1.45・10かい 1.55→1.35（監査で ギア なしの ときと 同じ 勝率に）
//   gear：CPU の ギア { racket, shoes }（G-2b・CONFIG.gear）。書いて いない 階・枠は ふつう。じぶんと 同じ 強さの 効き目（地図と VS に 出る）
export const TOWER = [
  { floor: 1, cpu: 'haru', alt: 'rin', court: 'hard', weather: 'sunny', level: 0, format: 'game1' },
  { floor: 2, cpu: 'rin', alt: 'haru', court: 'hard', weather: 'sunny', level: 0.3, format: 'game1' },
  {
    floor: 3,
    cpu: 'robo',
    variant: 'giant',
    court: 'grass',
    weather: 'sunny',
    level: 0.5,
    format: 'game1',
    boss: true,
    mid: true,
    hp: 100,
    gear: { racket: 'big' },
  },
  {
    floor: 4,
    cpu: 'mio',
    alt: 'rin',
    court: 'clay',
    weather: 'sunny',
    level: 0.65,
    format: 'game1',
    gear: { shoes: 'spike' },
  },
  {
    floor: 5,
    cpu: 'gaku',
    variant: 'gold',
    court: 'clay',
    weather: 'sunset',
    level: 1.5,
    format: 'game3',
    boss: true,
    gear: { racket: 'magma', shoes: 'spike' },
  },
  {
    floor: 6,
    cpu: 'kage',
    alt: 'haru',
    court: 'grass',
    weather: 'sunset',
    level: 1.3,
    format: 'game1',
    gear: { shoes: 'thunder' },
  },
  {
    floor: 7,
    cpu: 'rui',
    alt: 'mio',
    court: 'clay',
    weather: 'sunset',
    level: 1.45,
    format: 'game1',
    gear: { racket: 'banana', shoes: 'pegasus' },
  },
  {
    floor: 8,
    cpu: 'rex',
    variant: 'rampage',
    court: 'hard',
    weather: 'night',
    level: 1.1,
    format: 'game1',
    boss: true,
    mid: true,
    hp: 125,
    gear: { racket: 'magma', shoes: 'spring' },
  },
  {
    floor: 9,
    cpu: 'king',
    alt: 'rex',
    court: 'clay',
    weather: 'night',
    level: 1.9,
    format: 'game1',
    gear: { racket: 'gold', shoes: 'spike' },
  },
  {
    floor: 10,
    cpu: 'yu',
    variant: 'dark',
    court: 'grass',
    weather: 'night',
    level: 1.35,
    format: 'game3',
    boss: true,
    final: true,
    gear: { racket: 'dragon', shoes: 'thunder' },
  },
];
// トーナメント（8人・3しあいで ゆうしょう）：カップ3つ。まえの カップで ゆうしょう すると つぎが あそべる（need）
//   court・weather：その カップの コート・てんき（トーナメントの あいだ ずっと同じ）
//   levels：1かいせん・じゅんけっしょう・けっしょう の CPU のつよさ（タワーと同じ 数。towerLevel）
//   gear：回ごとの 相手の ギア（G-2b）＝ 0 なし・1 ラケット・2 ラケットと くつ（その キャラに にあう ギア：CONFIG.gear.cpuFav）
//   icon・color：カップの しるし（やぐらの まん中・カップの カード）
export const CUPS = [
  {
    id: 'rookie',
    name: 'ルーキーカップ',
    icon: 'cupB',
    color: '#e39a5c',
    court: 'hard',
    weather: 'sunny',
    levels: [0, 0.35, 0.7],
    gear: [0, 0, 1],
  },
  {
    id: 'star',
    name: 'スターカップ',
    icon: 'cupS',
    color: '#cfd8e6',
    court: 'beach',
    weather: 'sunset',
    levels: [0.8, 1.1, 1.4],
    gear: [1, 1, 2],
    need: 'rookie',
  },
  {
    id: 'legend',
    name: 'レジェンドカップ',
    icon: 'cupG',
    color: '#ffd23f',
    court: 'grass',
    weather: 'night',
    levels: [1.6, 2.0, 2.4],
    gear: [2, 2, 2],
    need: 'star',
  },
];
// しあいの回：name（画面の なまえ）・format（しあいの長さ。けっしょうは 3ゲーム先取）
export const ROUNDS = [
  { name: '1回せん', format: 'game1' },
  { name: 'じゅん決勝', format: 'game1' },
  { name: '決勝', format: 'game3' },
];

// その階の あいて（ボスは、自分と同じキャラでも そのまま：「ダークな じぶん」）
export const towerCpu = (f, me) => (f.boss || f.cpu !== me ? f.cpu : f.alt);

// CPU のつよさ（数）→ CONFIG.cpuLevels と同じ形。0〜2 は よわい・ふつう・つよい のあいだ、2 より上は ふつう→つよい の 変わり方の まま のばす
export function towerLevel(x, levels = CONFIG.cpuLevels) {
  const L = [levels.easy, levels.normal, levels.hard];
  const i = x < 1 ? 0 : 1;
  const t = Math.max(0, x) - i;
  const out = {};
  for (const [k, v] of Object.entries(L[1])) {
    if (typeof v !== 'number') continue;
    out[k] = +(L[i][k] + (L[i + 1][k] - L[i][k]) * t).toFixed(3);
  }
  out.specialNeed = Math.round(out.specialNeed);
  out.reaction = Math.max(0.35, out.reaction); // 反応・ミスは 0 に近づけすぎない（人が返せる球にする）
  out.error = Math.max(0.3, out.error);
  out.miss = Math.max(0.35, out.miss ?? 1); // ミス（アウト・ネット）も 0 には しない
  out.returnRate = Math.min(0.8, out.returnRate);
  return out;
}

const clone = (o) => JSON.parse(JSON.stringify(o));
const merge = (a, b) => {
  for (const k in b) a[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? merge(a[k] || {}, b[k]) : b[k];
  return a;
};

// world：createWorld の返り値（setCourt・sky）、light：createLight の返り値、fx：createEffects、stadium：createStadium
// beach：createBeach（js/beach.js）、onChange(コートの key)：コートが かわったとき（波の 音など）
// space：createSpace（js/space.js）
// onGround(地面)：コート・てんきが かわったとき。地面は hard・clay・grass・sand・space・wet（雨の 日。S-2 の 地面の 音：CONFIG.sound.ground）
const groundOf = (court, weather) => {
  const c = COURTS[court] || COURTS.hard;
  return c.ground || (WEATHERS[weather]?.wet ? 'wet' : COURTS[court] ? court : 'hard');
};
export function createStage({
  world,
  light,
  fx,
  stadium,
  beach = null,
  space = null,
  happen = null,
  onChange = null,
  onGround = null,
}) {
  const P = CONFIG.physics;
  const phys0 = {
    friction: P.friction,
    restitution: P.restitution,
    gravity: P.gravity,
    ballRadius: P.ballRadius,
    drag: P.drag,
  };
  let mods = {}; // イベント球（js/happenings.js の hapPhys）：setMods で かわる
  const sunny = clone(light.look); // はれ＝決めた値
  const dome = world.sky;
  const dayRot = dome.rotation.y; // はれの 空の 絵は world.daySky（読みおわる Promise。js/scene.js）
  const skies = new Map(); // 空の絵（id → Promise<Texture|null>）。1回だけ読む
  const skyTex = (id) => {
    if (!skies.has(id)) {
      skies.set(
        id,
        loadSky(id).then((t) => {
          // KTX2 が あれば それ（js/assets.js）
          if (t) {
            t.wrapS = THREE.RepeatWrapping;
            t.wrapT = THREE.ClampToEdgeWrapping;
            t.anisotropy = 8;
          }
          return t;
        }),
      );
    }
    return skies.get(id);
  };
  const state = { court: 'hard', weather: 'sunny' };
  let chain = Promise.resolve();
  let sandTex = null;
  // コート × てんき：球の 手ざわり（まさつ・はね返り）・キャラの すべり・バウンドの 色・コートの 見た目（ぬれ）は 2つを あわせて 決める
  function apply() {
    const c = COURTS[state.court] || COURTS.hard;
    const w = WEATHERS[state.weather] || WEATHERS.sunny;
    P.friction = phys0.friction * c.friction * (w.phys?.friction ?? 1);
    P.restitution = phys0.restitution * c.bounce * (w.phys?.bounce ?? 1);
    P.grip = w.grip ?? 1;
    applyMods(c);
    fx.setDust(w.dust ?? c.dust ?? undefined);
    world.setCourt({ ...c, tex: c.sand ? sandTex : null, wet: w.wet || 0 });
    onGround?.(groundOf(state.court, state.weather));
  }

  // うちゅう：重力を 下げて、とどくまでの 秒を のばす（js/ball.js の timeK）・ジャンプを 高く
  // イベント球（mods）：ふわふわ重力は どの コートでも うちゅうの 重力。でかボールは 大きく・ゆっくり（うちゅうでは うちゅうの まま）・とどく 距離。ぽよんぽよんは 高く はねる
  function applyMods(c = COURTS[state.court] || COURTS.hard) {
    const SP = CONFIG.space;
    const m = mods;
    const floaty = c.space || m.floaty;
    P.gravity = phys0.gravity * (floaty ? SP.gravity : (m.gravity ?? 1));
    P.timeK = floaty ? SP.time : (m.time ?? 1);
    P.jumpK = floaty ? SP.jump : 1;
    P.ballRadius = phys0.ballRadius * (m.radius ?? 1);
    P.drag = phys0.drag * (m.drag ?? 1);
    P.reachK = m.reach ?? 1;
    P.hop = m.hop ?? 1;
  }

  function setCourt(key) {
    const c = COURTS[key] || COURTS.hard;
    state.court = COURTS[key] ? key : 'hard';
    apply();
    onChange?.(state.court);
    if (!beach && !space) return;
    // ビーチ：砂はま・海・小物を 読んで 出す（てんきと 同じ じゅんばんの 列に ならべる）。ほかの コートは すぐ もどす
    //   うちゅう：星空・地球・月の 地面（js/space.js）。どちらも 先に 消してから 出す（地面・遠くの 景色を 2つで とりあわない）
    const want = state.court;
    chain = chain
      .then(async () => {
        if (state.court !== want) return;
        if (!c.sand) await beach?.set(false);
        if (!c.space) await space?.set(false);
        if (c.sand) await beach?.set(true);
        if (c.space) await space?.set(true);
        if (c.sand && beach && state.court === want) {
          sandTex = beach.tex;
          apply();
        }
      })
      .catch((e) => console.warn('コートを 変えられなかった', e?.message || e));
  }

  // てんき：読みこみは順番に（つぎつぎ押しても、最後に押したものになる）。読めなかった絵・光は、はれ のまま
  function setWeather(key) {
    state.weather = WEATHERS[key] ? key : 'sunny';
    const want = state.weather;
    apply();
    setLookWeather(want); // VS-5：キャラの ふちの 光の 色（?vs=1。js/look.js）
    happen?.set(WEATHERS[want].happen || null); // 雨つぶ・風・ピカッ（js/weather.js）：すぐ かわる（空と 光は 読みおわってから）
    chain = chain
      .then(async () => {
        if (state.weather !== want) return;
        const w = WEATHERS[want];
        const look = merge(clone(sunny), w.look || {});
        const [tex, hdri, day] = await Promise.all([
          w.sky ? (w.sky.make ? space?.skyTex() : skyTex(w.sky.id)) : null,
          w.hdri ? assetInfo(w.hdri) : null,
          world.daySky,
        ]);
        if (state.weather !== want) return;
        if (hdri?.out) look.env.hdri = hdri.out;
        await light.set(look);
        // 空の絵：太陽・月が、決めた方角に来るように回す（js/scene.js の空のドームの UV）
        dome.material.map = tex || day || dome.material.map;
        dome.rotation.y =
          tex && w.sky ? THREE.MathUtils.degToRad(w.sky.az) - 2 * Math.PI * w.sky.u + Math.PI / 2 : dayRot;
        stadium.setNight(!!w.lights);
      })
      .catch((e) => console.warn('てんきを変えられなかった', e?.message || e));
    return chain;
  }

  return {
    state,
    // { court, weather } をえらぶ。返り値：てんきの読みこみが終わる Promise
    //   うちゅうコートの 天気は いつも うちゅう。ほかの コートでは うちゅうの 天気は つかわない（weatherFor）
    set({ court = state.court, weather = state.weather } = {}) {
      weather = weatherFor(COURTS[court] ? court : 'hard', weather);
      if (court !== state.court || !COURTS[state.court]) setCourt(court);
      return weather !== state.weather ? setWeather(weather) : chain;
    },
    get ready() {
      return chain;
    },
    // イベント球の 物理（js/happenings.js の hapPhys。null で もとに）。コートの 見た目は かえない（試合の とちゅうでも かるい）
    setMods(m) {
      mods = m || {};
      applyMods();
    },
    get mods() {
      return mods;
    },
  };
}
