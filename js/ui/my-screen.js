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
import { $ } from '../dom.js';
import { avatars, me, setChar } from '../game/actors.js';
import { handOf } from '../game/hands.js';
import { NO_MODELS, myLoad, applyMy } from '../game/my-player.js';
import { record, saveRecord, profile, hasMy, canUse } from '../game/profile.js';
import { ROSTER, portraits } from '../game/roster.js';
import { specials } from '../game/scene-setup.js';
import { sel, saveSel } from '../game/selection.js';
import { refreshPicker } from './char-select.js';
import { preview } from './preview.js';
import { screens } from './screen-flow.js';
import { pickOne } from './survival-screen.js';

const MY_PLAYER = CONFIG.my;

// 編集中の内容。def は js/mychar.js の myClean がそろえた形で、変えるたびに record.my へ保存する。
// まだ作っていないときは下書きのままにして、何か変えるか「できた！」を押したときに初めて保存する。
// dirty は、画面をはなれるときに顔写真を撮りなおすか
const myEditor = { tab: 'look', def: null, dirty: false };
// 必殺ショットの名前を、言葉の切れ目でだけ折りかえす（「サンダーシ／ョット」のように切らない）
const breakSpecialName = (n) =>
  n
    .replace(/ /g, '<wbr>')
    .replace(/(ショット|ドライブ|ドロップ|ファイア|ビーム|スマッシュ|トルネード|ボール)$/, '<wbr>$1');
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

// 編集中の内容を、キャラの一覧と台座の 3D に反映する。kind は変えた項目（myChange と同じ）
function myRefresh(kind) {
  const old = kind === 'look' ? [...avatars].filter(([k]) => k.split('.')[1] === MY) : [];
  for (const [k] of old) avatars.delete(k);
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
    const sp = CHARACTERS[MY].special;
    const p = me.char.root.position;
    specials.sparkle(new THREE.Vector3(p.x, p.y + 1, p.z), sp.color ?? CONFIG.specialKinds[sp.kind].color, 22, 2.4);
    sfx.spx('sparkle', 0.5);
  }
  for (const [, c] of old) if (c !== me.char) dropTree(c.root);
}

// 変えた内容を保存して、画面と 3D に反映する。
// kind は 'stats'（強さ）、'from'（必殺ショット）、'cv'（声と登場）、'look'（見た目）、'name'（名前）
function myChange(kind) {
  myEditor.def = myClean(myEditor.def, MY_PLAYER.total);
  record.my = myEditor.def;
  saveRecord();
  myEditor.dirty = true;
  paintMy();
  if (kind !== 'look') return myRefresh(kind);
  // 体とパーツを読んでから着がえる。読んでいるあいだに見た目がまた変わったら、最後のものだけを使う
  const want = JSON.stringify(myEditor.def.look);
  myEditor.want = want;
  myLoad(myEditor.def).then(() => {
    if (myEditor.want === want && screens.current === 'my') myRefresh('look');
  });
}

