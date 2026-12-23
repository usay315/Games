// マイせんしゅを作る画面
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

// つくる 画面：右の 板で つよさ・ひっさつ（＋こえ）・見た目・名前を えらぶ。左の 台座に 3D（見た目を 変える たびに 着がえる）
//   1つ 変える ごとに すぐ 保存（record.my）。まだ つくって いない ときは 下書き（なにか 変えるか「できた！」で はじめて 保存）
//   はなれる とき：顔の 写真を 作りなおす（変えた ときだけ）。「できた！」→ フリーたいせんの キャラ選び（マイせんしゅを えらんだ まま）
const myEditor = { tab: 'look', def: null, dirty: false };
// ひっさつの 名前は、ことばの さかい目でだけ 行を かえる（「サンダーシ／ョット」に しない）
const breakSpecialName = (n) =>
  n
    .replace(/ /g, '<wbr>')
    .replace(/(ショット|ドライブ|ドロップ|ファイア|ビーム|スマッシュ|トルネード|ボール)$/, '<wbr>$1');
// 古い 3D を すてる（見た目を 変えた とき。いまの 台座の キャラは のこす）。形と 色の 材質だけ（ラケットの 形などは 使いまわし なので、また のせなおされる）
//   顔の 絵（map）と 骨の 絵（skeleton.boneTexture）は 1人ずつ 作る ので いっしょに すてる（gradientMap は みんなで 使う ので のこす）
function dropTree(root) {
  root.traverse((o) => {
    o.geometry?.dispose?.();
    if (o.isSkinnedMesh) o.skeleton?.dispose();
    for (const m of [].concat(o.material || []))
      if (m?.isMeshToonMaterial) {
        m.map?.dispose();
        m.dispose();
      }
  });
}

function myRefresh(kind) {
  const old = kind === 'look' ? [...avatars].filter(([k]) => k.split('.')[1] === MY) : [];
  for (const [k] of old) avatars.delete(k);
  applyMy(myEditor.def);
  if (kind === 'look') preview.show(MY, true);
  else if (kind === 'cv')
    preview.show(MY, false); // 登場と 声を 見せる
  else if (me.key === MY) {
    me.info = CHARACTERS[MY];
    me.name = me.info.name;
  }
  if (kind === 'from') {
    const sp = CHARACTERS[MY].special,
      p = me.char.root.position;
    specials.sparkle(new THREE.Vector3(p.x, p.y + 1, p.z), sp.color ?? CONFIG.specialKinds[sp.kind].color, 22, 2.4);
    sfx.spx('sparkle', 0.5);
  }
  for (const [, c] of old) if (c !== me.char) dropTree(c.root);
}

function myChange(kind) {
  myEditor.def = myClean(myEditor.def, MY_PLAYER.total);
  record.my = myEditor.def;
  saveRecord();
  myEditor.dirty = true;
  paintMy();
  if (kind !== 'look') return myRefresh(kind);
  // 見た目：えらんだ 体・パーツを 読んでから 着がえる（さいごに えらんだ ものだけ）
  const want = JSON.stringify(myEditor.def.look);
  myEditor.want = want;
  myLoad(myEditor.def).then(() => {
    if (myEditor.want === want && screens.current === 'my') myRefresh('look');
  });
}

