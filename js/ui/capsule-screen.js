// なかまカプセルの画面。くじの中身は js/capsule.js、マシンの 3D は js/machine.js にある
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { HALF_L } from '../ball.js';
import { CHARACTERS, TYPE_COLOR } from '../characters.js';
import { initSound, sfx } from '../sound.js';
import { icon } from '../icons.js';
import {
  capsuleDraw,
  capsuleMulti,
  capsuleSpecial,
  capsuleDone,
  capsuleAll,
  specialDone,
  skinLeft,
  skinSet,
  tkSplit,
  tkCount,
} from '../capsule.js';
import { GEAR_SLOTS, gearIds, gearDef, gearSplit, gearGive, gearLeft } from '../gears.js';
import { escapeHtml } from '../util.js';
import { $, TOUCH } from '../dom.js';
import { me, setChar } from '../game/actors.js';
import { freeRegion } from '../game/camera.js';
import { skinFor, record, saveRecord, owned, canUse, friendLv } from '../game/profile.js';
import { ROSTER } from '../game/roster.js';
import { camera, fx, specials, entrance, showcase, machine } from '../game/scene-setup.js';
import { sel, saveSel } from '../game/selection.js';
import { G } from '../game/state.js';
import { faceImg, skinClass, lvTag } from './char-select.js';
import { countUp } from './coins-view.js';
import { gearCssColor, gearIcon } from './gear-popup.js';
import { toast } from './hud.js';
import { ticketName, ticketFace } from './me-picker.js';
import { navi } from './navigator.js';
import { meetNote } from './notes-view.js';
import { preview, overChar, bubble } from './preview.js';
import { screens, clearCourt } from './screen-flow.js';
import { STAT_NAME } from './zukan-screen.js';

const CAPSULE = CONFIG.capsule;

// 画面の状態。phase は次の順に進む
//   ready  まわせる
//   crank  ハンドルが回っている
//   roll   カプセルが転がり出ている
//   wait   台座の上で、開けるのを待っている
//   open   カプセルが開いている（1回とスペシャル）
//   mopen  10個を順に開けている（10回まとめて）
//   show   出たキャラと結果を見せている
// kind は、1回が 'one'、10回まとめてが 'multi'、スペシャルカプセルが 'special'。
// コインの支払いと結果の保存は、くじを引いた時点で済ませる。結果を見る前に画面をはなれたら（shown が false）、
// 次に来たとき、コインを取らずに同じ結果を出しなおす
export const cap = {
  on: false,
  phase: 'ready',
  kind: 'one',
  // くじの結果（js/capsule.js の戻り値）。10回まとめてなら { multi, list, tier, refund }
  res: null,
  shown: true,
  // ハンドル。spun は指でなぞった長さ（px）、angle は今の角度、startAngle は回りはじめの角度、turns は回る数。
  // t と crankT は、回りはじめてからの秒数と、回りおわるまでの秒数。tick は、音を鳴らした目盛りの番号
  spun: 0,
  angle: 0,
  startAngle: 0,
  turns: 1,
  t: 0,
  crankT: 0,
  tick: 0,
  // 台座のキャラを隠しているか
  hide: false,
  // near が true のあいだ、カメラが台座に寄る。focus は寄った割合（0〜1）
  near: false,
  focus: 0,
  drag: null,
  // なかよしレベルのオーラの粒を次に出すまでの秒数（js/game/render.js で使う）
  aura: 0,
  // 画面に出しているコインの枚数
  coins: null,
  // 値段を確かめる窓で聞いている kind。窓を出していなければ null
  ask: null,
  // 10回まとめて。opened は開けた数、fast は早く開けるか、pick は台座に出しているキャラのカードの番号
  opened: 0,
  fast: false,
  pick: 0,
};
const capCost = (kind) => ({ one: CAPSULE.cost, multi: CAPSULE.multi.cost, special: CAPSULE.special.cost })[kind];
// まだ出る物が残っているか
const capLeft = (kind = 'one') =>
  kind === 'special' ? !specialDone(record, CAPSULE) : !capsuleDone(record, CAPSULE, gearLeft(record));
export const capCanPull = (kind = 'one') => capLeft(kind) && (record.coins || 0) >= capCost(kind);
// まわしはじめてから、結果が出るまでのあいだか
const capBusy = () => cap.phase !== 'ready' && cap.phase !== 'show';
function capHideMe(h) {
  cap.hide = h;
  me.char.root.visible = !h;
}

