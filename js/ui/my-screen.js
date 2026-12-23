// マイせんしゅを作る画面。強さ、必殺ショット、声、見た目、名前を選び、左の台座の 3D に反映する
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { CHARACTERS, TYPE_COLOR } from '../characters.js';
import { makePortraits } from '../portraits.js';
import { sfx } from '../sound.js';
import { icon } from '../icons.js';
import {
  MY,
  MY_STATS,
  MY_STAT_NAME,
  MY_STAT_HINT,
  MY_LOOK,
  MY_SLOTS,
  MY_NAMES,
  myRange,
  mySum,
  myCanUp,
  myClean,
  myDefault,
  myChoices,
} from '../mychar.js';
import { pick, cssColor } from '../util.js';
import { $ } from '../dom.js';
import { avatars, me, setChar } from '../game/actors.js';
import { NO_MODELS, myLoad, applyMy } from '../game/my-player.js';
import { record, saveRecord, profile, hasMy, canUse } from '../game/profile.js';
import { ROSTER, portraits } from '../game/roster.js';
import { specials } from '../game/scene-setup.js';
import { sel, saveSel } from '../game/selection.js';
import { faceImg, flipIfLefty, refreshPicker } from './char-select.js';
import { preview, dragToSpin } from './preview.js';
import { screens } from './screen-flow.js';

const MY_PLAYER = CONFIG.my;

// 編集中の内容。def は js/mychar.js の myClean がそろえた形で、変えるたびに record.my へ保存する。
// まだ作っていないときは下書きのままにして、何か変えるか「できた！」を押したときに初めて保存する。
// dirty は、画面をはなれるときに顔写真を撮りなおすか。painted は、今描いてあるタブ。
// loadingLook は、読みこみ中の見た目（def.look の JSON）
const myEditor = { tab: 'look', def: null, dirty: false, painted: null, loadingLook: null };
// 必殺ショットの名前を、言葉の切れ目でだけ折りかえす（「サンダーシ／ョット」のように切らない）
const breakSpecialName = (n) =>
  n
    .replace(/ /g, '<wbr>')
    .replace(/(ショット|ドライブ|ドロップ|ファイア|ビーム|スマッシュ|トルネード|ボール)$/, '<wbr>$1');
const specialColor = (special) => special.color ?? CONFIG.specialKinds[special.kind].color;

// 使わなくなった 3D を GPU のメモリから消す。ラケットなど共用の形も消すが、次に描くときに自動で送りなおされる。
// 顔の絵（map）と骨の行列のテクスチャ（skeleton）は1人ずつ作るので消す。gradientMap は全員で使うので残す
function dropTree(root) {
  root.traverse((o) => {
    o.geometry?.dispose?.();
    if (o.isSkinnedMesh) o.skeleton?.dispose();
    for (const m of [].concat(o.material || [])) {
      if (m?.isMeshToonMaterial) {
        m.map?.dispose();
        m.dispose();
      }
    }
  });
}

// マイせんしゅの作りおきの 3D を avatars から外して返す。次に表示するときに、今の見た目で作りなおされる
function takeMyAvatars() {
  const old = [...avatars].filter(([k]) => k.split('.')[1] === MY);
  for (const [k] of old) avatars.delete(k);
  return old.map(([, char]) => char);
}

// 編集中の内容を、キャラの一覧と台座の 3D に反映する。kind は変えた項目（myChange と同じ）
function myRefresh(kind) {
  const old = kind === 'look' ? takeMyAvatars() : [];
  applyMy(myEditor.def);
  if (kind === 'look') preview.show(MY, true);
  else if (kind === 'cv') {
    // 登場の動きと声を見せる
    preview.show(MY, false);
  } else if (me.key === MY) {
    me.info = CHARACTERS[MY];
    me.name = me.info.name;
  }
  if (kind === 'from') {
    // 選んだ必殺ショットの色で光らせる
    const p = me.char.root.position;
    specials.sparkle(new THREE.Vector3(p.x, p.y + 1, p.z), specialColor(CHARACTERS[MY].special), 22, 2.4);
    sfx.spx('sparkle', 0.5);
  }
  for (const c of old) if (c !== me.char) dropTree(c.root);
}

// 変えた内容を保存して、画面と 3D に反映する。
// kind は 'stats'（強さ）、'from'（必殺ショット）、'cv'（声と登場）、'look'（見た目）、'name'（名前）
function myChange(kind) {
  myEditor.def = myClean(myEditor.def, MY_PLAYER.total);
  record.my = myEditor.def;
  saveRecord();
  myEditor.dirty = true;
  if (kind === 'look') changeClothes();
  else myRefresh(kind);
  // 名前とタイプは一覧（CHARACTERS）から読むので、反映してから描く
  paintMy();
}

// 体とパーツを読んでから着がえる。読んでいるあいだに見た目がまた変わったら、最後のものだけを使う
function changeClothes() {
  const look = JSON.stringify(myEditor.def.look);
  myEditor.loadingLook = look;
  myLoad(myEditor.def).then(() => {
    if (myEditor.loadingLook !== look) return;
    if (screens.current === 'my') myRefresh('look');
    else applyLateLook();
  });
}

