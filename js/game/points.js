// ポイントの終わり。得点、メッセージ、審判のコール、アドバイスを出し、次の場面を決める
import { CONFIG } from '../config.js';
import { HALF_L } from '../ball.js';
import { sfx } from '../sound.js';
import { pointWon, currentServer } from '../match.js';
import { SIM } from '../url-params.js';
import { $ } from '../dom.js';
import { me, cpu } from './actors.js';
import { bossResult, bossHitFx } from './boss-battle.js';
import { SP_SHOW_ON, slowmo, chargeAt } from './feel.js';
import { practiceEnd } from './practice-match.js';
import { record, saveRecord } from './profile.js';
import { post, stadium, landMarker, fx, bus, specials } from './scene-setup.js';
import { specialOf } from './shot.js';
import { G, ball } from './state.js';
import { updateHud, showMsg } from '../ui/hud.js';
import { coachSay } from '../ui/navigator.js';
import { reporter } from '../ui/news-view.js';

const EFFECTS = CONFIG.fx;
const SP_SHOW = CONFIG.spShow;

// ポイントのあとに、案内役（js/navi.js）が吹き出しで言うアドバイス。コーチ ON のときだけ出す。
// {ロボ}・{ロボね} は、話す人の語尾に置きかわる。
// COACH_TIP は、そのポイントでいちばん多かったタイミングのずれ（judgeFeedback の res）ごとの文
const COACH_TIP = {
  early: 'もっと 引きつけよう{ロボね}！',
  late: '少し 早めに 打とう{ロボね}！',
  near: 'ボールの 横に 立とう{ロボね}！',
  far: 'もっと 近づこう{ロボね}！',
  serveEarly: 'トスの 一番 上で 打とう{ロボね}！',
  serveLate: 'トスが 落ちる 前に 打とう{ロボね}！',
};
// 自分のミスの原因（js/miss.js の cause）ごとの文。タイミングが原因のミスには COACH_TIP を使う
const MISS_TIP = {
  power: '強く ふりすぎると アウトしやすい{ロボね}！',
  edge: 'ライン ぎりぎりは ミスしやすい{ロボね}！',
  pace: '速い 球は 真ん中へ 返そう{ロボね}！',
  far: '早めに 動いて 近くで 打とう{ロボね}！',
};
// CPU がミスした原因ごとの、ほめる文。自分の打ち方が効いた原因だけを載せ、ほかの原因では何も言わない
const CPU_MISS_TIP = {
  stretch: 'ナイス！ ふって ミスを さそった{ロボね}！',
  dive: 'ナイス！ ふって ミスを さそった{ロボね}！',
  pace: 'ナイス！ 強い 球で ミスを さそった{ロボね}！',
  deep: 'ナイス！ 深い 球で ミスを さそった{ロボね}！',
  special: 'ナイス！ 強い 球で ミスを さそった{ロボね}！',
  rally: 'ナイス！ ねばって ミスを さそった{ロボね}！',
};
// 審判が英語で読む点数。CALL_PT は 0・15・30・40、CALL_NUM はタイブレークの点
const CALL_PT = ['love', 'fifteen', 'thirty', 'forty'];
const CALL_NUM = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
];
// 審判のコールの文。r は pointWon の返り値。サーブする側の点を先に読み、アドバンテージとゲームでは名前を呼ぶ
function scoreCall(r, winner) {
  const m = G.match;
  // 読み上げる名前。js/characters.js の call に書く
  const nm = (w) => (w === 'me' ? me : cpu).info.call || (w === 'me' ? 'player' : 'CPU');
  if (r.match) return `Game, set and match, ${nm(winner)}`;
  if (r.game) return `Game, ${nm(winner)}`;
  const s = currentServer(m);
  const o = s === 'me' ? 'cpu' : 'me';
  const a = m.pts[s];
  const b = m.pts[o];
  if (m.tiebreak) return `${CALL_NUM[a] ?? a}, ${CALL_NUM[b] ?? b}`;
  if (a >= 3 && b >= 3) return a === b ? 'Deuce' : `Advantage, ${nm(a > b ? s : o)}`;
  const cap = (t) => t[0].toUpperCase() + t.slice(1);
  return a === b ? `${cap(CALL_PT[a])} all` : `${cap(CALL_PT[a])}, ${CALL_PT[b]}`;
}

