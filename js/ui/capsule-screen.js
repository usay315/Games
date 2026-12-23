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
import { ROSTER, portraits } from '../game/roster.js';
import { camera, fx, specials, entrance, showcase, machine } from '../game/scene-setup.js';
import { sel, saveSel } from '../game/selection.js';
import { G } from '../game/state.js';
import { lvTag } from './char-select.js';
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
  // ハンドル。spun は指でなぞった長さ（px）、angle は今の角度、a0 は回りはじめの角度、turns は回る数。
  // t と crankT は、回りはじめてからの秒数と、回りおわるまでの秒数。tick は、音を鳴らした目盛りの番号
  spun: 0,
  angle: 0,
  a0: 0,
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
  // 値段を確かめる窓で聞いている kind。窓を出していなければ null
  ask: null,
  // 10回まとめて。mi は開けた数、fast は早く開けるか、pick は台座に出しているキャラのカードの番号
  mi: 0,
  fast: false,
  pick: 0,
};
const capCost = (kind) =>
  kind === 'multi' ? CAPSULE.multi.cost : kind === 'special' ? CAPSULE.special.cost : CAPSULE.cost;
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
  const coinsEl = $('capCoins');
  coinsEl.innerHTML = `${icon('coin')}<b>${record.coins || 0}</b>`;
  $('capRates').innerHTML =
    `でやすさ ${[1, 2, 3].map((t) => `<span class="r r${t}"><i>${'★'.repeat(t)}</i> ${CAPSULE.rates[t]}%</span>`).join('')}`;
  $('capFaces').innerHTML = ROSTER.map((k) => {
    const c = CHARACTERS[k];
    const on = owned(k);
    const sk = on && skinFor(k);
    return `<div class="chr${on ? '' : ' lock'}${cap.res?.key === k && cap.phase === 'show' ? ' on' : ''}"><img src="${portraits[k]?.face || ''}" alt=""${sk ? ` class="v-${sk}"` : ''}><div class="nm">${on ? c.name : '？？？'}</div><i class="rar r${c.rarity}">${'★'.repeat(c.rarity)}</i>${on ? lvTag(k) : ''}</div>`;
  }).join('');
  const all = capsuleAll(record);
  const st = Math.min(CAPSULE.stamp.need, record.stamps || 0);
  const nTk = tkCount(record);
  const gAll = GEAR_SLOTS.flatMap((s) => gearIds(s).filter((id) => gearDef(s, id).capsule)).length;
  const gHave = gAll - gearLeft(record).length;
  const skAll = CAPSULE.special.skins.length * ROSTER.length;
  const skHave = skAll - skinLeft(record, CAPSULE).length;
  $('capTk').innerHTML =
    `<span class="it">${icon('ticket')} へんしんチケット <b>${nTk}</b>まい</span><span class="it">${icon('racket')} とくべつな ギア <b>${gHave}</b>/${gAll}</span><span class="it">${icon('party')} いろちがい <b>${skHave}</b>/${skAll}</span><small>${nTk ? 'チケットは タワー・トーナメント・サバイバルで「自分の キャラ」の おわりから つかえる' : 'チケット・ギアは カプセルの おまけで ときどき 出る（★★★なら チケットは かならず）'}</small>`;
  $('capStamps').innerHTML = all
    ? `<small>${icon('party')} みんな そろった！ 同じ なかまが 出ると なかよし Lv が 上がるよ</small>`
    : `スタンプ <span class="st">${Array.from({ length: CAPSULE.stamp.need }, (_, i) => `<i class="${i < st ? 'on' : ''}"></i>`).join('')}</span>` +
      `<small>${st >= CAPSULE.stamp.need ? 'つぎは かならず 新しい なかま！' : `新しい なかまが 出なかったら 1こ。${CAPSULE.stamp.need}こで つぎは かならず 新しい なかま`}</small>`;
  const go = $('capGo');
  const need = CAPSULE.cost - (record.coins || 0);
  const busy = capBusy();
  let hint = '';
  go.classList.toggle('open', cap.phase === 'wait');
  if (cap.phase === 'wait') {
    go.disabled = false;
    go.textContent = cap.kind === 'multi' ? 'ぜんぶ あける！' : 'あける！';
    hint = 'カプセルを タップしても あくよ';
  } else if (cap.phase === 'mopen') {
    go.disabled = cap.fast;
    go.textContent = 'はやく あける';
    hint = `${cap.mi}/${cap.res.list.length} こ あけたよ`;
  } else if (busy) {
    go.disabled = true;
    go.textContent = '出てくるよ…';
  } else if (!capLeft()) {
    go.disabled = true;
    go.textContent = 'コンプリート！';
    hint = 'みんな そろって なかよし Lv5、とくべつな ギアも ぜんぶ！';
  } else if (need > 0) {
    go.disabled = true;
    go.innerHTML = `${icon('coin')} あと ${need}`;
    hint = 'しあいや 練習で コインを ためよう';
  } else {
    go.disabled = false;
    go.innerHTML = `${icon('coin')} ${CAPSULE.cost}で 1回 まわす`;
    hint = `マシンの ハンドルを ${TOUCH ? 'ゆび' : 'マウス'}で ぐるっと なぞっても まわせるよ`;
  }
  $('capHint').textContent = hint;
  // 「10回 まとめて」と「スペシャル」のボタン。コインが足りないときは、足りない枚数を出す
  const more = (id, kind, title, note) => {
    const b = $(id);
    const n = capCost(kind) - (record.coins || 0);
    const left = capLeft(kind);
    b.disabled = busy || !left || n > 0;
    b.innerHTML = `<b>${title}</b><span>${!left ? 'コンプリート！' : `${icon('coin')}${n > 0 ? `あと ${n}` : capCost(kind)}`}</span><small>${note}</small>`;
  };
  more('capMulti', 'multi', '10回 まとめて', `10回めは ★★ いじょう 100%`);
  more(
    'capSp',
    'special',
    'スペシャル',
    skinLeft(record, CAPSULE).length ? '★★★ 100%＋いろちがい' : '★★★ 100%（いろちがい コンプリート）',
  );
  $('capMore').hidden = busy;
  paintRun();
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
        `<i class="t${d.tier}${i < cap.mi ? ` k-${d.kind}` : ' q'}" style="--tc:${CAPSULE.tier[d.tier].top}">${i < cap.mi ? `<img src="${portraits[d.key]?.face || ''}" alt="">` : ''}</i>`,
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

