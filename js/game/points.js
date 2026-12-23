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

// ポイントのあとに、案内役（js/navi.js）が吹き出しで言うひとこと。コーチ ON のときだけ出す。
// {ロボ}・{ロボね} は、話す人の語尾に置きかわる。mood は案内役の表情、voice は案内役の声
const advice = (text) => ({ text, mood: 'normal' });
const praise = (text) => ({ text, mood: 'happy', voice: 'nice' });

// そのポイントでいちばん多かったタイミングのずれ（judgeFeedback の res）ごとのアドバイス
const COACH_TIP = {
  early: advice('もっと 引きつけよう{ロボね}！'),
  late: advice('少し 早めに 打とう{ロボね}！'),
  near: advice('ボールの 横に 立とう{ロボね}！'),
  far: advice('もっと 近づこう{ロボね}！'),
  serveEarly: advice('トスの 一番 上で 打とう{ロボね}！'),
  serveLate: advice('トスが 落ちる 前に 打とう{ロボね}！'),
};
// 自分のミスの原因（js/miss.js の cause）ごとのアドバイス。タイミングが原因のミスには COACH_TIP を使う
const MISS_TIP = {
  power: advice('強く ふりすぎると アウトしやすい{ロボね}！'),
  edge: advice('ライン ぎりぎりは ミスしやすい{ロボね}！'),
  pace: advice('速い 球は 真ん中へ 返そう{ロボね}！'),
  far: advice('早めに 動いて 近くで 打とう{ロボね}！'),
};
// CPU がミスした原因ごとの、ほめる文。自分の打ち方が効いた原因だけを載せ、ほかの原因では何も言わない
const CPU_MISS_TIP = {
  stretch: praise('ナイス！ ふって ミスを さそった{ロボね}！'),
  dive: praise('ナイス！ ふって ミスを さそった{ロボね}！'),
  pace: praise('ナイス！ 強い 球で ミスを さそった{ロボね}！'),
  deep: praise('ナイス！ 深い 球で ミスを さそった{ロボね}！'),
  special: praise('ナイス！ 強い 球で ミスを さそった{ロボね}！'),
  rally: praise('ナイス！ ねばって ミスを さそった{ロボね}！'),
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
  const nameOf = (w) => (w === 'me' ? me : cpu).info.call || (w === 'me' ? 'player' : 'CPU');
  if (r.match) return `Game, set and match, ${nameOf(winner)}`;
  if (r.game) return `Game, ${nameOf(winner)}`;
  const server = currentServer(m);
  const receiver = server === 'me' ? 'cpu' : 'me';
  const a = m.pts[server];
  const b = m.pts[receiver];
  if (m.tiebreak) return `${CALL_NUM[a] ?? a}, ${CALL_NUM[b] ?? b}`;
  if (a >= 3 && b >= 3) return a === b ? 'Deuce' : `Advantage, ${nameOf(a > b ? server : receiver)}`;
  const capitalize = (t) => t[0].toUpperCase() + t.slice(1);
  return a === b ? `${capitalize(CALL_PT[a])} all` : `${capitalize(CALL_PT[a])}, ${CALL_PT[b]}`;
}