// 画面の文字とボタンを、今の状態に合わせて描きなおす
function paintCapsule() {
  paintCoinCount();
  $('capRates').innerHTML =
    `出やすさ ${[1, 2, 3].map((t) => `<span class="r r${t}"><i>${'★'.repeat(t)}</i> ${CAPSULE.rates[t]}%</span>`).join('')}`;
  // 記録にはもう結果が入っている。先に描くと、カプセルを開ける前に何が出たかわかってしまう
  if (!capBusy()) {
    paintFaces();
    paintOwnedCounts();
    paintStamps();
  }
  paintPullButton();
  paintMoreButtons();
  paintRun();
}

// コインの枚数。払ったときに数え下げる途中（countUp）で描きなおさないように、枚数が変わったときだけ描く
function paintCoinCount() {
  const coins = record.coins || 0;
  if (cap.coins === coins) return;
  cap.coins = coins;
  $('capCoins').innerHTML = `${icon('coin')}<b>${coins}</b>`;
}

// 全員の顔。なかまでないキャラは影にし、結果を見せているあいだは、出たキャラに印を付ける
function paintFaces() {
  $('capFaces').innerHTML = ROSTER.map((k) => {
    const c = CHARACTERS[k];
    const on = owned(k);
    const isResult = cap.res?.key === k && cap.phase === 'show';
    return `<div class="chr${on ? '' : ' lock'}${isResult ? ' on' : ''}">${faceImg(k, on ? skinClass(k) : '')}<div class="nm">${on ? c.name : '？？？'}</div><i class="rar r${c.rarity}">${'★'.repeat(c.rarity)}</i>${on ? lvTag(k) : ''}</div>`;
  }).join('');
}

// 持っている数。へんしんチケット、とくべつなギア、色ちがい
function paintOwnedCounts() {
  const tickets = tkCount(record);
  const gearAll = GEAR_SLOTS.flatMap((s) => gearIds(s).filter((id) => gearDef(s, id).capsule)).length;
  const gearHave = gearAll - gearLeft(record).length;
  const skinAll = CAPSULE.special.skins.length * ROSTER.length;
  const skinHave = skinAll - skinLeft(record, CAPSULE).length;
  const note = tickets
    ? 'チケットは タワー・トーナメント・サバイバルで「自分の キャラ」の 終わりから 使える'
    : 'チケット・ギアは カプセルの おまけで ときどき 出る（★★★なら チケットは かならず）';
  $('capTk').innerHTML =
    `<span class="it">${icon('ticket')} へんしんチケット <b>${tickets}</b>まい</span><span class="it">${icon('racket')} とくべつな ギア <b>${gearHave}</b>/${gearAll}</span><span class="it">${icon('party')} いろちがい <b>${skinHave}</b>/${skinAll}</span><small>${note}</small>`;
}

// スタンプ。全員そろったあとは使わないので、代わりになかよしレベルの説明を出す
function paintStamps() {
  if (capsuleAll(record)) {
    $('capStamps').innerHTML =
      `<small>${icon('party')} みんな そろった！ 同じ なかまが 出ると なかよし Lv が 上がるよ</small>`;
    return;
  }
  const need = CAPSULE.stamp.need;
  const have = Math.min(need, record.stamps || 0);
  const note =
    have >= need
      ? '次は かならず 新しい なかま！'
      : `新しい なかまが 出なかったら 1こ。${need}こで 次は かならず 新しい なかま`;
  $('capStamps').innerHTML =
    `スタンプ <span class="st">${Array.from({ length: need }, (_, i) => `<i class="${i < have ? 'on' : ''}"></i>`).join('')}</span><small>${note}</small>`;
}

// まわすボタン。カプセルが台座に乗ったあとは、開けるボタンになる
function paintPullButton() {
  const { label, hint = '', disabled = false } = pullButtonState();
  const button = $('capGo');
  button.classList.toggle('open', cap.phase === 'wait');
  button.disabled = disabled;
  button.innerHTML = label;
  $('capHint').textContent = hint;
}

function pullButtonState() {
  if (cap.phase === 'wait') {
    return {
      label: cap.kind === 'multi' ? '全部 あける！' : 'あける！',
      hint: 'カプセルを タップしても あくよ',
    };
  }
  if (cap.phase === 'mopen') {
    return { label: '早く あける', hint: `${cap.opened}/${cap.res.list.length} こ あけたよ`, disabled: cap.fast };
  }
  if (capBusy()) return { label: '出て くるよ…', disabled: true };
  if (!capLeft()) {
    return {
      label: 'コンプリート！',
      hint: 'みんな そろって なかよし Lv5、とくべつな ギアも 全部！',
      disabled: true,
    };
  }
  const short = CAPSULE.cost - (record.coins || 0);
  if (short > 0) {
    return { label: `${icon('coin')} あと ${short}`, hint: 'しあいや 練習で コインを ためよう', disabled: true };
  }
  return {
    label: `${icon('coin')} ${CAPSULE.cost}で 1回 まわす`,
    hint: `マシンの ハンドルを ${TOUCH ? '指' : 'マウス'}で ぐるっと なぞっても まわせるよ`,
  };
}