// 読みこみが終わる前に画面を出ていたときの反映。顔写真も撮りなおす。
// 台座に立っていればすぐ着がえ、試合中なら次に表示するときから変わる
function applyLateLook() {
  if (!record.my) return;
  const old = takeMyAvatars();
  applyMy();
  Object.assign(portraits, makePortraits({ only: [MY] }));
  if (preview.on && me.key === MY) preview.show(MY, true);
  for (const c of old) if (c !== me.char) dropTree(c.root);
  refreshPicker();
}

// 名前とタブと、今のタブの中身を描く
function paintMy() {
  // 前半と後半の間で折りかえす。使うのは決まった言葉だけなので、エスケープはいらない
  $('myName').innerHTML = CHARACTERS[MY].nameParts.join('<wbr>');
  for (const b of $('myTabs').children) b.classList.toggle('on', b.dataset.mytab === myEditor.tab);
  const html = { stats: statsHtml, sp: specialHtml, look: lookHtml, name: nameHtml }[myEditor.tab]();
  // 同じタブを描きなおすときは、スクロールの位置を保つ
  const keep = myEditor.tab === myEditor.painted ? $('myBody').scrollTop : 0;
  $('myBody').innerHTML = html;
  $('myBody').scrollTop = keep;
  myEditor.painted = myEditor.tab;
}

const diceButton = (kind) =>
  `<button class="pill myDice" type="button" data-mydice="${kind}">${icon('dice')} おまかせ</button>`;

// 「つよさ」のタブ。ポイントを5つの強さに分ける
function statsHtml() {
  const { stats } = myEditor.def;
  const c = CHARACTERS[MY];
  const rows = MY_STATS.map((k) => {
    const [min] = myRange(k);
    const n = stats[k];
    return (
      `<div class="msr"><span class="mn"><b>${MY_STAT_NAME[k]}</b><small>${MY_STAT_HINT[k]}${k === 'curve' ? '（3から）' : ''}</small></span>` +
      `<button class="pm" type="button" data-st="${k}" data-d="-1"${n <= min ? ' disabled' : ''}>−</button><i class="ms">${'★'.repeat(n)}${'☆'.repeat(5 - n)}</i>` +
      `<button class="pm" type="button" data-st="${k}" data-d="1"${myCanUp(stats, k, MY_PLAYER.total) ? '' : ' disabled'}>＋</button></div>`
    );
  });
  return (
    `<div class="myLeft">のこり <b>${MY_PLAYER.total - mySum(stats)}</b> ポイント<small>${MY_PLAYER.total}ポイントを 5つに わけよう</small></div>${rows.join('')}` +
    `<div class="myType">タイプ<span class="ty" style="background:${TYPE_COLOR[c.type]}">${c.type}</span>とくい：<b>${c.good}</b></div>`
  );
}

// 必殺ショットと、声と登場のタブ。なかまのキャラのものから選ぶ
function specialHtml() {
  const { from, cv } = myEditor.def;
  const keys = myChoices(record.owned, profile.unlockAll);
  const face = (k) => faceImg(k, flipIfLefty('me', k));
  const specialCards = keys.map((k) => {
    const { special } = CHARACTERS[k];
    return `<button class="mch${from === k ? ' on' : ''}" type="button" data-from="${k}">${face(k)}<b style="color:${cssColor(specialColor(special))}">${breakSpecialName(special.name)}</b></button>`;
  });
  const voiceCards = keys.map(
    (k) =>
      `<button class="mch${cv === k ? ' on' : ''}" type="button" data-cv="${k}">${face(k)}<b>${CHARACTERS[k].name}</b></button>`,
  );
  const note =
    keys.length < ROSTER.length
      ? `<p class="note">${icon('capsule')} なかまが ふえると、えらべる ひっさつと 声も ふえるよ</p>`
      : '';
  return (
    `<div class="myH">ひっさつ</div><div class="myGrid sp">${specialCards.join('')}</div>` +
    `<div class="sd">${CONFIG.specialKinds[CHARACTERS[from].special.kind].desc}</div>` +
    `<div class="myH">声と 登場</div><div class="myGrid cv">${voiceCards.join('')}</div>${note}`
  );
}

const LOOK_LABEL = {
  body: 'からだ',
  head: 'あたま',
  face: 'かお',
  back: 'せなか',
  hip: 'こし',
  accent: 'ポイントの 色',
  height: 'せの 高さ',
};
// MY_LOOK の選択肢の値。[値, 名前] の組か、色の値だけ
const lookValue = (option) => (Array.isArray(option) ? option[0] : option);

