// 準備の画面の HTML。選んだ内容（draft）から作るだけで、値は変えない
import { CHARACTERS, PLAYER_COLORS } from '../../characters.js';
import { CATEGORY_ICON, CONFIG } from '../../config.js';
import { settings } from '../../save/settings.js';
import { faceImage, ruby } from '../dom.js';
import { mapNameWithIcon } from '../map-names.js';
import { segmentButtons } from '../segment-buttons.js';
import { CPU_SPEED_RATE, SPEED_OPTIONS } from '../settings-rows.js';
import { PEST_INFO } from '../texts.js';
import { optionRow, topBar } from './screen-base.js';

export const QUIZ_LEVELS = [
  [1, '1・2年'],
  [2, '3・4年'],
  [3, 'おとな'],
];
const CPU_LEVELS = [
  ['easy', 'よわい'],
  ['normal', 'ふつう'],
  ['hard', 'つよい'],
];
const HANDICAPS = [
  [0, 'なし'],
  [1, 'すこし'],
  [2, 'たくさん'],
];
const FIRST_PLAYER_KINDS = [
  ['me', '人'],
  ['cpu', 'CPU'],
];
const PLAYER_KINDS = [...FIRST_PLAYER_KINDS, ['no', 'なし']];
const TEAM_MODES = [
  [0, 'きそう'],
  [1, 'みんなで（やさしい）'],
  [2, 'みんなで'],
  [3, 'みんなで（むずかしい）'],
];
const GOAL_DISTANCES = [
  ['near', 'ちかい'],
  ['normal', 'ふつう'],
  ['far', 'とおい'],
];
const PEST_MODES = [
  ['on', 'あり'],
  ['mild', 'やさしい'],
  ['off', 'なし'],
];
const ON = ['on', 'あり'];
const OFF = ['off', 'なし'];

// 汽車の色の見本。skin がないときは defaultColor（プレイヤーの色）
export const skinBackground = (skin, defaultColor) =>
  skin?.body ? `linear-gradient(135deg, ${skin.body} 55%, ${skin.dark} 55%)` : defaultColor;

// ---------- だれが遊ぶ ----------
function slotLevel(slot, index) {
  if (slot.on === 'me') return `<small>クイズ</small> ${segmentButtons(`q${index}`, QUIZ_LEVELS, slot.q)}`;
  if (slot.on !== 'cpu') return '';
  const favorite = CATEGORY_ICON[CHARACTERS[slot.char].like];
  return `<small>強さ</small> ${segmentButtons(`c${index}`, CPU_LEVELS, slot.c)}<small class="lk">すき ${favorite}</small>`;
}

function skinButton(slot, index, skins) {
  const background = skinBackground(
    skins.find((skin) => skin.id === slot.skin),
    'var(--c)',
  );
  return `<button class="btn skB" data-skin="${index}" aria-label="{汽車|きしゃ}の 色"><i style="background:${background}"></i>{汽車|きしゃ}</button>`;
}

function slotRow(draft, slot, index, skins) {
  const { name, tag } = CHARACTERS[slot.char];
  const isPlaying = slot.on !== 'no';
  const style = `--c:${PLAYER_COLORS[index]}${isPlaying ? '' : ';opacity:.55'}`;
  const handicap =
    isPlaying && draft.hand
      ? `<div><small>おたすけ</small> ${segmentButtons(`h${index}`, HANDICAPS, slot.h || 0)}</div>`
      : '';
  const details = [
    `<div class="nm">${name}<small>${tag}</small></div>`,
    slotLevel(slot, index),
    handicap,
    isPlaying && skins.length > 1 ? skinButton(slot, index, skins) : '',
  ].join('');
  const kinds = segmentButtons(`on${index}`, index === 0 ? FIRST_PLAYER_KINDS : PLAYER_KINDS, slot.on);
  const face = `<button class="fbtn" data-face="${index}" aria-label="キャラを かえる">${faceImage(slot.char)}</button>`;
  return `<div class="slot" style="${style}">${face}<div>${details}</div>${kinds}</div>`;
}

// ---------- 遊ぶ時間の見積もり ----------
// 1手番の秒数。CPU の番と人の動きは、進む速さと演出が「ふつう」のときの実測。人の考える時間は仮の値
const THINKING_SECONDS = 15;
const HUMAN_MOTION_SECONDS = 6;
const CPU_MOTION_SECONDS = 8.7;
const SKIPPED_CPU_SECONDS = 1;
const SHORT_SCENE_RATE = 0.75; // 演出を「みじかく」にしたときの動きの長さ

// 5分きざみで、短くても5分
function estimateMinutes(draft) {
  const { pace, cpu, scene } = settings();
  const countOf = (kind) => draft.slots.filter((slot) => slot.on === kind).length;
  const sceneRate = scene === 'short' ? SHORT_SCENE_RATE : 1;
  const humanSeconds = THINKING_SECONDS + (HUMAN_MOTION_SECONDS * sceneRate) / pace;
  const cpuSeconds =
    cpu === 'skip' ? SKIPPED_CPU_SECONDS : (CPU_MOTION_SECONDS * sceneRate) / pace / (CPU_SPEED_RATE[cpu] || 1);
  const months = draft.years * 12;
  const seconds = months * (countOf('me') * humanSeconds + countOf('cpu') * cpuSeconds);
  return Math.max(5, Math.round(seconds / 60 / 5) * 5);
}