// ポイントを終える。winner は取った人（'me' か 'cpu'）、text は画面に出す終わり方の文（「アウト！」など）。
// how は終わり方の種類で、'miss'（ネット、アウト、ダブルフォルト）、'ace'（サービスエース）、'winner'（返せなかった）のどれか。
// 次の場面（サーブ、リプレイ、試合の結果など）を G.next に、そこまでの秒数を G.timer に入れる
export function endPoint(winner, text, how = 'winner') {
  if (!G.live) return;
  bus.emit('pointEnd', { winner, rally: G.rally });
  if (G.practice) return practiceEnd(winner, text, how); // 練習では点数をつけない
  // 自分の必殺ショットの球で終わったか。CPU の必殺ショットがアウトになったときと区別する
  const mySpecial = G.special && G.specialBy === 'me';
  const wonBySpecial = mySpecial && winner === 'me';
  // 決めた回数は、ずかんの記録とトロフィーに使う
  if (wonBySpecial) {
    record.specials = (record.specials || 0) + 1;
    saveRecord();
  }
  if (G.ms) {
    G.ms.maxRally = Math.max(G.ms.maxRally, G.rally);
    if (wonBySpecial) G.ms.specials++;
  }
  G.live = false;
  G.serveFlight = false;
  G.phase = 'point';
  G.next = 'serve';
  G.timer = CONFIG.timing.pointDelay;
  landMarker.visible = false;
  const result = G.boss ? bossResult(winner, mySpecial) : pointWon(G.match, winner);
  // 見せ場のあるポイントなら、ミラクル新聞の写真を予約する。撮るのはアップになってから（js/game/render.js）
  if (winner === 'me') {
    reporter.point({
      combo: G.pt?.combo || null,
      special: wonBySpecial ? specialOf(me).name : null,
      miracle: !!G.pt?.miracle,
      dive: !!G.pt?.dive,
      match: !!result.match,
      rally: G.rally,
    });
  }
  const style = winner === 'me' ? 'good' : 'bad';
  // 相手のミスで決まったときは、理由を下の小さい文字に出す
  const reason = how === 'miss' ? text.replace(/！$/, '') : '';
  const sub = [reason, resultText(winner, result)].filter(Boolean).join('　');
  showMsg(pointTitle(winner, text, how), wonBySpecial ? 'special' : style, sub);
  celebrate(winner, how, result, wonBySpecial);
  // リプレイか試合の結果に進むときは、何も言わない
  const tip = wonBySpecial || result.match ? null : pickAdvice(winner);
  // 得点の大きな文字の少しあとに、吹き出しで出す
  if (tip) coachSay(tip.text, tip.mood, CONFIG.navi.delay, tip.voice);
  G.lastShot = null;
  $('chance').className = '';
  if (result.match) {
    G.next = 'over';
    G.timer = 2.4;
  } else if (result.game && G.festa) G.next = 'hap'; // おまつりルールの、次のハプニング
  if (wonBySpecial && !SIM) prepareReplay();
  updateHud();
}

// 得点の大きな文字。カメラには取った人が映るので、その人を主語にする
function pointTitle(winner, text, how) {
  if (winner === 'me') return how === 'miss' ? 'あなたの ポイント！' : text;
  if (how === 'ace') return `${cpu.name}の サービスエース！`;
  if (G.special && G.specialBy === 'cpu') return `${cpu.name}の ${specialOf(cpu).name}！`;
  return `${cpu.name}の ポイント！`;
}

// 得点の下に出す、ゲームや試合の区切りの文。result は pointWon か bossResult の返り値
function resultText(winner, result) {
  const won = winner === 'me';
  if (result.boss) {
    if (won) return result.match ? 'ボスを たおした！' : `ボスに ${result.boss.dmg} ダメージ！`;
    return result.match ? 'ハートが なくなった…' : `ハートが へった…　のこり ${G.boss.hearts}`;
  }
  if (result.match) return won ? 'しあいに 勝った！' : 'ゲームセット';
  if (result.game) return `${result.broke ? 'ブレーク！ ' : ''}ゲーム ${won ? 'あなた' : cpu.name}`;
  return '';
}

