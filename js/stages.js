// コートと天気の種類、それらの切りかえ、チャンピオン・タワーとトーナメントの対戦表
//
// createStage() は、選んだコートと天気に合わせて、球の物理（CONFIG.physics）・光・空・地面・景色を変える。
// ボールの計算、CPU の読み、軌道の線はどれも CONFIG.physics を見るので、ここで変えてもずれない。
// 夕方・夜・雨などの素材は、選んだときに初めて読む（assets/pipeline.json の "load": "select"）。
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { setLookWeather } from './look.js';
import { assetInfo, loadSky } from './assets.js';

// コート。書いていない色と粗さは、js/scene.js の初期値（ハードコート）になる
//   name, sub, swatch   選ぶ画面の名前、説明、色見本
//   surface, apron      コートの面と、外まわりの色
//   rough, apronRough   面の粗さ。大きいほどつやがない
//   wear                すり減りの色
//   mow                 芝の刈りあと。period は帯1組の長さ（m）、dark は暗い帯の明るさ（0〜255）
//   bounce, friction    はね返りと摩擦の倍率。ハードを1として、クレーは遅く高く、しばふは速く低くはねる
//   dust                バウンドの砂ぼこりの色。null なら標準の色
//   ground              はねる音と足音の種類。なければコートの key を使う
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
  // sand があるコートは、js/beach.js が砂の画像を読み、まわりを砂浜と海に変える。ボールは遅く低くはねる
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
  // space があるコートは、js/space.js がまわりを月面と星空に変える。重力を下げ、ボールがゆっくり高く飛ぶ（CONFIG.space）。
  // weather は固定の天気、glow はラインの光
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
// 選ぶ画面に出す天気。うちゅうコート専用のものは除く
export const pickWeathers = () => Object.keys(WEATHERS).filter((k) => !WEATHERS[k].only);
// そのコートで実際に使う天気。固定の天気があるコートではそれを、選べない天気なら晴れを返す
export const weatherFor = (court, weather) =>
  COURTS[court]?.weather || (WEATHERS[weather] && !WEATHERS[weather].only ? weather : 'sunny');

// 天気
//   look    光の値。assets/lookdev/default.json に重ねるので、書いていない項目は晴れと同じになる
//   hdri    空の光（素材の id）。なければ、昼の空の光を env.intensity で弱めて使う
//   sky     背景の空の絵。u は絵の中の太陽や月の横の位置（0〜1）、az はそれを置く方角（0 が手前、90 が右、180 が奥）
//   lights  照明塔のランプを光らせる
// 夕方の太陽は左の奥に置き、試合のカメラから夕焼けが左上に見えるようにする。
// 夜の sun は照明の代わりで、手前の上から白く照らす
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
  // ハプニング天気。フリー対戦とサバイバルで選ばれ、タワーとトーナメントでは使わない
  //   happen  js/weather.js の動き。wind は風と木の葉、rain は雨つぶと水の輪、storm は雨に稲光と雷鳴が加わる
  //   sub     選ぶ画面の一言
  //   phys    はね返りと摩擦の倍率。コートの倍率にさらに掛ける
  //   grip    キャラの走りだしと止まりの速さの倍率（CONFIG.physics.grip）
  //   wet     コートのぬれ具合（0〜1）。js/scene.js の setCourt() に渡す
  //   dust    バウンドのしぶきの色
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
  // うちゅうコート専用の天気（only）。空は js/space.js が描く星空（sky.make）。太陽は白く強く、空の光は青く弱い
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

// チャンピオン・タワー。1階から順に並べる
//   cpu      CPU のキャラ。自分と同じキャラなら alt に替える（ボスは替えない）
//   variant  ボスの色と強さ（CONFIG.variants）
//   boss     乱入の演出とボスの曲が付く
//   mid      中ボス。大ボス（5階と10階）と交互に出る
//   hp       ボス HP バトルのボスの HP。点の代わりに、ボスの HP と自分のハートで勝負する（CONFIG.bossHp）
//   level    CPU の強さ。0 は弱い、1 はふつう、2 は強い。towerLevel() で能力値に直す
//   format   試合の長さ（js/match.js）。大ボスだけ3ゲーム先取
//   gear     CPU のギア（CONFIG.gear）。書いていない枠は標準のギア
// level は、ギアで強くなる分だけ下げてある。gear を変えたら level も見直す。
// 6階はボスの次の階なので、少し弱くしている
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
// トーナメントのカップ。8人が出て、3試合に勝つと優勝。need のカップで優勝すると遊べるようになる
//   court, weather  3試合とも同じ
//   levels          1回戦・準決勝・決勝の CPU の強さ。TOWER の level と同じ数え方
//   gear            回ごとの CPU のギア。0 はなし、1 はラケット、2 はラケットとくつ（CONFIG.gear.cpuFav）
//   icon, color     トーナメント表の中央と、カップのカードに出す印
// 組み合わせと、CPU どうしの試合の結果は js/tournament.js で決める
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
// トーナメントの回。name は画面に出す名前
export const ROUNDS = [
  { name: '1回せん', format: 'game1' },
  { name: 'じゅん決勝', format: 'game1' },
  { name: '決勝', format: 'game3' },
];