// 「10回 まとめて」と「スペシャル」のボタン
function paintMoreButtons() {
  paintMoreButton('capMulti', 'multi', '10回 まとめて', `10回めは ★★ いじょう 100%`);
  paintMoreButton(
    'capSp',
    'special',
    'スペシャル',
    skinLeft(record, CAPSULE).length ? '★★★ 100%＋いろちがい' : '★★★ 100%（いろちがい コンプリート）',
  );
  $('capMore').hidden = capBusy();
}

// コインが足りないときは、足りない枚数を出す
function paintMoreButton(id, kind, title, note) {
  const button = $(id);
  const short = capCost(kind) - (record.coins || 0);
  const left = capLeft(kind);
  const price = `${icon('coin')}${short > 0 ? `あと ${short}` : capCost(kind)}`;
  button.disabled = capBusy() || !left || short > 0;
  button.innerHTML = `<b>${title}</b><span>${left ? price : 'コンプリート！'}</span><small>${note}</small>`;
}

// 10回まとめてで、開けている途中の10個の並び。開けた分はキャラの顔、まだの分はレア度の色にする
function paintRun() {
  const el = $('capRun');
  const r = cap.res;
  const on = !!r?.multi && ['roll', 'wait', 'mopen'].includes(cap.phase);
  el.hidden = !on;
  if (!on) return;
  el.innerHTML = r.list
    .map(
      (d, i) =>
        `<i class="t${d.tier}${i < cap.opened ? ` k-${d.kind}` : ' q'}" style="--tc:${CAPSULE.tier[d.tier].top}">${i < cap.opened ? faceImg(d.key) : ''}</i>`,
    )
    .join('');
}

// 戻ってきたコインと、おまけのギアを受け取る。チケットと色ちがいは、くじを引いたときに js/capsule.js が足している
function capGive(d) {
  if (d.refund) record.coins += d.refund;
  if (d.gear) {
    const g = gearSplit(d.gear);
    gearGive(record, g.slot, g.id);
  }
}

// まわせるか。コインが足りないときは、いる枚数を知らせる
function checkCanPull(kind) {
  if (capBusy()) return false;
  if (capCanPull(kind)) return true;
  if (capLeft(kind)) toast(`コインが ${capCost(kind)} いるよ`, 'coin');
  return false;
}

// 値段の高いくじは、まわす前に確かめる窓を出す。まわせないときは窓を出さずに false を返す
export function capAsk(kind) {
  if (!checkCanPull(kind)) return false;
  cap.ask = kind;
  $('capAskQ').innerHTML = `${icon('coin')} ${capCost(kind)}コイン 使うよ。いい？`;
  $('capAskN').textContent =
    kind === 'multi'
      ? '10回 まわすよ。10回めは かならず ★★ いじょう'
      : '★★★ の なかまが かならず 出るよ。いろちがい（キャラの 色）も 1つ';
  $('capsule').classList.add('ask');
  return true;
}

export function capAskEnd(yes) {
  const kind = cap.ask;
  cap.ask = null;
  $('capsule').classList.remove('ask');
  if (yes && kind) capPull(kind);
}

// くじを引いて、出た物を記録に加える。戻り値は cap.res に入れる結果
function drawCapsule(kind) {
  if (kind === 'multi') {
    const list = capsuleMulti(record, CAPSULE, Math.random, gearLeft(record));
    for (const d of list) capGive(d);
    return {
      multi: true,
      list,
      tier: Math.max(...list.map((d) => d.tier)),
      refund: list.reduce((n, d) => n + (d.refund || 0), 0),
    };
  }
  const draw = kind === 'special' ? capsuleSpecial : capsuleDraw;
  const r = draw(record, CAPSULE, Math.random, gearLeft(record));
  capGive(r);
  // 出た色ちがいを、すぐに使う色にする。キャラ選びの画面でもとの色にもどせる
  if (r.skin) {
    const { k, v } = tkSplit(r.skin);
    skinSet(record, k, v);
  }
  return r;
}

// コインを払ってくじを引き、ハンドルを回しはじめる。まわせないときは false を返す。
// swipe は指でハンドルを回しおえたとき。回る動きを省いて、すぐにカプセルを出す
export function capPull(kind = 'one', swipe = false) {
  if (!checkCanPull(kind)) return false;
  const before = record.coins;
  record.coins -= capCost(kind);
  cap.res = drawCapsule(kind);
  saveRecord();
  cap.shown = false;
  cap.kind = kind;
  cap.coins = record.coins;
  countUp($('capCoins').querySelector('b'), before, record.coins, 0.4);
  startCrank(swipe);
  return true;
}

