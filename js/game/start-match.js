// 試合の開始。どのモードも、ここの startMatch から始まる（練習は practice-match.js の startPractice）
import { CONFIG } from '../config.js';
import { HALF_L } from '../ball.js';
import { initSound, sfx } from '../sound.js';
import { createMatch } from '../match.js';
import { newBossHp } from '../bosshp.js';
import { happenFor } from '../happenings.js';
import { SIM } from '../url-params.js';
import { $, TOUCH } from '../dom.js';
import { me, cpu, setChar } from './actors.js';
import { director, orbit, vsHold } from './camera.js';
import { festa, setHap, hideHapBand, showHapBand } from './happening.js';
import { friendLv } from './profile.js';
import { ROSTER, portraits } from './roster.js';
import { camera, post, weather, stage, targets, bossMarks } from './scene-setup.js';
import { sel } from './selection.js';
import { setupServe } from './serve.js';
import { G, play, flow } from './state.js';
import { firstHint, hideStarTip } from '../ui/hints.js';
import { updateHud, showMsg } from '../ui/hud.js';
import { navi, tutorial } from '../ui/navigator.js';
import { reporter } from '../ui/news-view.js';
import { preview } from '../ui/preview.js';
import { screens } from '../ui/screen-flow.js';
import { showVS } from '../ui/vs-screen.js';

// 試合を始める。画面を閉じ、キャラと記録を用意し、対戦前の画面（VS）を出してからサーブに移る。
// format は試合の長さ（game1・game3・set1）。opt はモードごとの指定で、フリー対戦では null。
//   floor           タワーの階（js/stages.js の TOWER の1行）
//   cup、surv       トーナメントとサバイバルの進み具合
//   me、meVariant   自分のキャラと、へんしんチケットの姿。省くと選んでいるキャラ
//   cpu、variant    CPU のキャラと、ボスの姿
//   lv              CPU の強さ。省くと選んでいる強さ
//   cpuGear         CPU のギア { racket, shoes }。タワーでは floor.gear を使う
//   bgm             'boss' なら、最初からボスの曲を流す
//   warn            true なら、ボス登場の警告を出す。タワーのボスの階では、指定がなくても出す
//   happen          起こすハプニング（js/happenings.js のキー）
//   gear            自分のギア。?sim=1 のときだけ使う
export function startMatch(format, opt = null) {
  if (!SIM) initSound();
  setMode(format, opt);
  const warn = !!play.tower?.boss || !!opt?.warn;
  startMatchBgm(opt, warn);
  setHap(null);
  hideHapBand();
  G.hapPlayed = false;
  G.festa = !opt && festa;
  const hapKey = pickHappening(opt);
  screens.hide();
  director.cancel();
  flow.swoop = null;
  // 対戦前の画面のあいだ、カメラを今の位置に止めておく
  vsHold.pos.copy(orbit.pos);
  vsHold.look.copy(orbit.look);
  G.closeUp = null;
  G.paused = false;
  $('shotBtns').style.display = 'none';

  const meKey = opt?.me || sel.me;
  const cpuKey = pickCpu(opt);
  standAtBaseline();
  setupActors(meKey, cpuKey, opt);
  paintFaces(meKey, cpuKey);
  const first = Math.random() < 0.5 ? 'me' : 'cpu';
  G.match = createMatch(format, first);
  setupBoss(cpuKey);
  post.recheck();
  resetGauges();
  resetMatchRecord();
  reporter.start();
  navi.hide();
  // ロボマルが試合に出ているときは、案内役を別のキャラに代える
  navi.setCast([meKey, cpuKey]);
  G.phase = 'vs';
  updateHud();

  const begin = () => beginServe(first);
  // 早送り（?sim=1）では、警告・対戦前の画面・ハプニングの帯を飛ばす
  if (SIM) {
    weather.start();
    if (hapKey) setHap(hapKey);
    begin();
    return;
  }
  const vs = () =>
    showVS(() => {
      $('shotBtns').style.display = TOUCH ? 'block' : 'none';
      weather.start();
      if (hapKey) showHapBand(hapKey, G.festa, begin);
      else begin();
    });
  if (warn) showWarn(vs);
  else vs();
}

// 遊ぶモードを切りかえる。直前が練習なら、その表示も片づける
function setMode(format, opt) {
  play.format = format;
  play.tower = opt?.floor || null;
  play.cup = opt?.cup || null;
  play.surv = opt?.surv || null;
  play.practice = null;
  G.practice = null;
  targets.show(false);
  document.body.classList.remove('practicing', 'tutoring');
  tutorial.stop();
}

// サイレンを聞かせるため、警告を出すときは曲を止めておき、警告のあとにボスの曲を流す。
// マッチポイントで曲が変わる処理は updateHud にある
function startMatchBgm(opt, warn) {
  G.bossBgm = !!play.tower?.boss || opt?.bgm === 'boss';
  const bgm = G.bossBgm ? 'boss' : 'match';
  sfx.bgm(warn ? null : bgm, { vol: CONFIG.sound.matchBgm });
}

// サバイバルなどは opt.happen、フリー対戦はおまつりルールのときだけ抽選で決める
function pickHappening(opt) {
  if (opt) return opt.happen || null;
  return G.festa ? happenFor(stage.state.court) : null;
}

