// ずかん。キャラ・合体ワザ・きろくとトロフィー・ひみつノートの4つのタブがある
import { CONFIG } from '../config.js';
import { CHARACTERS, TYPE_COLOR } from '../characters.js';
import { sfx } from '../sound.js';
import { COURTS, TOWER, CUPS } from '../stages.js';
import { TROPHIES, trophyStats } from '../trophies.js';
import { combosWith, comboCount, COMBO_TOTAL, COMBO_WORDS } from '../combos.js';
import { icon } from '../icons.js';
import { loadNews } from '../newspaper.js';
import { NOTES } from '../notes.js';
import { cssColor } from '../util.js';
import { $ } from '../dom.js';
import { record, owned, canUse, friendLv } from '../game/profile.js';
import { ROSTER, portraits } from '../game/roster.js';
import { showcase } from '../game/scene-setup.js';
import { specialOf, cssHex, comboSfx } from '../game/shot.js';
import { flow } from '../game/state.js';
import { lvTag, starText } from './char-select.js';
import { cupWins } from './cup-screen.js';
import { toast } from './hud.js';
import { openNews, paintZukanNews } from './news-view.js';
import { notes, noteFresh, paintNotes, markNoteRead, openNote } from './notes-view.js';
import { preview, dragToSpin } from './preview.js';
import { trophiesNow, trophyFresh, markTrophiesSeen, comboFresh, markCombosSeen } from './rewards.js';
import { survBest } from './survival-screen.js';
import { tower } from './tower-screen.js';

// タワーのボスも、キャラの並びに別の姿として加える。勝った階のボスだけ見られる
const BOSSES = TOWER.filter((f) => f.variant).map((f) => ({
  key: f.cpu,
  variant: f.variant,
  floor: f.floor,
  mid: !!f.mid,
}));
const bossOf = (variant) => BOSSES.find((b) => b.variant === variant);
// ずかんで見られるか。v はボスの姿で、ボスでなければ null
const canSee = (k, v) => (v ? (tower.top || 0) >= bossOf(v).floor : canUse(k));
// k は見ているキャラ、v はボスの姿（ボスでなければ null）、nk はひみつノートで開いているページ
// fresh と cfresh は、この画面を開いている間「NEW」をつけるトロフィーと合体ワザ
export const zukan = { k: 'yu', v: null, tab: 'chars', fresh: [], cfresh: [], nk: 'just' };
export const STAT_NAME = { power: 'パワー', speed: 'スピード', tech: 'テクニック', curve: 'カーブ', reach: 'リーチ' };
// タブの名前と、中身の板の id
const TAB_PANES = { chars: 'zkChars', combo: 'zkCombo', rec: 'zkRec', note: 'zkNote' };

// 4つのタブの中身をまとめて描き直す
function paintZukan() {
  $('zkGrid').innerHTML =
    ROSTER.map((k) => charCard(k, null)).join('') + BOSSES.map((b) => charCard(b.key, b.variant)).join('');
  $('zkGrid').style.setProperty('--cols', 6);
  paintCharInfo();
  paintRecords();
  paintZukanNews();
  paintTrophies();
  paintCombos();
  for (const b of document.querySelectorAll('[data-ztab]')) b.classList.toggle('on', b.dataset.ztab === zukan.tab);
  for (const [tab, id] of Object.entries(TAB_PANES)) $(id).style.display = zukan.tab === tab ? '' : 'none';
  paintNotes();
}

// キャラの並びの1枚。まだ見られないキャラは「？？？」にする
function charCard(k, v) {
  const open = canSee(k, v);
  const selected = zukan.k === k && zukan.v === v;
  const cls = `chr${open ? '' : ' lock'}${selected ? ' on' : ''}${v ? ' boss' : ''}`;
  const name = `${v ? `<small class="vn">${CONFIG.variants[v].name}</small>` : ''}${CHARACTERS[k].name}`;
  let badge = `<i class="lk">${icon('capsule')}</i>`;
  if (v) badge = `<i class="bt">${bossOf(v).mid ? '中ボス' : 'ボス'}</i>`;
  else if (open) badge = lvTag(k);
  return (
    `<button class="${cls}" data-k="${k}"${v ? ` data-v="${v}"` : ''}>` +
    `<img src="${portraits[k]?.face || ''}" alt="" class="${v ? `v-${v}` : ''}">` +
    `<div class="nm">${open ? name : '？？？'}</div>${badge}</button>`
  );
}