function paintMy() {
  const d = myEditor.def,
    c = CHARACTERS[MY];
  $('myName').innerHTML = c.nameParts.join('<wbr>'); // ことばの 切れ目で おりかえす（ことばは 決まった 表から。字は 打たない）
  for (const b of $('myTabs').children) b.classList.toggle('on', b.dataset.mytab === myEditor.tab);
  const face = (k) => `<img src="${portraits[k]?.face || ''}" alt=""${handOf('me', k) === 'L' ? ' class="flip"' : ''}>`;
  let h;
  if (myEditor.tab === 'stats') {
    const left = MY_PLAYER.total - mySum(d.stats);
    h =
      `<div class="myLeft">のこり <b>${left}</b> ポイント<small>${MY_PLAYER.total}ポイントを 5つに わけよう</small></div>` +
      MY_STATS.map((k) => {
        const [lo] = myRange(k),
          n = d.stats[k];
        return (
          `<div class="msr"><span class="mn"><b>${MY_STAT_NAME[k]}</b><small>${MY_STAT_HINT[k]}${k === 'curve' ? '（3から）' : ''}</small></span>` +
          `<button class="pm" type="button" data-st="${k}" data-d="-1"${n <= lo ? ' disabled' : ''}>−</button><i class="ms">${'★'.repeat(n)}${'☆'.repeat(5 - n)}</i>` +
          `<button class="pm" type="button" data-st="${k}" data-d="1"${myCanUp(d.stats, k, MY_PLAYER.total) ? '' : ' disabled'}>＋</button></div>`
        );
      }).join('') +
      `<div class="myType">タイプ<span class="ty" style="background:${TYPE_COLOR[c.type]}">${c.type}</span>とくい：<b>${c.good}</b></div>`;
  } else if (myEditor.tab === 'sp') {
    const ks = myChoices(record.owned, profile.unlockAll);
    h =
      '<div class="myH">ひっさつ</div><div class="myGrid sp">' +
      ks
        .map((k) => {
          const s = CHARACTERS[k].special,
            col = '#' + new THREE.Color(s.color ?? CONFIG.specialKinds[s.kind].color).getHexString();
          return `<button class="mch${d.from === k ? ' on' : ''}" type="button" data-from="${k}">${face(k)}<b style="color:${col}">${breakSpecialName(s.name)}</b></button>`;
        })
        .join('') +
      '</div>' +
      `<div class="sd">${CONFIG.specialKinds[CHARACTERS[d.from].special.kind].desc}</div>` +
      '<div class="myH">こえ と 登場</div><div class="myGrid cv">' +
      ks
        .map(
          (k) =>
            `<button class="mch${d.cv === k ? ' on' : ''}" type="button" data-cv="${k}">${face(k)}<b>${CHARACTERS[k].name}</b></button>`,
        )
        .join('') +
      '</div>' +
      (ks.length < ROSTER.length
        ? `<p class="note">${icon('capsule')} なかまが ふえると、えらべる ひっさつと こえも ふえるよ</p>`
        : '');
  } else if (myEditor.tab === 'look') {
    const row = (k, label) =>
      `<div class="myRow"><span class="ml">${label}</span><div class="mopts">` +
      MY_LOOK[k]
        .map((x) => {
          const v = Array.isArray(x) ? x[0] : x,
            on = d.look[k] === v ? ' on' : '';
          return Array.isArray(x)
            ? `<button class="mo${on}" type="button" data-lk="${k}" data-v="${v}">${x[1]}</button>`
            : `<button class="msw${on}" type="button" data-lk="${k}" data-v="${v}" style="--c:${v}" aria-label="${label}"></button>`;
        })
        .join('') +
      '</div></div>';
    h =
      `<button class="pill myDice" type="button" data-mydice="look">${icon('dice')} おまかせ</button>` +
      row('body', 'からだ') +
      row('head', 'あたま') +
      row('face', 'かお') +
      row('back', 'せなか') +
      row('hip', 'こし') +
      row('accent', 'ポイントの 色') +
      row('height', 'せの 高さ');
  } else {
    const opts = (i, list) =>
      '<div class="mopts nm">' +
      list
        .map(
          (w, j) =>
            `<button class="mo${d.name[i] === j ? ' on' : ''}" type="button" data-nm="${i}" data-i="${j}">${w}</button>`,
        )
        .join('') +
      '</div>';
    h =
      `<div class="myNm">${c.name}</div><button class="pill myDice" type="button" data-mydice="name">${icon('dice')} おまかせ</button>` +
      `<div class="myH">まえ</div>${opts(0, MY_NAMES.a)}<div class="myH">うしろ</div>${opts(1, MY_NAMES.b)}`;
  }
  const keep = myEditor.tab === myEditor.painted ? $('myBody').scrollTop : 0; // 同じ タブの なかで おした：スクロールの 場所を そのまま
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
  applyMy(myEditor.def); // まだ つくって いない ときは 下書き（保存は まだ）
  if (!portraits[MY]) Object.assign(portraits, makePortraits({ only: [MY] }));
  preview.start(MY);
  paintMy();
  // 下書きの 体（いつもの いなずま）が まだ 読めて いない とき：読んでから 着がえる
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
  if (!record.my)
    applyMy(null); // なにも 変えずに もどった：つくらない
  else if (myEditor.dirty) Object.assign(portraits, makePortraits({ only: [MY] })); // 顔の 写真を 新しく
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
      const k = st.dataset.st,
        dd = Number(st.dataset.d),
        n = d.stats[k] + dd;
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
      const k = l.dataset.lk,
        x = MY_LOOK[k]?.find((y) => String(Array.isArray(y) ? y[0] : y) === l.dataset.v);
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
      // おまかせ：体・色・せは どれか、パーツは 半分くらい「なし」
      for (const k of Object.keys(d.look)) {
        const L = MY_LOOK[k],
          x = MY_SLOTS.includes(k) && Math.random() < 0.5 ? L[0] : pickOne(L);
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
  $('my').addEventListener('pointerdown', (e) => {
    if (e.target === $('my')) preview.drag = { x: e.clientX, y: e.clientY, s: preview.spin, at: performance.now() };
  });
}