// 名前とタブと、今のタブの中身を描く
function paintMy() {
  const d = myEditor.def;
  const c = CHARACTERS[MY];
  // 前半と後半の間で折りかえす。使うのは決まった言葉だけなので、エスケープはいらない
  $('myName').innerHTML = c.nameParts.join('<wbr>');
  for (const b of $('myTabs').children) b.classList.toggle('on', b.dataset.mytab === myEditor.tab);
  const face = (k) => `<img src="${portraits[k]?.face || ''}" alt=""${handOf('me', k) === 'L' ? ' class="flip"' : ''}>`;
  let h;
  if (myEditor.tab === 'stats') {
    const left = MY_PLAYER.total - mySum(d.stats);
    h = `<div class="myLeft">のこり <b>${left}</b> ポイント<small>${MY_PLAYER.total}ポイントを 5つに わけよう</small></div>${MY_STATS.map(
      (k) => {
        const [lo] = myRange(k);
        const n = d.stats[k];
        return (
          `<div class="msr"><span class="mn"><b>${MY_STAT_NAME[k]}</b><small>${MY_STAT_HINT[k]}${k === 'curve' ? '（3から）' : ''}</small></span>` +
          `<button class="pm" type="button" data-st="${k}" data-d="-1"${n <= lo ? ' disabled' : ''}>−</button><i class="ms">${'★'.repeat(n)}${'☆'.repeat(5 - n)}</i>` +
          `<button class="pm" type="button" data-st="${k}" data-d="1"${myCanUp(d.stats, k, MY_PLAYER.total) ? '' : ' disabled'}>＋</button></div>`
        );
      },
    ).join(
      '',
    )}<div class="myType">タイプ<span class="ty" style="background:${TYPE_COLOR[c.type]}">${c.type}</span>とくい：<b>${c.good}</b></div>`;
  } else if (myEditor.tab === 'sp') {
    const ks = myChoices(record.owned, profile.unlockAll);
    h =
      `<div class="myH">ひっさつ</div><div class="myGrid sp">${ks
        .map((k) => {
          const s = CHARACTERS[k].special;
          const col = `#${new THREE.Color(s.color ?? CONFIG.specialKinds[s.kind].color).getHexString()}`;
          return `<button class="mch${d.from === k ? ' on' : ''}" type="button" data-from="${k}">${face(k)}<b style="color:${col}">${breakSpecialName(s.name)}</b></button>`;
        })
        .join('')}</div>` +
      `<div class="sd">${CONFIG.specialKinds[CHARACTERS[d.from].special.kind].desc}</div>` +
      `<div class="myH">こえ と 登場</div><div class="myGrid cv">${ks
        .map(
          (k) =>
            `<button class="mch${d.cv === k ? ' on' : ''}" type="button" data-cv="${k}">${face(k)}<b>${CHARACTERS[k].name}</b></button>`,
        )
        .join('')}</div>${
        ks.length < ROSTER.length
          ? `<p class="note">${icon('capsule')} なかまが ふえると、えらべる ひっさつと こえも ふえるよ</p>`
          : ''
      }`;
  } else if (myEditor.tab === 'look') {
    const row = (k, label) =>
      `<div class="myRow"><span class="ml">${label}</span><div class="mopts">${MY_LOOK[k]
        .map((x) => {
          const v = Array.isArray(x) ? x[0] : x;
          const on = d.look[k] === v ? ' on' : '';
          return Array.isArray(x)
            ? `<button class="mo${on}" type="button" data-lk="${k}" data-v="${v}">${x[1]}</button>`
            : `<button class="msw${on}" type="button" data-lk="${k}" data-v="${v}" style="--c:${v}" aria-label="${label}"></button>`;
        })
        .join('')}</div></div>`;
    h = `<button class="pill myDice" type="button" data-mydice="look">${icon('dice')} おまかせ</button>${row(
      'body',
      'からだ',
    )}${row('head', 'あたま')}${row('face', 'かお')}${row('back', 'せなか')}${row('hip', 'こし')}${row(
      'accent',
      'ポイントの 色',
    )}${row('height', 'せの 高さ')}`;
  } else {
    const opts = (i, list) =>
      `<div class="mopts nm">${list
        .map(
          (w, j) =>
            `<button class="mo${d.name[i] === j ? ' on' : ''}" type="button" data-nm="${i}" data-i="${j}">${w}</button>`,
        )
        .join('')}</div>`;
    h =
      `<div class="myNm">${c.name}</div><button class="pill myDice" type="button" data-mydice="name">${icon('dice')} おまかせ</button>` +
      `<div class="myH">まえ</div>${opts(0, MY_NAMES.a)}<div class="myH">うしろ</div>${opts(1, MY_NAMES.b)}`;
  }
  // 同じタブを描きなおすときは、スクロールの位置を保つ
  const keep = myEditor.tab === myEditor.painted ? $('myBody').scrollTop : 0;
  $('myBody').innerHTML = h;
  $('myBody').scrollTop = keep;
  myEditor.painted = myEditor.tab;
}

export function enterMy() {
  myEditor.def = myClean(record.my || myDefault(), MY_PLAYER.total);
  myEditor.dirty = false;
  myEditor.painted = null;
  if (!record.my) {
    myEditor.tab = 'look';
    myEditor.def.name = [Math.floor(Math.random() * MY_NAMES.a.length), Math.floor(Math.random() * MY_NAMES.b.length)];
  }
  applyMy(myEditor.def);
  if (!portraits[MY]) Object.assign(portraits, makePortraits({ only: [MY] }));
  preview.start(MY);
  paintMy();
  // 下書きの体のモデルをまだ読んでいなければ、読んでから着がえる
  if (!CHARACTERS[MY].mixamo && !NO_MODELS) {
    const want = JSON.stringify(myEditor.def.look);
    myEditor.want = want;
    myLoad(myEditor.def).then(() => {
      if (myEditor.want === want && screens.current === 'my') myRefresh('look');
    });
  }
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

export function initMyScreen() {
  $('my').addEventListener('click', (e) => {
    const t = e.target.closest('[data-mytab]');
    if (t) {
      myEditor.tab = t.dataset.mytab;
      paintMy();
      return;
    }
    const d = myEditor.def;
    const st = e.target.closest('[data-st]');
    if (st) {
      const k = st.dataset.st;
      const dd = Number(st.dataset.d);
      const n = d.stats[k] + dd;
      if (dd > 0 ? !myCanUp(d.stats, k, MY_PLAYER.total) : n < myRange(k)[0]) return;
      d.stats[k] = n;
      return myChange('stats');
    }
    const f = e.target.closest('[data-from]');
    if (f) {
      d.from = f.dataset.from;
      return myChange('from');
    }
    const v = e.target.closest('[data-cv]');
    if (v) {
      d.cv = v.dataset.cv;
      return myChange('cv');
    }
    const l = e.target.closest('[data-lk]');
    if (l) {
      const k = l.dataset.lk;
      const x = MY_LOOK[k]?.find((y) => String(Array.isArray(y) ? y[0] : y) === l.dataset.v);
      if (x === undefined) return;
      d.look[k] = Array.isArray(x) ? x[0] : x;
      return myChange('look');
    }
    const nm = e.target.closest('[data-nm]');
    if (nm) {
      d.name[Number(nm.dataset.nm)] = Number(nm.dataset.i);
      return myChange('name');
    }
    const dice = e.target.closest('[data-mydice]');
    if (dice) {
      if (dice.dataset.mydice === 'name') {
        d.name = [Math.floor(Math.random() * MY_NAMES.a.length), Math.floor(Math.random() * MY_NAMES.b.length)];
        return myChange('name');
      }
      // おまかせ。パーツは半分の割合で「なし」にする
      for (const k of Object.keys(d.look)) {
        const L = MY_LOOK[k];
        const x = MY_SLOTS.includes(k) && Math.random() < 0.5 ? L[0] : pickOne(L);
        d.look[k] = Array.isArray(x) ? x[0] : x;
      }
      return myChange('look');
    }
    if (e.target.closest('#myDone')) {
      myEditor.def = myClean(myEditor.def, MY_PLAYER.total);
      record.my = myEditor.def;
      saveRecord();
      myEditor.dirty = true;
      sel.me = MY;
      saveSel();
      screens.go('free');
    }
  });
  // 板のない所をなぞると、台座のキャラが回る（続きは js/ui/preview.js）
  $('my').addEventListener('pointerdown', (e) => {
    if (e.target === $('my')) preview.drag = { x: e.clientX, y: e.clientY, s: preview.spin, at: performance.now() };
  });
}