// くじの種類ごとの、ハンドルを回す長さの倍率。値段の高いくじは長く回す
const CRANK_TIME = { one: 1, multi: 1.7, special: 1.3 };
// ハンドルを回しはじめる。回りおわると、cap.res のカプセルが出る
function startCrank(swipe = false) {
  initSound();
  $('capsule').classList.remove('res', 'ask');
  capHideMe(true);
  entrance.stop();
  bubble.hide();
  const isSpecial = cap.kind === 'special';
  machine.setSpecial(isSpecial);
  cap.phase = 'crank';
  cap.t = 0;
  cap.startAngle = cap.angle;
  cap.turns = cap.kind === 'multi' ? 2 : 1;
  cap.crankT = swipe ? 0 : CAPSULE.time.crank * CRANK_TIME[cap.kind];
  cap.spun = 0;
  cap.near = false;
  cap.opened = 0;
  cap.fast = false;
  cap.pick = 0;
  if (isSpecial) sfx.spx('charge', 0.5);
  paintCapsule();
}

// カプセルをマシンから出す。台座に乗ると capLand が呼ばれる
function capDispense() {
  cap.phase = 'roll';
  const r = cap.res;
  if (r.multi) {
    machine.dispenseMulti(
      r.list.map((d) => d.tier),
      { onLand: capLand },
    );
    for (let i = 0; i < r.list.length; i += 2) {
      setTimeout(() => {
        if (cap.on && cap.phase === 'roll') sfx.pop();
      }, i * 130);
    }
  } else {
    machine.dispense(r.tier, { onLand: capLand, rainbow: !!r.special });
    sfx.pop();
    setTimeout(() => {
      if (cap.on && cap.phase === 'roll') sfx.roll();
    }, CAPSULE.time.drop * 1000);
  }
  paintCapsule();
}

function capLand() {
  if (!cap.on) return;
  const r = cap.res;
  cap.phase = 'wait';
  cap.near = !r.multi && r.tier >= 3; // ★★★はカメラを寄せる
  sfx.spx('thud', 0.35);
  if (r.tier >= 2) sfx.spx('sparkle', r.tier >= 3 ? 0.8 : 0.5);
  if (r.tier >= 2 && !r.multi) {
    specials.sparkle(
      machine.capPos(new THREE.Vector3()).setY(showcase.pedTop + 0.4),
      CAPSULE.tier[r.tier].glow,
      r.special ? 40 : r.tier >= 3 ? 26 : 14,
      2.2,
    );
  }
  paintCapsule();
}

// 台座のカプセルを開ける
export function capOpen() {
  if (cap.phase !== 'wait') return;
  if (cap.res.multi) {
    cap.phase = 'mopen';
    cap.opened = 0;
    capNext();
    paintCapsule();
    return;
  }
  if (!machine.open({ onBurst: capBurst })) return;
  cap.phase = 'open';
  sfx.spx('charge', cap.res.special ? 0.6 : 0.35);
  paintCapsule();
}

// 10回まとめての、次の1個を開ける。★★以上はゆっくり開け、★★★はカメラも寄せる。cap.fast なら、どれも早く開ける
function capNext() {
  if (!cap.on || cap.phase !== 'mopen') return;
  const list = cap.res.list;
  const i = cap.opened;
  const M = CAPSULE.multi;
  if (i >= list.length) {
    capMultiDone();
    return;
  }
  const d = list[i];
  cap.near = !cap.fast && d.tier >= 3;
  if (d.tier >= 2 && !cap.fast) sfx.spx('charge', 0.25);
  const ok = machine.openSmall(i, {
    slow: cap.fast ? 0.3 : d.tier >= 2 ? M.slow : 1,
    onPop: (p) => {
      if (!cap.on || cap.phase !== 'mopen') return;
      sfx.open(d.tier);
      specials.sparkle(p, CAPSULE.tier[d.tier].glow, 10 + d.tier * 6, 1.6);
      if (d.tier >= 3) {
        fx.burst(p.clone().setY(p.y + 0.3), 30, 0.6);
        fx.shake(0.03);
      }
      cap.opened = i + 1;
      paintCapsule();
      setTimeout(capNext, (cap.fast ? 0.05 : d.tier >= 3 ? 0.7 : 0.18) * 1000);
    },
  });
  // まだ台座に乗っていなければ、少し待って試しなおす
  if (!ok) setTimeout(capNext, 100);
}