// ---------- ルール ----------
function basicRules(draft) {
  const teamNote = draft.team
    ? 'みんなの そうしさんを 足して、めあてを めざす'
    : 'そうしさんが いちばん 多い 人の {勝|か}ち';
  const duelNote = draft.duel ? 'お店を 5つずつ もって はじまる、1年だけの しょうぶ。' : '';
  const lengths = [...CONFIG.years.map((years) => [years, `${years}年`]), ['duel', 'けっせん']];
  return [
    optionRow('あそびかた', segmentButtons('team', TEAM_MODES, draft.team), teamNote),
    optionRow(
      '長さ',
      segmentButtons('years', lengths, draft.duel ? 'duel' : draft.years),
      `${duelNote}だいたい ${estimateMinutes(draft)}分（とちゅうで やめても ほぞん される）`,
    ),
    optionRow(
      'もくてきちまでの 道',
      segmentButtons('far', GOAL_DISTANCES, draft.far),
      '「とおい」は 1回の {旅|たび}が 長く、ごほうびも 大きい',
    ),
    optionRow(
      'すすむ はやさ',
      segmentButtons('pace', SPEED_OPTIONS, settings().pace),
      '{遊|あそ}んで いる とちゅうでも ⏩で かえられる',
    ),
  ];
}

function featureRule(draft) {
  const choices = [
    ['step', 'すこしずつ'],
    ['all', 'ぜんぶ'],
  ];
  return optionRow(
    'あたらしい {遊|あそ}び',
    segmentButtons('feat', choices, draft.feat),
    'カプセル{屋|や}・天気・ニュースなど。はじめの 年は 2つだけ。年ごとに ふえる',
  );
}

function myTownRule(draft, myTownCount) {
  const choices = [
    ['on', '入れる'],
    ['off', '入れない'],
  ];
  return optionRow('🏠 じぶんの えき', segmentButtons('mine', choices, draft.mine), `${myTownCount}つ 作って ある`);
}

// 「くわしい ルール」を開いたときに足す行
function detailedRules(draft, { hasNewFeatures, myTownCount }) {
  const handicapChoices = [
    [0, 'なし'],
    [1, 'つける'],
  ];
  const tricksRule = optionRow(
    'いたずら カプセル',
    segmentButtons('tricks', [ON, OFF], draft.tricks),
    'あい手を じゃまする カプセル',
  );
  return [
    optionRow(
      'おたすけ（ハンデ）',
      segmentButtons('hand', handicapChoices, draft.hand || 0),
      'えらんだ 人は、はじめの お金と カプセルが {多|おお}い',
    ),
    optionRow(
      `おじゃま ${PEST_INFO.name}`,
      segmentButtons('pest', PEST_MODES, draft.pest),
      'もくてきちから 遠い 人に くっつく',
    ),
    draft.team ? '' : tricksRule,
    optionRow(
      'じゃんけん・クイズ大会',
      segmentButtons('party', [ON, OFF], draft.party || 'on'),
      '同じ マスで 会ったら じゃんけん。12月は みんなで クイズ',
    ),
    optionRow(
      'なぞなぞ もくてきち',
      segmentButtons('riddle', [OFF, ON], draft.riddle),
      '行き先を ヒントで すいり する',
    ),
    optionRow('おうえん', segmentButtons('cheer', [ON, OFF], draft.cheer), 'まけて いる 人を 少し {助|たす}ける'),
    `${hasNewFeatures ? featureRule(draft) : ''}${myTownCount ? myTownRule(draft, myTownCount) : ''}`,
  ];
}

// ---------- 画面の全体 ----------
const LINE_BREAK = '\n      '; // ルールの行のあいだの空白

export function setupHTML(draft, context) {
  const partName = context.label ? `：${context.label}` : '';
  const title = topBar(`${mapNameWithIcon(context.map)}${partName}`);
  const slots = draft.slots.map((slot, index) => slotRow(draft, slot, index, context.skins)).join('');
  const moreButton = `<button class="btn moreB" data-more>${draft.more ? '▲ とじる' : '▼ くわしい ルール'}</button>`;
  const more = draft.more ? detailedRules(draft, context).join(LINE_BREAK) : '';
  const rules = [
    '<h3>ルール</h3>',
    ...basicRules(draft),
    `${moreButton}${more}`,
    '<div class="row"><button class="btn red big pulse" data-start>しゅっぱつ！ 🚂</button></div>',
  ].join(LINE_BREAK);
  return ruby(
    `${title}<div class="setup"><div class="box"><h3>だれが {遊|あそ}ぶ？（顔を タップで かえる）</h3>${slots}</div><div class="box">${rules}</div></div>`,
  );
}