// 2人の動き、観客、音、光。取った人は喜び、取られた人は落ちこむ
function celebrate(winner, how, result, wonBySpecial) {
  const [happy, sad] = winner === 'me' ? [me, cpu] : [cpu, me];
  if (happy.recover <= 0) happy.char.act(Math.random() < 0.5 ? 'pose' : 'cheer');
  // 少ししてから、取った人をアップにする。ボス戦で自分が取ったときは、痛がるボスを映す
  G.closeUp = { who: G.boss && winner === 'me' ? cpu : happy, t: 0 };
  const longRally = G.rally >= 10;
  stadium.cheer(G.special ? 1.5 : result.game || longRally ? 1.2 : 0.8);
  if (result.game || longRally) stadium.wave();
  sfx.crowd(G.special || result.game ? 1.4 : longRally ? 1.2 : 0.8);
  // ボス戦は点数ではなく HP で競うので、試合の終わりだけコールする
  if (!result.boss || result.match) sfx.call(scoreCall(result, winner), 1.3);
  if (result.boss) bossHitFx(result.boss, winner);
  if (sad.recover <= 0) sad.char.act('sad');
  if (how === 'ace') sad.char.setFace('surprised', 1.5);
  if (winner === 'cpu') {
    sfx.lose();
    return;
  }
  sfx.win();
  post.pulse(wonBySpecial ? EFFECTS.bloomSpecial : EFFECTS.bloomPoint, 0.7);
  fx.burst(ball.p, wonBySpecial || result.game ? 80 : 45, wonBySpecial ? 1.4 : 1);
  fx.flash(wonBySpecial ? '#ffd23f' : '#ffffff');
  fx.shake(wonBySpecial ? 0.4 : 0.15);
  slowmo(0.4, 0.6);
}

// ポイントのあとのひとことを1つ選ぶ。なければ null。
// 打ち方の選択やミスの原因で決まったポイントならその文、そうでなければ、いちばん多かったタイミングのずれの文にする
function pickAdvice(winner) {
  const byShot = shotAdvice(winner, G.lastShot);
  if (byShot) return byShot;
  const worst = Object.entries(G.misses).sort((a, b) => b[1] - a[1])[0];
  if (worst) return COACH_TIP[worst[0]];
  if (!G.chanceSeen && G.rally >= 3) {
    return { text: '左・右に ふると チャンスだ{ロボ}！', mood: 'happy', voice: 'chance' };
  }
  return null;
}

// 自分の最後の球（G.lastShot）と、ミスの原因から選ぶひとこと。shot はサーブだけで終わったときは null
function shotAdvice(winner, shot) {
  const myError = winner === 'cpu' && G.hitter === 'me';
  const cpuError = winner === 'me' && G.hitter === 'cpu';
  if (myError && MISS_TIP[shot?.miss]) return MISS_TIP[shot.miss];
  const attacked = shot?.chance === 'open' || shot?.chance === 'attack';
  if (cpuError && CPU_MISS_TIP[G.cpuMiss] && !attacked) return CPU_MISS_TIP[G.cpuMiss];
  if (!shot) return null;
  if (myError) {
    if (shot.pinch && shot.line) return advice('ピンチは クロスへ 返そう{ロボね}！');
    if (shot.kind === 'drop' && shot.z > HALF_L - 0.5) return advice('ドロップは コートの 中から 打とう{ロボね}！');
    if (shot.kind === 'lob' && !shot.pinch && shot.chance !== 'offense') {
      return advice('ロブは 相手が ネットに 来た ときだ{ロボ}！');
    }
  }
  if (winner === 'me' && shot.chance === 'open') return praise('ナイス！ 空いた ところを ねらった{ロボね}！');
  if (winner === 'me' && shot.chance === 'attack') return praise('ナイス！ せめた{ロボね}！');
  return null;
}

// 自分の必殺ショットで決めたら、次の場面の前にリプレイを見せる
function prepareReplay() {
  G.afterReplay = G.next;
  G.next = 'replay';
  G.timer = 1.4;
  if (!SP_SHOW_ON) return;
  // 余韻として、スローにして光のつぶを散らす。2回目からは、リプレイまでの間を短くする
  const { slow, time, sparkle } = SP_SHOW.after;
  G.timer = SP_SHOW.replay.wait[(G.ms?.specials || 1) <= 1 ? 0 : 1];
  slowmo(slow, time);
  specials.sparkle(chargeAt.copy(ball.p).setY(Math.max(0.3, ball.p.y)), specialOf(me).color, sparkle, 3.5);
  specials.sparkle(chargeAt.copy(me.pos).setY(1.6 * (me.size || 1)), 0xffd23f, Math.round(sparkle / 2), 2.5);
}
