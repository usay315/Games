// ずかん。キャラ・合体ワザ・きろくとトロフィー・ひみつノートの4つのタブがある
import { CONFIG } from '../config.js';
import { CHARACTERS, TYPE_COLOR } from '../characters.js';
import { sfx } from '../sound.js';
import { COURTS, TOWER, CUPS } from '../stages.js';
import { TROPHIES, trophyStats, earnedTrophies } from '../trophies.js';
import { combosWith, comboCount, COMBO_TOTAL, COMBO_WORDS } from '../combos.js';
import { icon } from '../icons.js';
import { loadNews } from '../newspaper.js';
import { NOTES, saveNotes } from '../notes.js';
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
import { notes, noteFresh, paintNotes, openNote } from './notes-view.js';
import { preview } from './preview.js';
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
const bossMet = (b) => (tower.top || 0) >= b.floor;
// k は見ているキャラ、v はボスの姿（ボスでなければ null）、nk はひみつノートで開いているページ
// fresh と cfresh は、この画面を開いている間「NEW」をつけるトロフィーと合体ワザ
export const zukan = { k: 'yu', v: null, tab: 'chars', fresh: [], cfresh: [], nk: 'just' };
export const STAT_NAME = { power: 'パワー', speed: 'スピード', tech: 'テクニック', curve: 'カーブ', reach: 'リーチ' };
// 4つのタブの中身をまとめて描き直す
function paintZukan() {
  const ok = (k, v) => (v ? bossMet(BOSSES.find((b) => b.variant === v)) : canUse(k));
  const card = (k, v) => {
    const on = ok(k, v);
    const c = CHARACTERS[k];
    const sel0 = zukan.k === k && zukan.v === v;
    const img = `<img src="${portraits[k]?.face || ''}" alt="" class="${v ? `v-${v}` : ''}">`;
    return `<button class="chr${on ? '' : ' lock'}${sel0 ? ' on' : ''}${v ? ' boss' : ''}" data-k="${k}"${v ? ` data-v="${v}"` : ''}>${img}<div class="nm">${on ? (v ? `<small class="vn">${CONFIG.variants[v].name}</small>${c.name}` : c.name) : '？？？'}</div>${v ? `<i class="bt">${BOSSES.find((b) => b.variant === v)?.mid ? '中ボス' : 'ボス'}</i>` : on ? lvTag(k) : `<i class="lk">${icon('capsule')}</i>`}</button>`;
  };
  $('zkGrid').innerHTML =
    ROSTER.map((k) => card(k, null)).join('') + BOSSES.map((b) => card(b.key, b.variant)).join('');
  $('zkGrid').style.setProperty('--cols', 6);
  // 選んだキャラの説明
  const c = CHARACTERS[zukan.k];
  const sp = c.special;
  const V = zukan.v ? CONFIG.variants[zukan.v] : null;
  const r = record.chars?.[zukan.k] || { w: 0, l: 0 };
  const boss = zukan.v && BOSSES.find((b) => b.variant === zukan.v);
  $('zkInfo').innerHTML =
    `<div class="pi"><b>${V ? V.name : ''}${c.name}</b><span class="ty" style="background:${TYPE_COLOR[c.type]}">${c.type}</span>` +
    `${!V ? `<span class="rar r${c.rarity}">${'★'.repeat(c.rarity)}</span>` : ''}${!V && owned(zukan.k) && friendLv(zukan.k) > 1 ? `<span class="lvb">なかよし Lv${friendLv(zukan.k)}</span>` : ''}</div>` +
    `<div class="tl">${boss ? `チャンピオン・タワー ${boss.floor}階の ${boss.mid ? '中ボス' : 'ボス'}${V.desc ? `<small>${V.desc}</small>` : ''}` : c.tagline}</div>` +
    `<div class="st5">${Object.entries(STAT_NAME)
      .map(([s, n]) => `<span>${n} <i>${starText(c.stats[s])}</i></span>`)
      .join('')}</div>` +
    `<div class="gd"><span>とくい：<b>${c.good}</b></span> <span>ひっさつ：<b style="color:${cssColor(sp.color ?? CONFIG.specialKinds[sp.kind].color)}">${sp.name}</b></span></div>` +
    `<div class="sd">${CONFIG.specialKinds[sp.kind].desc}</div>` +
    `<div class="rc">${boss ? 'タワーで たおした！' : r.w + r.l ? `この キャラで 勝ち ${r.w}・負け ${r.l}` : 'まだ しあいに 出ていない'}</div>`;
  // きろくとトロフィー
  const S = trophyStats(record, tower, ROSTER);
  const got = new Set(earnedTrophies(S));
  $('zkStats').innerHTML = [
    ['しあい', `勝ち ${record.wins || 0}・負け ${record.losses || 0}`],
    [
      'タワー',
      `${S.towerTop ? `${S.towerTop}階まで クリア` : 'まだ'}${tower.clears ? `　${icon('cup')}×${tower.clears}` : ''}`,
    ],
    ['サバイバル', survBest() ? `ベスト ${survBest()}人 勝ちぬき` : 'まだ'],
    [
      'トーナメント',
      CUPS.some((c) => cupWins(c.id))
        ? CUPS.filter((c) => cupWins(c.id))
            .map((c) => `${icon(c.icon)}×${cupWins(c.id)}`)
            .join(' ')
        : 'まだ ゆうしょう なし',
    ],
    ['マト当て', record.target ? `${record.target}点` : '—'],
    ['100回ラリー', record.rally ? `${record.rally}回` : '—'],
    ['ひっさつで 取った', `${record.specials || 0}ポイント`],
    ['勝った コート', `${S.courts} / ${Object.keys(COURTS).length}`],
    [
      'コイン',
      `${icon('coin')} ${record.coins || 0}${record.coinsTotal ? `<small>（ぜんぶで ${record.coinsTotal}）</small>` : ''}`,
    ],
  ]
    .map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`)
    .join('');
  paintZukanNews();
  $('zkTrophies').innerHTML = TROPHIES.map(
    (t, i) =>
      `<div class="tr${got.has(t.id) ? ' got' : ''}${zukan.fresh.includes(t.id) ? ' new' : ''}" data-i="${i}"><i>${icon(t.icon)}</i><b>${t.name}</b><small>${got.has(t.id) ? 'ゲット！' : t.hint}</small></div>`,
  ).join('');
  $('zkCount').innerHTML = `${icon('medal')} ${got.size}/${TROPHIES.length}`;
  paintCombos();
  for (const b of document.querySelectorAll('[data-ztab]')) b.classList.toggle('on', b.dataset.ztab === zukan.tab);
  $('zkChars').style.display = zukan.tab === 'chars' ? '' : 'none';
  $('zkCombo').style.display = zukan.tab === 'combo' ? '' : 'none';
  $('zkRec').style.display = zukan.tab === 'rec' ? '' : 'none';
  $('zkNote').style.display = zukan.tab === 'note' ? '' : 'none';
  paintNotes();
}

// 合体ワザのタブ。上のキャラを選ぶと、そのキャラと組む合体ワザが並ぶ。見つけていないものは「？？？」
function paintCombos() {
  const got = new Set(record.combos || []);
  const k = COMBO_WORDS[zukan.k] ? zukan.k : 'yu';
  const sc = (c) => cssHex(specialOf({ info: CHARACTERS[c] }).color);
  $('zkcHead').innerHTML =
    `${icon('puzzle')} 発見 <b>${comboCount(record.combos)}</b> / ${COMBO_TOTAL}<small>相手の ひっさつを ジャストで 返すと、2人の ひっさつが 合体！</small>`;
  $('zkcFaces').innerHTML = ROSTER.filter((c) => COMBO_WORDS[c])
    .map((c) => {
      const all = combosWith(c);
      const n = all.filter((x) => got.has(x.key)).length;
      return `<button class="cf${c === k ? ' on' : ''}${n === all.length ? ' full' : ''}" data-ck="${c}"><img src="${portraits[c]?.face || ''}" alt=""><i>${n}/${all.length}</i></button>`;
    })
    .join('');
  $('zkcList').innerHTML = combosWith(k)
    .map((x) => {
      const on = got.has(x.key);
      return `<div class="cb${on ? ' got' : ''}${zukan.cfresh.includes(x.key) ? ' new' : ''}" data-key="${x.key}" data-p="${x.partner}"${on ? ` style="--ca:${sc(k)};--cb:${sc(x.partner)}"` : ''}><img src="${portraits[x.partner]?.face || ''}" alt=""><b${on && x.name.length >= 10 ? ' class="lg"' : ''}>${on ? x.name : '？？？'}</b></div>`;
    })
    .join('');
}

export function enterZukan(o = {}) {
  if (!canUse(zukan.k)) {
    zukan.k = 'yu';
    zukan.v = null;
  }
  // 開くタブ。メニューのタイルでの指定がなければ、新しいものがあるタブを開く
  if (o.tab) {
    zukan.tab = o.tab;
  } else if (trophyFresh().length) {
    zukan.tab = 'rec';
  } else if (comboFresh().length) {
    zukan.tab = 'combo';
  } else if (noteFresh().length) zukan.tab = 'note';
  if (zukan.tab === 'note') {
    const f = noteFresh();
    if (f.length) zukan.nk = f[0];
  }
  zukanTab(zukan.tab);
}

// タブを切りかえる。「きろく」ではトロフィーの棚、ほかのタブでは台座のキャラを後ろに映す
function zukanTab(tab) {
  zukan.tab = tab;
  if (tab === 'rec') {
    zukan.fresh = trophyFresh();
    markTrophiesSeen();
    showcase.setShelf(trophiesNow(), zukan.fresh);
    preview.stop();
  } else {
    if (tab === 'note') {
      const f = noteFresh();
      if (f.length) zukan.nk = f[0];
      if (notes[zukan.nk] === 1) {
        notes[zukan.nk] = 2;
        saveNotes(notes);
      }
    }
    if (tab === 'combo') {
      zukan.cfresh = comboFresh();
      markCombosSeen();
      if (zukan.v || !COMBO_WORDS[zukan.k]) {
        zukan.v = null;
        if (!COMBO_WORDS[zukan.k]) zukan.k = 'yu';
      }
    }
    preview.start(zukan.k, zukan.v, null); // 色ちがいは使わず、元の色で見せる
  }
  paintZukan();
}

export function initZukanScreen() {
  $('zukan').addEventListener('click', (e) => {
    const t = e.target.closest('[data-ztab]');
    if (t) {
      if (t.dataset.ztab !== zukan.tab) {
        zukanTab(t.dataset.ztab);
        flow.swoop = { dur: 1.1, ease: 'inout' };
      }
      return;
    }
    const nt = e.target.closest('#znList [data-nk]');
    if (nt) {
      // ひみつノート。出会ったページは開き、まだのページは出会い方を知らせる
      const n = NOTES.find((x) => x.key === nt.dataset.nk);
      if (!n) return;
      if (notes[n.key]) {
        openNote(n.key);
        sfx.spx('sparkle', 0.4);
      } else toast(n.where, 'book');
      return;
    }
    const np = e.target.closest('#zkNews .np');
    if (np) {
      openNews(loadNews()[+np.dataset.n]);
      return;
    }
    const tr = e.target.closest('#zkTrophies .tr');
    if (tr) {
      // トロフィー。押したものが棚の中ではねて、取り方が出る。小さい画面の一覧には、取り方が書かれていない
      const t = TROPHIES[+tr.dataset.i];
      showcase.focusShelf(+tr.dataset.i);
      sfx.spx('sparkle', 0.6);
      if (t) toast(`${t.name}：${trophiesNow().includes(t.id) ? 'ゲット！' : t.hint}`, t.icon);
      return;
    }
    // 合体ワザ。顔を押すと、そのキャラが台座に立つ
    const cf = e.target.closest('#zkcFaces [data-ck]');
    if (cf) {
      zukan.k = cf.dataset.ck;
      zukan.v = null;
      preview.show(zukan.k, false, null, null);
      paintZukan();
      return;
    }
    const cw = e.target.closest('#zkcList [data-key]');
    // 見つけたワザは名前と音、まだのワザは出し方を知らせる
    if (cw) {
      const x = combosWith(zukan.k).find((c) => c.key === cw.dataset.key);
      const P = CHARACTERS[cw.dataset.p];
      if (!x) return;
      if ((record.combos || []).includes(x.key)) {
        toast(x.name, 'puzzle');
        comboSfx(specialOf({ info: P }).kind, specialOf({ info: CHARACTERS[zukan.k] }).kind);
      } else toast(`${CHARACTERS[zukan.k].name}で ${P.name}の ひっさつを ジャストで 返そう！`);
      return;
    }
    const b = e.target.closest('#zkGrid [data-k]');
    if (!b) return;
    const k = b.dataset.k;
    const v = b.dataset.v || null;
    if (v) {
      const boss = BOSSES.find((x) => x.variant === v);
      if (!bossMet(boss)) return toast(`タワーの ${boss.floor}階で 会えるよ！`);
    } else if (!canUse(k)) return toast('なかまカプセルで 出るよ！', 'capsule');
    zukan.k = k;
    zukan.v = v;
    preview.show(k, false, v, null);
    paintZukan();
  });
  $('zukan').addEventListener('pointerdown', (e) => {
    if (e.target === $('zukan')) preview.drag = { x: e.clientX, y: e.clientY, s: preview.spin, at: performance.now() };
  });
}