// 台座に出すキャラを選ぶための点数。レア度の高い順で、同じなら NEW、Lv UP の順
const capScore = (d) => d.tier * 10 + (d.kind === 'new' ? 5 : d.kind === 'up' ? 2 : 0);
// 10個とも開いたら、いちばんよかったキャラを台座に登場させて、結果のカードを出す
function capMultiDone() {
  const list = cap.res.list;
  let best = 0;
  list.forEach((d, i) => {
    if (capScore(d) > capScore(list[best])) best = i;
  });
  cap.pick = best;
  const d = list[best];
  const p = new THREE.Vector3(0, showcase.pedTop, HALF_L + 0.6);
  fx.burst(p.clone().setY(p.y + 0.4), CONFIG.cutin.confetti, d.tier >= 3 ? 1 : 0.7);
  specials.sparkle(p, CAPSULE.tier[d.tier].glow, 24 + d.tier * 8, 3);
  revealChar(d.key);
  paintCapsule();
}

// 出たキャラを台座に登場させ（js/entrance.js）、少しあとに結果のカードを出す
function revealChar(k) {
  capHideMe(false);
  preview.show(k);
  cap.phase = 'show';
  cap.near = true;
  cap.shown = true;
  setTimeout(() => {
    if (cap.on && cap.phase === 'show') capResult();
  }, 700);
}

// カプセルが開いた瞬間。光と紙吹雪を出して、出たキャラを台座に登場させる。スペシャルは派手にする
function capBurst() {
  if (!cap.on) return;
  const r = cap.res;
  const p = machine.capPos(new THREE.Vector3());
  const big = !!r.special;
  sfx.open(r.tier, big);
  fx.burst(
    p.clone().setY(p.y + 0.4),
    Math.round(CONFIG.cutin.confetti * (big ? CAPSULE.special.confetti : 1)),
    r.tier >= 3 ? 1 : 0.7,
  );
  if (big) {
    setTimeout(() => {
      if (cap.on) fx.burst(p.clone().setY(p.y + 1.1), CONFIG.cutin.confetti, 1);
    }, 380);
  }
  specials.sparkle(p, CAPSULE.tier[r.tier].glow, (24 + r.tier * 8) * (big ? 2 : 1), 3);
  if (r.tier >= 3) fx.shake(big ? 0.08 : 0.05);
  revealChar(r.key);
}

function capResult() {
  machine.setSpecial(false);
  if (cap.res.multi) showMultiResult();
  else showSingleResult();
}

// 結果のカードを出して、案内役に話させる。cls はカードのクラス、body は案内役の言葉より上の中身、line は案内役の言葉。
// great は、とてもよい結果で、案内役の声を大きく喜ばせるか。
// hasNew と hasTicket は、新しいなかまと、へんしんチケットが出たか
function showResult({ cls, body, line, great, hasNew, hasTicket }) {
  if (hasTicket) meetNote('ticket');
  $('capResult').innerHTML =
    `<div class="cr ${cls}">${body}<div class="nv"><div class="face"></div><p>${escapeHtml(navi.fmt(line))}</p></div>${resultButtons()}</div>`;
  $('capResult').querySelector('.face').replaceChildren(navi.faceFor('happy'));
  $('capsule').classList.add('res');
  paintCapsule();
  sfx.navi(navi.who === CONFIG.navi.who ? 'robo' : 'kid', 'happy', great ? 'great' : 'nice');
  if (hasNew && capsuleAll(record)) {
    setTimeout(() => {
      if (cap.on) toast('なかま コンプリート！ ずかんに トロフィーが ふえたよ', 'medal');
    }, 1200);
  }
}

// 結果のカードの下のボタン。右のボタンは同じくじをもう一度まわし、コインが足りないときは「とじる」になる
function resultButtons() {
  const again = cap.kind === 'multi' ? 'もう10回' : 'もう1回';
  return `<div class="formats"><button class="big" id="capUse" type="button">使って みる</button><button class="big sub" id="capAgain" type="button">${capCanPull(cap.kind) ? again : 'とじる'}</button></div>`;
}

// 1回とスペシャルの結果のカード
function showSingleResult() {
  const r = cap.res;
  const c = CHARACTERS[r.key];
  const tier = CAPSULE.tier[r.tier];
  const tickets = r.tickets || [];
  const head = { new: 'NEW！', up: 'Lv UP！', max: 'Lv MAX！' }[r.kind];
  const lv = lvTag(r.key) ? `<span class="lvb">なかよし Lv${friendLv(r.key)}</span>` : '';
  showResult({
    cls: `t${r.tier} k-${r.kind}${r.special ? ' sp' : ''}`,
    body:
      `<div class="kd">${head}</div>` +
      `<div class="who" style="--tc:${tier.top}">${faceImg(r.key, skinClass(r.key))}<div><span class="rar r${r.tier}">${'★'.repeat(r.tier)}</span> <small style="display:inline">${tier.name}</small><b>${c.name}</b><span class="ty" style="background:${TYPE_COLOR[c.type]}">${c.type}</span>${lv}</div></div>` +
      `<div class="sub">${resultNote(r)}</div>${r.special ? skinBonus(r.skin) : ''}${gearBonus(r.gear ? [r.gear] : [])}${ticketBonus(tickets)}`,
    line: resultLine(r),
    great: r.kind === 'new' || r.special,
    hasNew: r.kind === 'new',
    hasTicket: tickets.length > 0,
  });
}