// 値段の高いくじは、まわす前に確かめる窓を出す。まわせないときは窓を出さずに false を返す
export function capAsk(kind) {
  if (capBusy()) return false;
  if (!capCanPull(kind)) {
    if (capLeft(kind)) toast(`コインが ${capCost(kind)} いるよ`, 'coin');
    return false;
  }
  cap.ask = kind;
  $('capAskQ').innerHTML = `${icon('coin')} ${capCost(kind)}コイン つかうよ。いい？`;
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
  if (yes && kind) capPull(false, false, kind);
}

// くじを引いて、ハンドルを回しはじめる。
// swipe は指でハンドルを回しおえたとき。回る動きを省いて、すぐにカプセルを出す。
// again は、まだ見ていない前の結果を出しなおすとき。コインは取らず、kind も前のまま（cap.kind）にする
export function capPull(swipe = false, again = false, kind = 'one') {
  if (capBusy()) return false;
  if (!again) {
    if (!capCanPull(kind)) {
      if (capLeft(kind)) toast(`コインが ${capCost(kind)} いるよ`, 'coin');
      return false;
    }
    const c0 = record.coins;
    record.coins -= capCost(kind);
    let r;
    if (kind === 'multi') {
      const list = capsuleMulti(record, CAPSULE, Math.random, gearLeft(record));
      for (const d of list) capGive(d);
      r = {
        multi: true,
        list,
        tier: Math.max(...list.map((d) => d.tier)),
        refund: list.reduce((n, d) => n + (d.refund || 0), 0),
      };
    } else {
      r =
        kind === 'special'
          ? capsuleSpecial(record, CAPSULE, Math.random, gearLeft(record))
          : capsuleDraw(record, CAPSULE, Math.random, gearLeft(record));
      capGive(r);
      // 出た色ちがいを、すぐに使う色にする。キャラ選びの画面でもとの色にもどせる
      if (r.skin) {
        const sk = tkSplit(r.skin);
        skinSet(record, sk.k, sk.v);
      }
    }
    saveRecord();
    cap.res = r;
    cap.shown = false;
    cap.kind = kind;
    countUp($('capCoins').querySelector('b'), c0, record.coins, 0.4, undefined, null);
  }
  initSound();
  $('capsule').classList.remove('res', 'ask');
  capHideMe(true);
  entrance.stop();
  bubble.hide();
  const K = cap.kind;
  machine.setSpecial(K === 'special');
  cap.phase = 'crank';
  cap.t = 0;
  cap.a0 = cap.angle;
  cap.turns = K === 'multi' ? 2 : 1;
  cap.crankT = swipe ? 0 : CAPSULE.time.crank * (K === 'multi' ? 1.7 : K === 'special' ? 1.3 : 1);
  cap.spun = 0;
  cap.near = false;
  cap.mi = 0;
  cap.fast = false;
  cap.pick = 0;
  if (K === 'special') sfx.spx('charge', 0.5);
  paintCapsule();
  return true;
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
  if (r.multi) {
    if (r.tier >= 2) sfx.spx('sparkle', r.tier >= 3 ? 0.8 : 0.5);
  } else if (r.tier >= 2) {
    sfx.spx('sparkle', r.tier >= 3 ? 0.8 : 0.5);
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
    cap.mi = 0;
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
  const i = cap.mi;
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
      cap.mi = i + 1;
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
  capHideMe(false);
  preview.show(d.key);
  cap.phase = 'show';
  cap.near = true;
  cap.shown = true;
  paintCapsule();
  setTimeout(() => {
    if (cap.on && cap.phase === 'show') capResult();
  }, 700);
}

// カプセルが開いた瞬間。光と紙吹雪を出して、出たキャラを台座に登場させる（js/entrance.js）。スペシャルは派手にする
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
  capHideMe(false);
  preview.show(r.key);
  cap.phase = 'show';
  cap.near = true;
  cap.shown = true;
  setTimeout(() => {
    if (cap.on && cap.phase === 'show') capResult();
  }, 700);
}