// ポイントを終える。winner は取った人（'me' か 'cpu'）、text は終わり方（「アウト！」など）。
// 次の場面（サーブ、リプレイ、試合の結果など）を G.next に、そこまでの秒数を G.timer に入れる
export function endPoint(winner, text) {
  if (!G.live) return;
  bus.emit('pointEnd', { winner, rally: G.rally });
  if (G.practice) return practiceEnd(winner, text); // 練習では点数をつけない
  // 自分の必殺ショットで決めたか。CPU の必殺ショットがアウトになったときと区別する
  const mySpecial = G.special && G.specialBy === 'me';
  // 決めた回数は、ずかんの記録とトロフィーに使う
  if (mySpecial && winner === 'me') {
    record.specials = (record.specials || 0) + 1;
    saveRecord();
  }
  if (G.ms) {
    G.ms.maxRally = Math.max(G.ms.maxRally, G.rally);
    if (mySpecial && winner === 'me') G.ms.specials++;
  }
  G.live = false;
  G.serveFlight = false;
  G.phase = 'point';
  G.next = 'serve';
  G.timer = CONFIG.timing.pointDelay;
  landMarker.visible = false;
  const r = G.boss ? bossResult(winner, mySpecial) : pointWon(G.match, winner);
  // 見せ場のあるポイントなら、ミラクル新聞の写真を予約する。撮るのはアップになってから（js/game/render.js）
  if (winner === 'me') {
    reporter.point({
      combo: G.pt?.combo || null,
      special: mySpecial ? specialOf(me).name : null,
      miracle: !!G.pt?.miracle,
      dive: !!G.pt?.dive,
      match: !!r.match,
      rally: G.rally,
    });
  }
  // カメラには取った人が映るので、メッセージもその人を主語にする。相手のミスで決まったときは、理由を下の小さい文字に出す
  const cn = cpu.name;
  const err = /^(アウト|ネット|ダブルフォルト)/.test(text);
  const why = err ? text.replace(/！$/, '') : '';
  const main =
    winner === 'me'
      ? err
        ? 'あなたの ポイント！'
        : text
      : text.includes('エース')
        ? `${cn}の サービスエース！`
        : G.special && G.specialBy === 'cpu'
          ? `${cn}の ${specialOf(cpu).name}！`
          : `${cn}の ポイント！`;
  let sub = '';
  if (r.match) sub = winner === 'me' ? 'しあいに 勝った！' : 'ゲームセット';
  else if (r.game) sub = `${r.broke ? 'ブレーク！ ' : ''}ゲーム ${winner === 'me' ? 'あなた' : cn}`;
  if (r.boss) {
    sub =
      winner === 'me'
        ? r.match
          ? 'ボスを たおした！'
          : `ボスに ${r.boss.dmg} ダメージ！`
        : r.match
          ? 'ハートが なくなった…'
          : `ハートが へった…　のこり ${G.boss.hearts}`;
  }
  showMsg(
    main,
    mySpecial && winner === 'me' ? 'special' : winner === 'me' ? 'good' : 'bad',
    [why, sub].filter(Boolean).join('　'),
  );
  // 取った人は喜び、取られた人は落ちこむ
  const wa = winner === 'me' ? me : cpu;
  const la = winner === 'me' ? cpu : me;
  if (wa.recover <= 0) wa.char.act(Math.random() < 0.5 ? 'pose' : 'cheer');
  // 少ししてから、取った人をアップにする。ボス戦で自分が取ったときは、痛がるボスを映す
  G.closeUp = { who: G.boss && winner === 'me' ? cpu : wa, t: 0 };
  const longRally = G.rally >= 10;
  stadium.cheer(G.special ? 1.5 : r.game || longRally ? 1.2 : 0.8);
  if (r.game || longRally) stadium.wave();
  sfx.crowd(G.special || r.game ? 1.4 : longRally ? 1.2 : 0.8);
  // ボス戦は点数ではなく HP で競うので、試合の終わりだけコールする
  if (!r.boss || r.match) sfx.call(scoreCall(r, winner), 1.3);
  if (r.boss) bossHitFx(r.boss, winner);
  if (la.recover <= 0) la.char.act('sad');
  if (text.includes('エース')) la.char.setFace('surprised', 1.5);
  if (winner === 'me') {
    sfx.win();
    post.pulse(mySpecial ? EFFECTS.bloomSpecial : EFFECTS.bloomPoint, 0.7);
    fx.burst(ball.p, mySpecial || r.game ? 80 : 45, mySpecial ? 1.4 : 1);
    fx.flash(mySpecial ? '#ffd23f' : '#ffffff');
    fx.shake(mySpecial ? 0.4 : 0.15);
    slowmo(0.4, 0.6);
  } else {
    sfx.lose();
  }
  // アドバイスは1つだけ選ぶ。打ち方の選択やミスの原因で決まったポイントならその文、
  // そうでなければ、いちばん多かったタイミングのずれの文にする
  const ls = G.lastShot;
  const myError = winner === 'cpu' && G.hitter === 'me';
  const cpuError = winner === 'me' && G.hitter === 'cpu' && !G.serveFlight;
  const tact =
    myError && !G.serveFlight && ls?.miss && MISS_TIP[ls.miss]
      ? MISS_TIP[ls.miss]
      : cpuError && CPU_MISS_TIP[G.cpuMiss] && !['open', 'attack'].includes(ls?.chance)
        ? CPU_MISS_TIP[G.cpuMiss]
        : !ls
          ? null
          : myError && ls.pinch && ls.line
            ? 'ピンチは クロスへ 返そう{ロボね}！'
            : myError && ls.kind === 'drop' && ls.z > HALF_L - 0.5
              ? 'ドロップは コートの 中から 打とう{ロボね}！'
              : myError && ls.kind === 'lob' && !ls.pinch && ls.chance !== 'offense'
                ? 'ロブは 相手が ネットに 来た ときだ{ロボ}！'
                : winner === 'me' && ls.chance === 'open'
                  ? 'ナイス！ 空いた ところを ねらった{ロボね}！'
                  : winner === 'me' && ls.chance === 'attack'
                    ? 'ナイス！ せめた{ロボね}！'
                    : null;
  G.lastShot = null;
  const worst = Object.entries(G.misses).sort((a, b) => b[1] - a[1])[0];
  // 得点の大きな文字の少しあとに、吹き出しで出す
  const D = CONFIG.navi.delay;
  if ((mySpecial && winner === 'me') || r.match) {
    /* リプレイか試合の結果に進むので、何も言わない */
  } else if (tact) {
    coachSay(tact, tact.startsWith('ナイス') ? 'happy' : 'normal', D, tact.startsWith('ナイス') ? 'nice' : null);
  } else if (worst) coachSay(COACH_TIP[worst[0]], 'normal', D);
  else if (!G.chanceSeen && G.rally >= 3) coachSay('左・右に ふると チャンスだ{ロボ}！', 'happy', D, 'chance');
  $('chance').className = '';
  if (r.match) {
    G.next = 'over';
    G.timer = 2.4;
  } else if (r.game && G.festa) G.next = 'hap'; // おまつりルールの、次のハプニング
  // 必殺ショットで決めたら、リプレイを見せる
  if (mySpecial && winner === 'me' && !SIM) {
    G.afterReplay = G.next;
    G.next = 'replay';
    G.timer = 1.4;
    if (SP_SHOW_ON) {
      // 余韻として、スローにして光のつぶを散らす。2回目からは、リプレイまでの間を短くする
      const A = SP_SHOW.after;
      G.timer = SP_SHOW.replay.wait[(G.ms?.specials || 1) <= 1 ? 0 : 1];
      slowmo(A.slow, A.time);
      specials.sparkle(chargeAt.copy(ball.p).setY(Math.max(0.3, ball.p.y)), specialOf(me).color, A.sparkle, 3.5);
      specials.sparkle(chargeAt.copy(me.pos).setY(1.6 * (me.size || 1)), 0xffd23f, Math.round(A.sparkle / 2), 2.5);
    }
  }
  updateHud();
}