// なかまになったか、レベルが上がったかの説明
function resultNote(r) {
  if (r.kind === 'new') {
    return `新しい なかま！ フリーたいせんで えらべるよ${r.pity ? `<br>（スタンプ ${CAPSULE.stamp.need}こ たまって いたよ）` : ''}`;
  }
  if (r.kind === 'max') return `もう Lv${CAPSULE.lv.max}！ コインが <b>${r.refund}</b> もどったよ`;
  const stats = (CAPSULE.boost[CHARACTERS[r.key].type] || []).map((s) => STAT_NAME[s]).join('・');
  let effect = '';
  if (r.lv === CAPSULE.lv.gold) effect = '<br>ラケットの 光が 金色に！';
  else if (r.lv === CAPSULE.lv.aura) effect = '<br>キラキラの オーラ！';
  return `なかよし <b>Lv${r.lv}</b>！ ${stats}が 少し 強く なった${effect}`;
}

// 案内役の言葉。いちばんうれしいことを1つだけ話す
function resultLine(r) {
  if (r.special) {
    return r.skin
      ? 'スペシャルだ{ロボ}！ いろちがいも 出た{ロボ}！ キャラの 色が かわる{ロボね}！'
      : 'スペシャルだ{ロボ}！ スーパーレアの なかま{ロボ}！';
  }
  if (r.gear) return 'とくべつな ギアも 出た{ロボ}！ キャラを えらぶ 画面の「ギア」で そうびして みて{ロボね}！';
  if (r.kind === 'new') {
    return r.tier >= 3 ? 'スーパーレアだ{ロボ}！ すごい{ロボ}！' : '新しい なかまだ{ロボ}！';
  }
  if (r.tickets?.length) return 'へんしんチケットも 出た{ロボ}！ タワーで 使って みて{ロボね}！';
  return r.kind === 'up' ? 'もっと なかよしに なった{ロボ}！' : 'コインが もどった{ロボ}！';
}

// スペシャルで出た色ちがい。押すと、その色のキャラを台座に出す
function skinBonus(skin) {
  if (!skin) {
    return `<div class="tks skinB"><div class="tkH">${icon('party')} いろちがいは もう 全部 持って いるよ</div></div>`;
  }
  const { v, k } = tkSplit(skin);
  const note = owned(k)
    ? 'タップで 台に 出るよ。色は キャラを えらぶ 画面で かえられる'
    : 'まだ なかまに なって いない キャラ。なかまに なったら この 色に なるよ';
  return `<div class="tks skinB"><div class="tkH">${icon('party')} スペシャル！ いろちがい</div><button class="tkC" type="button" data-show="${k}">${faceImg(k, `v-${v}`)}<b>${CONFIG.variants[v].name}の ${CHARACTERS[k].name}</b><small>${note}（強さは そのまま）</small></button></div>`;
}

// おまけのギア。keys は 'racket.dragon' のような「枠.ギア」の一覧
function gearBonus(keys) {
  if (!keys.length) return '';
  const cards = keys.map((key) => {
    const { slot, id } = gearSplit(key);
    const d = gearDef(slot, id);
    return `<div class="tkC"><i class="sw" style="--gc:${gearCssColor(d)}">${gearIcon(slot)}</i><b>${d.name}</b><small>◎ ${d.good}</small></div>`;
  });
  return `<div class="tks gearB"><div class="tkH">${icon('racket')} おまけ！ とくべつな ギア${keys.length > 1 ? ` ×${keys.length}` : ''}</div>${cards.join('')}</div>`;
}

// おまけのへんしんチケット。1枚ずつ、変身の説明も出す
function ticketBonus(keys) {
  if (!keys.length) return '';
  const cards = keys.map((key) => {
    const { v } = tkSplit(key);
    return `<div class="tkC v-${v}">${ticketFace(key)}<b>${ticketName(key)}</b><small>${CONFIG.variants[v].meDesc}</small></div>`;
  });
  return `<div class="tks"><div class="tkH">${icon('ticket')} おまけ！ へんしんチケット${keys.length > 1 ? ` ×${keys.length}` : ''}</div>${cards.join('')}</div>`;
}