// おまかせのときは、まだなかまになっていないキャラも含めて選ぶ
function pickCpu(opt) {
  if (opt) return opt.cpu;
  if (sel.cpu !== 'random') return sel.cpu;
  const others = ROSTER.filter((k) => k !== sel.me);
  return others[Math.floor(Math.random() * others.length)];
}

// 台座のキャラを片づけ、2人をコートの両端に立たせる
export function standAtBaseline() {
  preview.on = false;
  me.pos.set(0, 0, HALF_L + 0.6);
  cpu.pos.set(0, 0, -(HALF_L + 0.6));
}

function setupActors(meKey, cpuKey, opt) {
  // へんしんチケットを使っても、なかよしレベルは記録の値のまま
  setChar(me, meKey, opt?.meVariant || null, opt?.meVariant ? friendLv(meKey) : null, SIM ? opt?.gear || null : null);
  setChar(cpu, cpuKey, opt?.variant, null, opt?.cpuGear || opt?.floor?.gear || null);
  // CPU の強さのうち、ステータスにかける分。反応、攻める割合、必殺ショットを返す確率は、使う場所で見る
  play.cpuLevel = opt?.lv || CONFIG.cpuLevels[sel.level];
  cpu.mod.speed *= play.cpuLevel.speed;
  cpu.mod.cpuErr *= play.cpuLevel.error;
  cpu.mod.shotT *= play.cpuLevel.shotTime;
  cpu.mod.dive += play.cpuLevel.dive;
}

// 点数板の顔の絵。ボスや色ちがいのキャラには、同じ色を付ける
function paintFaces(meKey, cpuKey) {
  const variants = Object.keys(CONFIG.variants);
  for (const v of variants) $('icMe').classList.toggle(`v-${v}`, (me.variant || me.skin) === v);
  $('icMe').src = portraits[meKey]?.face || '';
  $('icCpu').src = portraits[cpuKey]?.face || '';
  // 顔の絵は右ききで作ってあるので、左ききなら左右を反転する
  $('icMe').classList.toggle('flip', me.hand === 'L');
  $('icCpu').classList.toggle('flip', cpu.hand === 'L');
  for (const v of variants) $('icCpu').classList.toggle(`v-${v}`, cpu.variant === v);
}

// ボス HP バトル（タワーの中ボス）の準備。点数の代わりに、ボスの HP と自分のハートで勝敗を決める（js/bosshp.js）。
// ほかの試合では、前のボスの表示を片づける
function setupBoss(cpuKey) {
  G.boss = play.tower?.hp ? newBossHp(play.tower.hp) : null;
  if (G.boss) G.match.f = { ...G.match.f, label: 'ボス HP バトル' };
  G.bossCrit = false;
  G.bossZone = false;
  document.body.classList.toggle('bossing', !!G.boss);
  document.body.classList.remove('bossShow');
  $('bhDmg').className = '';
  bossMarks.show(!!G.boss);
  if (G.boss) {
    $('bhFace').src = portraits[cpuKey]?.face || '';
    $('bhFace').className = cpu.variant ? `v-${cpu.variant}` : '';
    $('bhName').textContent = cpu.name;
  }
}

export function resetGauges() {
  G.streak = 0;
  G.charge = 0;
  G.cpuCharge = 0;
  G.cpuWarned = false;
}

// 1試合のあいだ数える記録と、見せたヒントや演出の数
function resetMatchRecord() {
  G.cpuSpecials = 0;
  G.hinted = new Set();
  G.ringTag = false;
  hideStarTip();
  G.spShowN = 0;
  G.spUp = null;
  G.ms = { just: 0, maxRally: 0, specials: 0, miracles: 0, lobdrop: 0, found: [], crits: 0 };
}

// 最初のサーブを始める。ボスが相手なら、戦い方も説明する
function beginServe(first) {
  setupServe();
  showMsg(first === 'me' ? 'あなたの サーブ' : `${cpu.name}の サーブ`, 'info');
  const hintStyle = { mood: 'focus', delay: 1.6, voice: 'careful', once: true };
  if (G.boss) {
    firstHint(
      'bossHp',
      'ボスの HPを 0に したら 勝ち{ロボ}！ オレンジの マトに 当てると 大ダメージ{ロボね}！',
      hintStyle,
    );
  } else if (cpu.variant) {
    firstHint('boss', 'ボスは 強い{ロボ}。ジャストを ねらおう{ロボね}！', hintStyle);
  }
}

// ボス登場の警告。サイレンを鳴らしながらボスを正面から映し、CONFIG.tower.warn 秒たったら done を呼ぶ。
// 小さい子が怖がらないように、短く明るい色で見せる
function showWarn(done) {
  $('warnSub').textContent = `${cpu.name}が あらわれた！`;
  $('warn').className = `show ${cpu.variant || ''}`;
  sfx.siren();
  if (CONFIG.tower.voice) {
    setTimeout(() => {
      if (G.phase === 'vs') sfx.bossVoice();
    }, 1000);
  }
  G.closeUp = { who: cpu, t: CONFIG.cutin.start };
  cpu.lookAt = camera.position;
  cpu.char.act('pose');
  setTimeout(() => {
    $('warn').className = '';
    // 警告のあいだに試合が中止されたら、始めない
    if (G.phase !== 'vs') return;
    G.closeUp = null;
    cpu.lookAt = null;
    sfx.bgm('boss', { vol: CONFIG.sound.matchBgm });
    done();
  }, CONFIG.tower.warn * 1000);
}