// 結果のカードの下のボタン。右のボタンは同じくじをもう一度まわし、コインが足りないときは「とじる」になる
const capButtons = () =>
  `<div class="formats"><button class="big" id="capUse" type="button">つかって みる</button><button class="big sub" id="capAgain" type="button">${capCanPull(cap.kind) ? (cap.kind === 'multi' ? 'もう10回' : 'もう1回') : 'とじる'}</button></div>`;
const capGearHtml = (gears) =>
  gears.length
    ? `<div class="tks gearB"><div class="tkH">${icon('racket')} おまけ！ とくべつな ギア${gears.length > 1 ? ` ×${gears.length}` : ''}</div>${gears
        .map((x) => {
          const g = gearSplit(x);
          const d = gearDef(g.slot, g.id);
          return `<div class="tkC"><i class="sw" style="--gc:${gearCssColor(d)}">${gearIcon(g.slot)}</i><b>${d.name}</b><small>◎ ${d.good}</small></div>`;
        })
        .join('')}</div>`
    : '';
// 1回とスペシャルの結果のカード
function capResult() {
  machine.setSpecial(false);
  if (cap.res.multi) {
    capResultMulti();
    return;
  }
  const r = cap.res;
  const c = CHARACTERS[r.key];
  const T = CAPSULE.tier[r.tier];
  const ups = (CAPSULE.boost[c.type] || []).map((s) => STAT_NAME[s]).join('・');
  const head = r.kind === 'new' ? 'NEW！' : r.kind === 'up' ? 'Lv UP！' : 'Lv MAX！';
  const sub =
    r.kind === 'new'
      ? `あたらしい なかま！ フリーたいせんで えらべるよ${r.pity ? `<br>（スタンプ ${CAPSULE.stamp.need}こ たまって いたよ）` : ''}`
      : r.kind === 'up'
        ? `なかよし <b>Lv${r.lv}</b>！ ${ups}が 少し 強く なった${r.lv === CAPSULE.lv.gold ? '<br>ラケットの 光が 金色に！' : r.lv === CAPSULE.lv.aura ? '<br>キラキラの オーラ！' : ''}`
        : `もう Lv${CAPSULE.lv.max}！ コインが <b>${r.refund}</b> もどったよ`;
  const tks = r.tickets || [];
  const line = r.special
    ? r.skin
      ? 'スペシャルだ{ロボ}！ いろちがいも 出た{ロボ}！ キャラの 色が かわる{ロボね}！'
      : 'スペシャルだ{ロボ}！ スーパーレアの なかま{ロボ}！'
    : r.gear
      ? 'とくべつな ギアも 出た{ロボ}！ キャラを えらぶ 画面の「ギア」で そうび して みて{ロボね}！'
      : tks.length && r.kind !== 'new'
        ? 'へんしんチケットも 出た{ロボ}！ タワーで つかって みて{ロボね}！'
        : r.kind === 'new'
          ? r.tier >= 3
            ? 'スーパーレアだ{ロボ}！ すごい{ロボ}！'
            : 'あたらしい なかまだ{ロボ}！'
          : r.kind === 'up'
            ? 'もっと なかよしに なった{ロボ}！'
            : 'コインが もどった{ロボ}！';
  // スペシャルで出た色ちがい。押すと、その色のキャラを台座に出す
  const skin = !r.special
    ? ''
    : r.skin
      ? (() => {
          const { v, k } = tkSplit(r.skin);
          const V = CONFIG.variants[v];
          return `<div class="tks skinB"><div class="tkH">${icon('party')} スペシャル！ いろちがい</div><button class="tkC" type="button" data-show="${k}"><img src="${portraits[k]?.face || ''}" alt="" class="v-${v}"><b>${V.name}の ${CHARACTERS[k].name}</b><small>${owned(k) ? 'タップで 台に 出るよ。色は キャラを えらぶ 画面で かえられる' : 'まだ なかまに なって いない キャラ。なかまに なったら この 色に なるよ'}（強さは そのまま）</small></button></div>`;
        })()
      : `<div class="tks skinB"><div class="tkH">${icon('party')} いろちがいは もう ぜんぶ もって いるよ</div></div>`;
  const tkHtml =
    capGearHtml(r.gear ? [r.gear] : []) +
    (tks.length
      ? `<div class="tks"><div class="tkH">${icon('ticket')} おまけ！ へんしんチケット${tks.length > 1 ? ` ×${tks.length}` : ''}</div>${tks.map((key) => `<div class="tkC v-${tkSplit(key).v}">${ticketFace(key)}<b>${ticketName(key)}</b><small>${CONFIG.variants[tkSplit(key).v].meDesc}</small></div>`).join('')}</div>`
      : '');
  if (tks.length) meetNote('ticket');
  $('capResult').innerHTML =
    `<div class="cr t${r.tier} k-${r.kind}${r.special ? ' sp' : ''}"><div class="kd">${head}</div>` +
    `<div class="who" style="--tc:${T.top}"><img src="${portraits[r.key]?.face || ''}" alt=""${skinFor(r.key) ? ` class="v-${skinFor(r.key)}"` : ''}><div><span class="rar r${r.tier}">${'★'.repeat(r.tier)}</span> <small style="display:inline">${T.name}</small><b>${c.name}</b><span class="ty" style="background:${TYPE_COLOR[c.type]}">${c.type}</span>${lvTag(r.key) ? `<span class="lvb">なかよし Lv${friendLv(r.key)}</span>` : ''}</div></div>` +
    `<div class="sub">${sub}</div>${skin}${tkHtml}<div class="nv"><div class="face"></div><p>${escapeHtml(navi.fmt(line))}</p></div>${capButtons()}</div>`;
  $('capResult').querySelector('.face').replaceChildren(navi.faceFor('happy'));
  $('capsule').classList.add('res');
  paintCapsule();
  sfx.navi(navi.who === CONFIG.navi.who ? 'robo' : 'kid', 'happy', r.kind === 'new' || r.special ? 'great' : 'nice');
  if (r.kind === 'new' && capsuleAll(record)) {
    setTimeout(() => {
      if (cap.on) toast('なかま コンプリート！ ずかんに トロフィーが ふえたよ', 'medal');
    }, 1200);
  }
}