// 10回まとめての結果。10枚のカード、NEW や Lv UP の数、おまけを出す。カードを押すと、台座のキャラが変わる
function showMultiResult() {
  const { list, tier, refund } = cap.res;
  const countOf = (kind) => list.filter((d) => d.kind === kind).length;
  const newCount = countOf('new');
  const best = list[cap.pick];
  const tickets = list.flatMap((d) => d.tickets || []);
  const gears = list.map((d) => d.gear).filter(Boolean);
  const summary = [
    ['NEW', newCount],
    ['Lv UP', countOf('up')],
    ['Lv MAX', countOf('max')],
  ]
    .filter(([, n]) => n)
    .map(([label, n]) => `${label} ${n}`)
    .join('・');
  const ticketRow = tickets.length
    ? `<div class="tks"><div class="tkH">${icon('ticket')} おまけ！ へんしんチケット ×${tickets.length}</div><div class="tkRow">${tickets.map((key) => ticketFace(key)).join('')}</div></div>`
    : '';
  let line = 'みんな もっと なかよしに なった{ロボ}！';
  if (newCount) line = `新しい なかまが ${newCount}人 来た{ロボ}！`;
  else if (best.tier >= 3) line = 'スーパーレアが 出た{ロボ}！';
  showResult({
    cls: `multi t${tier}`,
    body:
      `<div class="kd">10回 けっか！</div><div class="mres">${list.map(multiCard).join('')}</div>` +
      `<div class="sub">${summary}${refund ? `（コイン ＋${refund}）` : ''}<br>カードを タップすると 台の キャラが かわるよ</div>${gearBonus(gears)}${ticketRow}`,
    line,
    great: newCount > 0 || best.tier >= 3,
    hasNew: newCount > 0,
    hasTicket: tickets.length > 0,
  });
}

function multiCard(d, i) {
  const label = { new: 'NEW', up: `Lv${d.lv}`, max: 'MAX' }[d.kind];
  return `<button class="mc t${d.tier} k-${d.kind}${i === cap.pick ? ' on' : ''}" type="button" data-i="${i}" style="--tc:${CAPSULE.tier[d.tier].top}">${faceImg(d.key)}<b>${label}</b><i class="rar r${d.tier}">${'★'.repeat(d.tier)}</i></button>`;
}

export function enterCapsule() {
  if (G.match || G.phase !== 'title') clearCourt();
  preview.stop();
  cap.on = true;
  cap.focus = 0;
  cap.near = false;
  cap.spun = 0;
  cap.ask = null;
  $('capsule').classList.remove('res', 'ask');
  machine.reset();
  capHideMe(true);
  me.pos.set(0, 0, HALF_L + 0.6);
  me.vel.set(0, 0, 0);
  me.target.copy(me.pos);
  cap.phase = 'ready';
  // 前の結果をまだ見ていなければ、コインを取らずに出しなおす
  if (cap.res && !cap.shown) startCrank();
  else paintCapsule();
}

export function exitCapsule() {
  cap.on = false;
  cap.drag = null;
  cap.ask = null;
  $('capsule').classList.remove('ask');
  machine.reset();
  entrance.stop();
  bubble.hide();
  capHideMe(false);
  // 台座に出していたキャラから、選んでいるキャラにもどす
  if (me.key !== sel.me || me.variant || me.skin !== skinFor(sel.me)) setChar(me, sel.me);
  me.spinY = 0;
  me.lookAt = null;
}

// 10回まとめての残りを早く開ける
const capFast = () => {
  if (cap.phase === 'mopen' && !cap.fast) {
    cap.fast = true;
    paintCapsule();
  }
};
// capsuleView で使いまわすベクトル
const capView = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
// ハンドルを回す。回りおわったらカプセルを出す。毎フレーム呼ぶ
export function updateCrank(dt) {
  if (cap.phase === 'crank') {
    cap.t += dt;
    const u = cap.crankT > 0 ? Math.min(1, cap.t / cap.crankT) : 1;
    if (cap.crankT > 0) {
      cap.angle = cap.startAngle + Math.PI * 2 * cap.turns * (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2);
    }
    if (u >= 1) capDispense();
  }
  machine.setAngle(cap.angle);
  // 45度回るごとに、カチッと鳴らす
  const k = Math.floor(cap.angle / (Math.PI / 4));
  if (k !== cap.tick) {
    if (k > cap.tick) sfx.crank(k);
    cap.tick = k;
  }
}