// その階の CPU のキャラ。ボスは、自分と同じキャラでもそのまま出す
export const towerCpu = (f, me) => (f.boss || f.cpu !== me ? f.cpu : f.alt);

// 強さの数を、CONFIG.cpuLevels の1行と同じ形に直す。0〜2 は、弱い・ふつう・強いの間をなめらかにつなぐ。
// 2より上は、「ふつう」から「強い」への変化を同じ割合で延ばす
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
  // 人が返せる球を打ち、ときどきミスする CPU にするため、反応の遅れ・ねらいのずれ・ミスは 0 に近づけすぎない。
  // 必殺ショットを返す確率も8割までにする
  out.reaction = Math.max(0.35, out.reaction);
  out.error = Math.max(0.3, out.error);
  out.miss = Math.max(0.35, out.miss ?? 1);
  out.returnRate = Math.min(0.8, out.returnRate);
  return out;
}

const clone = (o) => JSON.parse(JSON.stringify(o));
const merge = (a, b) => {
  for (const k in b) a[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? merge(a[k] || {}, b[k]) : b[k];
  return a;
};

// 足音とはねる音に使う地面の種類（CONFIG.sound.ground）。雨の日は wet。ビーチとうちゅうコートは天気で変わらない
const groundOf = (court, weather) => {
  const c = COURTS[court] || COURTS.hard;
  return c.ground || (WEATHERS[weather]?.wet ? 'wet' : COURTS[court] ? court : 'hard');
};
// コートと天気を切りかえる。引数は、それぞれの createXxx() の返り値を渡す（happen は createWeather()）。
// onChange(コートの key) と onGround(地面の種類) は、波の音や足音を切りかえるために呼ぶ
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
  let mods = {}; // ハプニングによる倍率（setMods）
  const sunny = clone(light.look); // 晴れの光
  const dome = world.sky;
  const dayRot = dome.rotation.y; // 晴れの空の向き
  // 空の絵。素材の id → Promise<Texture | null>
  const skies = new Map();
  const skyTex = (id) => {
    if (!skies.has(id)) {
      skies.set(
        id,
        loadSky(id).then((t) => {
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
  // 球の物理、キャラの滑り、バウンドの色、コートの見た目を、コートと天気の組み合わせで決める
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

  // 重力や時間などの倍率を CONFIG.physics に入れる。
  // うちゅうコートでは重力を下げ、ボールが届くまでの時間（timeK）を延ばし、ジャンプを高くする。
  // ハプニングの「ふわふわ重力」（floaty）は、どのコートもうちゅうコートと同じ重力にする。
  // floaty のときは、「でかボール」の重力と時間は使わない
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
    // ビーチとうちゅうコートの景色を出し入れする。天気と同じ順番待ち（chain）に入れて、1つずつ進める。
    // どちらも地面と遠くの景色を書きかえるので、先に片方を消してからもう片方を出す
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

  // 天気を切りかえる。続けて押されても順番に読みこみ、最後に選んだものになる。読めなかった空や光は、晴れのままにする
  function setWeather(key) {
    state.weather = WEATHERS[key] ? key : 'sunny';
    const want = state.weather;
    apply();
    setLookWeather(want); // キャラのふちの光の色
    // 雨つぶや風はすぐ切りかえる。空と光は、読みおわってから変わる
    happen?.set(WEATHERS[want].happen || null);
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
        // 太陽や月が決めた方角に来るように、空のドームを回す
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
    // コートと天気を選ぶ。景色と天気の読みこみが終わると解決する Promise を返す
    set({ court = state.court, weather = state.weather } = {}) {
      weather = weatherFor(COURTS[court] ? court : 'hard', weather);
      if (court !== state.court || !COURTS[state.court]) setCourt(court);
      return weather !== state.weather ? setWeather(weather) : chain;
    },
    get ready() {
      return chain;
    },
    // ハプニングによる物理の変更（js/happenings.js の hapPhys()）。null で元にもどす。
    // コートの見た目には触らないので、試合の途中で呼んでも軽い
    setMods(m) {
      mods = m || {};
      applyMods();
    },
    get mods() {
      return mods;
    },
  };
}