// 選んだキャラの説明。ボスの姿では、レア度となかよしレベルの代わりに、いる階を出す
function paintCharInfo() {
  const c = CHARACTERS[zukan.k];
  const special = c.special;
  const kind = CONFIG.specialKinds[special.kind];
  const look = zukan.v ? CONFIG.variants[zukan.v] : null;
  const boss = zukan.v ? bossOf(zukan.v) : null;
  const rarity = look ? '' : `<span class="rar r${c.rarity}">${'★'.repeat(c.rarity)}</span>`;
  const level =
    !look && owned(zukan.k) && friendLv(zukan.k) > 1 ? `<span class="lvb">なかよし Lv${friendLv(zukan.k)}</span>` : '';
  const tagline = boss
    ? `チャンピオン・タワー ${boss.floor}階の ${boss.mid ? '中ボス' : 'ボス'}${look.desc ? `<small>${look.desc}</small>` : ''}`
    : c.tagline;
  const stats = Object.entries(STAT_NAME)
    .map(([key, name]) => `<span>${name} <i>${starText(c.stats[key])}</i></span>`)
    .join('');
  $('zkInfo').innerHTML =
    `<div class="pi"><b>${look ? look.name : ''}${c.name}</b><span class="ty" style="background:${TYPE_COLOR[c.type]}">${c.type}</span>${rarity}${level}</div>` +
    `<div class="tl">${tagline}</div>` +
    `<div class="st5">${stats}</div>` +
    `<div class="gd"><span>とくい：<b>${c.good}</b></span> <span>ひっさつ：<b style="color:${cssColor(special.color ?? kind.color)}">${special.name}</b></span></div>` +
    `<div class="sd">${kind.desc}</div>` +
    `<div class="rc">${boss ? 'タワーで たおした！' : charRecordText(zukan.k)}</div>`;
}

function charRecordText(k) {
  const { w, l } = record.chars?.[k] || { w: 0, l: 0 };
  return w + l ? `この キャラで 勝ち ${w}・負け ${l}` : 'まだ しあいに 出ていない';
}

// きろくのタブの、数の一覧
function paintRecords() {
  const { towerTop, courts } = trophyStats(record, tower, ROSTER);
  const cups = CUPS.filter((c) => cupWins(c.id)).map((c) => `${icon(c.icon)}×${cupWins(c.id)}`);
  const clears = tower.clears ? `　${icon('cup')}×${tower.clears}` : '';
  const coinsTotal = record.coinsTotal ? `<small>（ぜんぶで ${record.coinsTotal}）</small>` : '';
  $('zkStats').innerHTML = [
    ['しあい', `勝ち ${record.wins || 0}・負け ${record.losses || 0}`],
    ['タワー', `${towerTop ? `${towerTop}階まで クリア` : 'まだ'}${clears}`],
    ['サバイバル', survBest() ? `ベスト ${survBest()}人 勝ちぬき` : 'まだ'],
    ['トーナメント', cups.join(' ') || 'まだ ゆうしょう なし'],
    ['マト当て', record.target ? `${record.target}点` : '—'],
    ['100回ラリー', record.rally ? `${record.rally}回` : '—'],
    ['ひっさつで 取った', `${record.specials || 0}ポイント`],
    ['勝った コート', `${courts} / ${Object.keys(COURTS).length}`],
    ['コイン', `${icon('coin')} ${record.coins || 0}${coinsTotal}`],
  ]
    .map(([name, value]) => `<div><span>${name}</span><b>${value}</b></div>`)
    .join('');
}

function paintTrophies() {
  const got = trophiesNow();
  $('zkTrophies').innerHTML = TROPHIES.map((t, i) => {
    const cls = `tr${got.includes(t.id) ? ' got' : ''}${zukan.fresh.includes(t.id) ? ' new' : ''}`;
    return `<div class="${cls}" data-i="${i}"><i>${icon(t.icon)}</i><b>${t.name}</b><small>${got.includes(t.id) ? 'ゲット！' : t.hint}</small></div>`;
  }).join('');
  $('zkCount').innerHTML = `${icon('medal')} ${got.length}/${TROPHIES.length}`;
}

// 合体ワザのタブ。上のキャラを選ぶと、そのキャラと組む合体ワザが並ぶ。見つけていないものは「？？？」
function paintCombos() {
  const got = new Set(record.combos || []);
  const k = COMBO_WORDS[zukan.k] ? zukan.k : 'yu';
  const colorOf = (key) => cssHex(specialOf({ info: CHARACTERS[key] }).color);
  $('zkcHead').innerHTML =
    `${icon('puzzle')} 発見 <b>${comboCount(record.combos)}</b> / ${COMBO_TOTAL}<small>相手の ひっさつを ジャストで 返すと、2人の ひっさつが 合体！</small>`;
  $('zkcFaces').innerHTML = ROSTER.filter((key) => COMBO_WORDS[key])
    .map((key) => {
      const all = combosWith(key);
      const n = all.filter((combo) => got.has(combo.key)).length;
      return `<button class="cf${key === k ? ' on' : ''}${n === all.length ? ' full' : ''}" data-ck="${key}"><img src="${portraits[key]?.face || ''}" alt=""><i>${n}/${all.length}</i></button>`;
    })
    .join('');
  $('zkcList').innerHTML = combosWith(k)
    .map((combo) => {
      const found = got.has(combo.key);
      const cls = `cb${found ? ' got' : ''}${zukan.cfresh.includes(combo.key) ? ' new' : ''}`;
      const colors = found ? ` style="--ca:${colorOf(k)};--cb:${colorOf(combo.partner)}"` : '';
      const long = found && combo.name.length >= 10 ? ' class="lg"' : ''; // 長い名前は小さい字にする
      return `<div class="${cls}" data-key="${combo.key}" data-p="${combo.partner}"${colors}><img src="${portraits[combo.partner]?.face || ''}" alt=""><b${long}>${found ? combo.name : '？？？'}</b></div>`;
    })
    .join('');
}