// カプセルの画面のカメラ。マシンと台座が、板に隠れていない範囲に収まる距離まで下がる。
// cap.near のあいだは、台座だけが収まる距離まで寄る
export function capsuleView(dt, camPos, lookPos) {
  const CAM = CAPSULE.cam;
  const free = freeRegion(dt);
  // 1m 先で、画面の中央から上端と横の端までの長さ（m）
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const tanH = tanV * camera.aspect;
  cap.focus += ((cap.near ? 1 : 0) - cap.focus) * Math.min(1, dt * 2.2);
  const f = cap.focus;
  // 映す範囲。このカメラでは +x が画面の左になる
  const machineX = machine.root.position.x;
  const left = THREE.MathUtils.lerp(machineX + Math.max(0.75, machine.reach + CAM.pad), 1.05, f);
  const right = THREE.MathUtils.lerp(-1.45, -1.05, f);
  const width = left - right;
  const height = THREE.MathUtils.lerp(2.35, 2.25 * (me.size || 1), f);
  const cx = (left + right) / 2;
  const cz = HALF_L + 0.75;
  const dist = THREE.MathUtils.clamp(
    Math.max((width * CAM.margin) / ((free.x1 - free.x0) * tanH), (height * CAM.margin) / ((free.y1 - free.y0) * tanV)),
    2.4,
    16,
  );
  capView.look.set(cx, CAM.y + f * 0.05, cz);
  capView.pos.set(cx, CAM.y + CAM.lift * (dist / 6), cz - dist);
  camPos.copy(capView.pos);
  showcase.frame(camera, capView.pos, capView.look, (free.x0 + free.x1) / 2, (free.y0 + free.y1) / 2, lookPos);
}

// 結果のカードの中を押したとき
function onResultClick(e) {
  const card = e.target.closest('.mc[data-i]'); // 10回まとめてのカード
  if (card) {
    cap.pick = +card.dataset.i;
    for (const b of $('capResult').querySelectorAll('.mc')) b.classList.toggle('on', b === card);
    capHideMe(false);
    preview.show(cap.res.list[cap.pick].key);
    return;
  }
  const skin = e.target.closest('[data-show]'); // 色ちがいのキャラ
  if (skin) {
    capHideMe(false);
    preview.show(skin.dataset.show);
    return;
  }
  if (e.target.closest('#capUse')) playWithShown();
  else if (e.target.closest('#capAgain')) pullAgain();
}

// 台座に出ているキャラを選んで、フリー対戦のキャラ選びへ移る
function playWithShown() {
  if (!canUse(me.key)) {
    toast('まだ なかまに なって いないよ', 'capsule');
    return;
  }
  sel.me = me.key;
  saveSel();
  screens.go('free');
}

// 同じくじをもう一度まわす。コインが足りなければ、結果を閉じる
function pullAgain() {
  if (!capCanPull(cap.kind)) {
    $('capsule').classList.remove('res');
    cap.phase = 'ready';
    paintCapsule();
  } else if (cap.kind === 'one') capPull();
  else capAsk(cap.kind);
}

// 板のない所の操作。なぞった長さだけハンドルが回り、CAPSULE.turn（px）に届くと1回まわす。
// 軽く押したときは、カプセルを開けるか、台座のキャラをつつく
function onDragStart(e) {
  if (e.target !== $('capsule') || cap.ask) return;
  cap.drag = { x: e.clientX, y: e.clientY, at: performance.now(), len: 0 };
  if (cap.phase === 'ready') checkCanPull('one');
}

function onDragMove(e) {
  const drag = cap.drag;
  if (!drag || !cap.on) return;
  const step = Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
  drag.x = e.clientX;
  drag.y = e.clientY;
  drag.len += step;
  if (cap.phase !== 'ready' || !capCanPull()) return;
  cap.spun += step;
  cap.angle += (step / CAPSULE.turn) * Math.PI * 2;
  if (cap.spun >= CAPSULE.turn) {
    cap.drag = null;
    capPull('one', true);
  }
}

function onDragEnd(e) {
  const drag = cap.drag;
  cap.drag = null;
  if (!drag || !cap.on || drag.len > 12 || performance.now() - drag.at > 500) return;
  if (cap.phase === 'wait') capOpen();
  else if (cap.phase === 'mopen') capFast();
  else if (cap.phase === 'show' && overChar(e.clientX, e.clientY)) {
    const text = entrance.poke(me, performance.now() / 1000);
    if (text) bubble.show(text);
  } else if (cap.phase === 'ready' && capCanPull()) {
    toast(`ハンドルを ${TOUCH ? '指' : 'マウス'}で ぐるっと なぞってね`);
  }
}

export function initCapsuleScreen() {
  $('capGo').addEventListener('click', () => {
    if (cap.phase === 'wait') capOpen();
    else if (cap.phase === 'mopen') capFast();
    else capPull();
  });
  $('capMulti').addEventListener('click', () => capAsk('multi'));
  $('capSp').addEventListener('click', () => capAsk('special'));
  $('capYes').addEventListener('click', () => capAskEnd(true));
  $('capNo').addEventListener('click', () => capAskEnd(false));
  $('capResult').addEventListener('click', onResultClick);
  $('capsule').addEventListener('pointerdown', onDragStart);
  window.addEventListener('pointermove', onDragMove);
  window.addEventListener('pointerup', onDragEnd);
}