// 見た目のタブ。名前のある選択肢は文字のボタン、色は丸いボタンにする
function lookHtml() {
  const { look } = myEditor.def;
  const rows = Object.entries(LOOK_LABEL).map(([k, label]) => {
    const options = MY_LOOK[k].map((option) => {
      const v = lookValue(option);
      const on = look[k] === v ? ' on' : '';
      return Array.isArray(option)
        ? `<button class="mo${on}" type="button" data-lk="${k}" data-v="${v}">${option[1]}</button>`
        : `<button class="msw${on}" type="button" data-lk="${k}" data-v="${v}" style="--c:${v}" aria-label="${label}"></button>`;
    });
    return `<div class="myRow"><span class="ml">${label}</span><div class="mopts">${options.join('')}</div></div>`;
  });
  return diceButton('look') + rows.join('');
}

// 名前のタブ。前半と後半の言葉を1つずつ選ぶ
function nameHtml() {
  const { name } = myEditor.def;
  const options = (i, words) =>
    `<div class="mopts nm">${words
      .map(
        (word, j) =>
          `<button class="mo${name[i] === j ? ' on' : ''}" type="button" data-nm="${i}" data-i="${j}">${word}</button>`,
      )
      .join('')}</div>`;
  return (
    `<div class="myNm">${CHARACTERS[MY].name}</div>${diceButton('name')}` +
    `<div class="myH">前</div>${options(0, MY_NAMES.a)}<div class="myH">後ろ</div>${options(1, MY_NAMES.b)}`
  );
}

const randomName = () => [Math.floor(Math.random() * MY_NAMES.a.length), Math.floor(Math.random() * MY_NAMES.b.length)];

export function enterMy() {
  myEditor.def = myClean(record.my || myDefault(), MY_PLAYER.total);
  myEditor.dirty = false;
  myEditor.painted = null;
  if (!record.my) {
    myEditor.tab = 'look';
    myEditor.def.name = randomName();
  }
  applyMy(myEditor.def);
  if (!portraits[MY]) Object.assign(portraits, makePortraits({ only: [MY] }));
  preview.start(MY);
  paintMy();
  // 下書きの体のモデルをまだ読んでいなければ、読んでから着がえる
  if (!CHARACTERS[MY].mixamo && !NO_MODELS) changeClothes();
}

export function exitMy() {
  preview.stop();
  // 下書きのまま何も変えずにもどったら、作らなかったことにする。変えていれば、顔写真を撮りなおす
  if (!record.my) {
    applyMy(null);
  } else if (myEditor.dirty) Object.assign(portraits, makePortraits({ only: [MY] }));
  if (!hasMy()) {
    delete portraits[MY];
    if (me.key === MY) setChar(me, canUse(sel.me) ? sel.me : 'yu');
  } else if (me.key === MY && sel.me !== MY) setChar(me, sel.me);
  refreshPicker();
}

// 強さを1つ上げ下げする。できないときは何もしない
function changeStat(k, delta) {
  const { stats } = myEditor.def;
  const ok = delta > 0 ? myCanUp(stats, k, MY_PLAYER.total) : stats[k] + delta >= myRange(k)[0];
  if (!ok) return;
  stats[k] += delta;
  myChange('stats');
}

// 見た目を1か所変える。text はボタンの data-v で、値を文字列にしたもの
function changeLook(k, text) {
  const option = MY_LOOK[k]?.find((x) => String(lookValue(x)) === text);
  if (option === undefined) return;
  myEditor.def.look[k] = lookValue(option);
  myChange('look');
}

// 見た目のおまかせ。パーツは半分の割合で「なし」にする
function randomizeLook() {
  const { look } = myEditor.def;
  for (const k of Object.keys(look)) {
    const options = MY_LOOK[k];
    look[k] = lookValue(MY_SLOTS.includes(k) && Math.random() < 0.5 ? options[0] : pick(options));
  }
  myChange('look');
}

// 「できた！」。保存して、そのままフリー対戦で使えるようにする
function finishMy() {
  myEditor.def = myClean(myEditor.def, MY_PLAYER.total);
  record.my = myEditor.def;
  saveRecord();
  myEditor.dirty = true;
  sel.me = MY;
  saveSel();
  screens.go('free');
}

function onMyClick(e) {
  if (e.target.closest('#myDone')) {
    finishMy();
    return;
  }
  const button = e.target.closest('[data-mytab],[data-st],[data-from],[data-cv],[data-lk],[data-nm],[data-mydice]');
  if (!button) return;
  const data = button.dataset;
  const { def } = myEditor;
  if (data.mytab) {
    myEditor.tab = data.mytab;
    paintMy();
  } else if (data.st) changeStat(data.st, Number(data.d));
  else if (data.from) {
    def.from = data.from;
    myChange('from');
  } else if (data.cv) {
    def.cv = data.cv;
    myChange('cv');
  } else if (data.lk) changeLook(data.lk, data.v);
  else if (data.nm) {
    def.name[Number(data.nm)] = Number(data.i);
    myChange('name');
  } else if (data.mydice === 'look') randomizeLook();
  else {
    def.name = randomName();
    myChange('name');
  }
}

export function initMyScreen() {
  $('my').addEventListener('click', onMyClick);
  // 板のない所をなぞると、台座のキャラが回る
  dragToSpin($('my'));
}