// tab はメニューのタイルでの指定。なければ、新しいものがあるタブを開く
export function enterZukan({ tab } = {}) {
  if (!canUse(zukan.k)) {
    zukan.k = 'yu';
    zukan.v = null;
  }
  openTab(tab || tabWithNews() || zukan.tab);
}

function tabWithNews() {
  if (trophyFresh().length) return 'rec';
  if (comboFresh().length) return 'combo';
  if (noteFresh().length) return 'note';
  return null;
}

// タブを切りかえる。「きろく」ではトロフィーの棚、ほかのタブでは台座のキャラを後ろに映す
function openTab(tab) {
  zukan.tab = tab;
  if (tab === 'rec') {
    zukan.fresh = trophyFresh();
    markTrophiesSeen();
    showcase.setShelf(trophiesNow(), zukan.fresh);
    preview.stop();
  } else {
    if (tab === 'note') {
      zukan.nk = noteFresh()[0] ?? zukan.nk;
      markNoteRead(zukan.nk);
    }
    if (tab === 'combo') {
      zukan.cfresh = comboFresh();
      markCombosSeen();
      zukan.v = null;
      if (!COMBO_WORDS[zukan.k]) zukan.k = 'yu';
    }
    preview.start(zukan.k, zukan.v, null); // 色ちがいは使わず、元の色で見せる
  }
  paintZukan();
}

function tapTab(el) {
  if (el.dataset.ztab === zukan.tab) return;
  openTab(el.dataset.ztab);
  flow.swoop = { dur: 1.1, ease: 'inout' };
}

// ひみつノートの一覧。出会ったページは開き、まだのページは出会い方を知らせる
function tapNote(el) {
  const n = NOTES.find((x) => x.key === el.dataset.nk);
  if (!n) return;
  if (!notes[n.key]) return toast(n.where, 'book');
  openNote(n.key);
  sfx.spx('sparkle', 0.4);
}

// トロフィー。押したものが棚の中ではねて、取り方が出る。小さい画面の一覧には、取り方が書かれていない
function tapTrophy(el) {
  const t = TROPHIES[+el.dataset.i];
  showcase.focusShelf(+el.dataset.i);
  sfx.spx('sparkle', 0.6);
  if (t) toast(`${t.name}：${trophiesNow().includes(t.id) ? 'ゲット！' : t.hint}`, t.icon);
}

// 合体ワザのタブの顔。押したキャラが台座に立つ
function tapComboFace(el) {
  zukan.k = el.dataset.ck;
  zukan.v = null;
  preview.show(zukan.k, false, null, null);
  paintZukan();
}

// 合体ワザ。見つけたワザは名前と音、まだのワザは出し方を知らせる
function tapCombo(el) {
  const combo = combosWith(zukan.k).find((c) => c.key === el.dataset.key);
  if (!combo) return;
  const me = CHARACTERS[zukan.k];
  const partner = CHARACTERS[el.dataset.p];
  if (!(record.combos || []).includes(combo.key)) {
    return toast(`${me.name}で ${partner.name}の ひっさつを ジャストで 返そう！`);
  }
  toast(combo.name, 'puzzle');
  comboSfx(specialOf({ info: partner }).kind, specialOf({ info: me }).kind);
}

function tapChar(el) {
  const k = el.dataset.k;
  const v = el.dataset.v || null;
  if (!canSee(k, v)) {
    if (v) toast(`タワーの ${bossOf(v).floor}階で 会えるよ！`);
    else toast('なかまカプセルで 出るよ！', 'capsule');
    return;
  }
  zukan.k = k;
  zukan.v = v;
  preview.show(k, false, v, null);
  paintZukan();
}

// 押せる所と、押したときの処理
const TAPS = [
  ['[data-ztab]', tapTab],
  ['#znList [data-nk]', tapNote],
  ['#zkNews .np', (el) => openNews(loadNews()[+el.dataset.n])],
  ['#zkTrophies .tr', tapTrophy],
  ['#zkcFaces [data-ck]', tapComboFace],
  ['#zkcList [data-key]', tapCombo],
  ['#zkGrid [data-k]', tapChar],
];

export function initZukanScreen() {
  $('zukan').addEventListener('click', (e) => {
    for (const [selector, tap] of TAPS) {
      const el = e.target.closest(selector);
      if (el) return tap(el);
    }
  });
  dragToSpin($('zukan'));
}