// 10回まとめての結果。10枚のカード、NEW や Lv UP の数、おまけを出す。カードを押すと、台座のキャラが変わる
function capResultMulti() {
  const r = cap.res;
  const L = r.list;
  const n = (k) => L.filter((d) => d.kind === k).length;
  const tks = L.flatMap((d) => d.tickets || []);
  const gears = L.map((d) => d.gear).filter(Boolean);
  const cards = L.map(
    (d, i) =>
      `<button class="mc t${d.tier} k-${d.kind}${i === cap.pick ? ' on' : ''}" type="button" data-i="${i}" style="--tc:${CAPSULE.tier[d.tier].top}"><img src="${portraits[d.key]?.face || ''}" alt=""><b>${d.kind === 'new' ? 'NEW' : d.kind === 'up' ? `Lv${d.lv}` : 'MAX'}</b><i class="rar r${d.tier}">${'★'.repeat(d.tier)}</i></button>`,
  ).join('');
  const sum =
    [n('new') && `NEW ${n('new')}`, n('up') && `Lv UP ${n('up')}`, n('max') && `Lv MAX ${n('max')}`]
      .filter(Boolean)
      .join('・') + (r.refund ? `（コイン ＋${r.refund}）` : '');
  const tk = tks.length
    ? `<div class="tks"><div class="tkH">${icon('ticket')} おまけ！ へんしんチケット ×${tks.length}</div><div class="tkRow">${tks.map((key) => ticketFace(key)).join('')}</div></div>`
    : '';
  if (tks.length) meetNote('ticket');
  const best = L[cap.pick];
  const line = n('new')
    ? `あたらしい なかまが ${n('new')}人 来た{ロボ}！`
    : best.tier >= 3
      ? 'スーパーレアが 出た{ロボ}！'
      : 'みんな もっと なかよしに なった{ロボ}！';
  $('capResult').innerHTML =
    `<div class="cr multi t${r.tier}"><div class="kd">10回 けっか！</div><div class="mres">${cards}</div>` +
    `<div class="sub">${sum}<br>カードを タップすると 台の キャラが かわるよ</div>${capGearHtml(gears)}${tk}` +
    `<div class="nv"><div class="face"></div><p>${escapeHtml(navi.fmt(line))}</p></div>${capButtons()}</div>`;
  $('capResult').querySelector('.face').replaceChildren(navi.faceFor('happy'));
  $('capsule').classList.add('res');
  paintCapsule();
  sfx.navi(navi.who === CONFIG.navi.who ? 'robo' : 'kid', 'happy', n('new') || best.tier >= 3 ? 'great' : 'nice');
  if (n('new') && capsuleAll(record)) {
    setTimeout(() => {
      if (cap.on) toast('なかま コンプリート！ ずかんに トロフィーが ふえたよ', 'medal');
    }, 1200);
  }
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
  // 前の結果をまだ見ていなければ、コインを取らずに出しなおす
  if (cap.res && !cap.shown) {
    cap.phase = 'ready';
    capPull(false, true);
  } else {
    cap.phase = 'ready';
    paintCapsule();
  }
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
      cap.angle = cap.a0 + Math.PI * 2 * cap.turns * (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2);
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
  const K = CAPSULE.cam;
  const r = freeRegion(dt);
  const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const th = tv * camera.aspect;
  cap.focus += ((cap.near ? 1 : 0) - cap.focus) * Math.min(1, dt * 2.2);
  const f = cap.focus;
  // 映す範囲の左端（xl）と右端（xr）。このカメラでは +x が画面の左になる
  const mx = machine.root.position.x;
  const xl = THREE.MathUtils.lerp(mx + Math.max(0.75, machine.reach + K.pad), 1.05, f);
  const xr = THREE.MathUtils.lerp(-1.45, -1.05, f);
  const w = xl - xr;
  const h = THREE.MathUtils.lerp(2.35, 2.25 * (me.size || 1), f);
  const cx = (xl + xr) / 2;
  const cz = HALF_L + 0.75;
  const d = THREE.MathUtils.clamp(
    Math.max((w * K.margin) / ((r.x1 - r.x0) * th), (h * K.margin) / ((r.y1 - r.y0) * tv)),
    2.4,
    16,
  );
  capView.look.set(cx, K.y + f * 0.05, cz);
  capView.pos.set(cx, K.y + K.lift * (d / 6), cz - d);
  camPos.copy(capView.pos);
  showcase.frame(camera, capView.pos, capView.look, (r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, lookPos);
}

export function initCapsuleScreen() {
  $('capGo').addEventListener('click', () => {
    if (cap.phase === 'wait') capOpen();
    else if (cap.phase === 'mopen') capFast();
    else capPull(false, false, 'one');
  });
  $('capMulti').addEventListener('click', () => capAsk('multi'));
  $('capSp').addEventListener('click', () => capAsk('special'));
  $('capYes').addEventListener('click', () => capAskEnd(true));
  $('capNo').addEventListener('click', () => capAskEnd(false));
  $('capResult').addEventListener('click', (e) => {
    const mc = e.target.closest('.mc[data-i]'); // 10回まとめてのカード
    if (mc) {
      cap.pick = +mc.dataset.i;
      for (const b of $('capResult').querySelectorAll('.mc')) b.classList.toggle('on', b === mc);
      capHideMe(false);
      preview.show(cap.res.list[cap.pick].key);
      return;
    }
    const sh = e.target.closest('[data-show]'); // 色ちがいのキャラ
    if (sh) {
      capHideMe(false);
      preview.show(sh.dataset.show);
      return;
    }
    if (e.target.closest('#capUse')) {
      const k = me.key;
      if (!canUse(k)) {
        toast('まだ なかまに なって いないよ', 'capsule');
        return;
      }
      sel.me = k;
      saveSel();
      screens.go('free');
      return;
    }
    if (e.target.closest('#capAgain')) {
      if (capCanPull(cap.kind)) {
        if (cap.kind === 'one') capPull(false, false, 'one');
        else capAsk(cap.kind);
      } else {
        $('capsule').classList.remove('res');
        cap.phase = 'ready';
        paintCapsule();
      }
    }
  });
  // 板のない所の操作。なぞった長さだけハンドルが回り、CAPSULE.turn（px）に届くと1回まわす。
  // 軽く押したときは、カプセルを開けるか、台座のキャラをつつく
  $('capsule').addEventListener('pointerdown', (e) => {
    if (e.target !== $('capsule') || cap.ask) return;
    cap.drag = { x: e.clientX, y: e.clientY, at: performance.now(), len: 0 };
    if (cap.phase === 'ready' && !capCanPull() && capLeft()) toast(`コインが ${CAPSULE.cost} いるよ`, 'coin');
  });
  window.addEventListener('pointermove', (e) => {
    const d = cap.drag;
    if (!d || !cap.on) return;
    const step = Math.hypot(e.clientX - d.x, e.clientY - d.y);
    d.x = e.clientX;
    d.y = e.clientY;
    d.len += step;
    if (cap.phase !== 'ready' || !capCanPull()) return;
    cap.spun += step;
    cap.angle += (step / CAPSULE.turn) * Math.PI * 2;
    if (cap.spun >= CAPSULE.turn) {
      cap.drag = null;
      capPull(true, false, 'one');
    }
  });
  window.addEventListener('pointerup', (e) => {
    const d = cap.drag;
    cap.drag = null;
    if (!d || !cap.on || d.len > 12 || performance.now() - d.at > 500) return;
    if (cap.phase === 'wait') capOpen();
    else if (cap.phase === 'mopen') capFast();
    else if (cap.phase === 'show' && overChar(e.clientX, e.clientY)) {
      const text = entrance.poke(me, performance.now() / 1000);
      if (text) bubble.show(text);
    } else if (cap.phase === 'ready' && capCanPull()) {
      toast(`ハンドルを ${TOUCH ? 'ゆび' : 'マウス'}で ぐるっと なぞってね`);
    }
  });
}
