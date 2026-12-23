// 試合の開始。どのモードも startMatch から始まる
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

// opt（タワー）：{ floor（TOWER の1行）, cpu（あいて）, variant（ダーク・ゴールド）, lv（CPU のつよさ）, me・meVariant（へんしんチケット） }
//   （トーナメント）：{ cup（トーナメント）, me（じぶんの キャラ）, meVariant, cpu, lv, bgm: 'boss'（けっしょう） }
//   （サバイバル）：{ surv（サバイバル）, me, meVariant, cpu, variant, lv, bgm: 'boss'・warn: true（ボス：らんにゅうの 演出） }
//   cpuGear：CPU の ギア { racket, shoes }（G-2b。トーナメント・サバイバル。タワーは floor.gear）
export function startMatch(format, opt = null) {
  if (!SIM) initSound(); // バランス監査は 音なし（音の 関数は 何も しない）
  play.tower = opt?.floor || null;
  play.cup = opt?.cup || null;
  play.surv = opt?.surv || null;
  play.practice = null;
  G.practice = null;
  targets.show(false);
  document.body.classList.remove('practicing', 'tutoring');
  tutorial.stop();
  G.bossBgm = !!play.tower?.boss || opt?.bgm === 'boss';
  // 試合の BGM（効果音より小さく。マッチポイントで もりあがる曲へ：updateHud）。ボスは、らんにゅうの サイレンのあとで ボスの曲
  //   トーナメントの けっしょうは、はじめから ボスの曲
  const warn = !!play.tower?.boss || !!opt?.warn; // ボスの らんにゅう（サイレンの あとで ボスの 曲）
  sfx.bgm(warn ? null : G.bossBgm ? 'boss' : 'match', { vol: CONFIG.sound.matchBgm });
  play.format = format;
  // イベント球：サバイバルは ルーレットで きまった もの（opt.happen）。フリーたいせんは おまつりルールの とき ミニ ルーレット。ほかは なし
  setHap(null);
  hideHapBand();
  G.hapPlayed = false;
  G.festa = !opt && festa;
  const hapKey = opt ? opt.happen || null : G.festa ? happenFor(stage.state.court) : null;
  screens.hide();
  director.cancel();
  flow.swoop = null;
  vsHold.pos.copy(orbit.pos);
  vsHold.look.copy(orbit.look); // VS の間は いまの カメラのまま
  G.closeUp = null;
  G.paused = false;
  $('shotBtns').style.display = TOUCH ? 'block' : 'none';
  $('shotBtns').style.display = 'none';
  const keys = ROSTER.filter((k) => k !== sel.me); // おまかせ：CPU は 12人 みんな（まだ なかまに なっていない キャラも 相手には 出る）
  const cpuKey = opt ? opt.cpu : sel.cpu === 'random' ? keys[Math.floor(Math.random() * keys.length)] : sel.cpu;
  preview.on = false;
  me.pos.set(0, 0, HALF_L + 0.6);
  cpu.pos.set(0, 0, -(HALF_L + 0.6));
  const meKey = opt?.me || sel.me;
  setChar(me, meKey, opt?.meVariant || null, opt?.meVariant ? friendLv(meKey) : null, SIM ? opt?.gear || null : null); // へんしんチケット：なかよし Lv は そのまま・ギア：バランス監査で ためす もの
  for (const v of Object.keys(CONFIG.variants)) $('icMe').classList.toggle(`v-${v}`, (me.variant || me.skin) === v); // いろちがい（K-1）も 顔の 色
  setChar(cpu, cpuKey, opt?.variant, null, opt?.cpuGear || opt?.floor?.gear || null);
  // CPUのつよさ：走る速さ・ブレ・球の速さ・飛びこみ（反応・攻め・必殺を返す確率は使うところで）
  play.cpuLevel = opt?.lv || CONFIG.cpuLevels[sel.level];
  cpu.mod.speed *= play.cpuLevel.speed;
  cpu.mod.cpuErr *= play.cpuLevel.error;
  cpu.mod.shotT *= play.cpuLevel.shotTime;
  cpu.mod.dive += play.cpuLevel.dive;
  $('icMe').src = portraits[meKey]?.face || '';
  $('icCpu').src = portraits[cpuKey]?.face || '';
  $('icMe').classList.toggle('flip', me.hand === 'L'); // 顔写真は右ききで撮ってある。左ききは左右反転
  $('icCpu').classList.toggle('flip', cpu.hand === 'L');
  for (const v of Object.keys(CONFIG.variants)) $('icCpu').classList.toggle(`v-${v}`, cpu.variant === v); // ボスの顔の色
  const first = Math.random() < 0.5 ? 'me' : 'cpu';
  G.match = createMatch(format, first);
  // ⑤ ボス HP バトル（タワーの ちゅうボス）：点の かわりに ボスの HP と じぶんの ハート（js/bosshp.js）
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
  post.recheck();
  G.streak = 0;
  G.charge = 0;
  G.cpuCharge = 0;
  G.cpuWarned = false;
  G.cpuSpecials = 0; // この試合で CPU が ひっさつを 打った 回数（1回めは ミラクルカウンターの ヒントを 出す）
  G.hinted = new Set();
  G.ringTag = false;
  hideStarTip(); // はじめての ひとことは 1しあいに 1回まで（js/config.js の hints）
  // この試合の きろく（けっかの ひとことで ほめる）：ジャスト・いちばん ながい ラリー・ひっさつで とった 点・ミラクル・うまく いった ロブ／ドロップ
  G.spShowN = 0;
  G.spUp = null; // VS-4b：この 試合の 自分の ひっさつの 数（はじめは 長く 見せる）
  G.ms = { just: 0, maxRally: 0, specials: 0, miracles: 0, lobdrop: 0, found: [], crits: 0 }; // found：この しあいで はっけんした 合体ワザ・crits：ボスの マトに あてた かず
  reporter.start(); // ミラクル新聞：この しあいの 写真を あつめなおす
  navi.hide();
  navi.setCast([meKey, cpuKey]); // ロボマルが 試合に 出ているときは、かわりの 人が 話す
  G.phase = 'vs';
  updateHud();
  const begin = () => {
    setupServe();
    showMsg(first === 'me' ? 'あなたの サーブ' : `${cpu.name}の サーブ`, 'info');
    if (G.boss) {
      firstHint('bossHp', 'ボスの HPを 0に したら 勝ち{ロボ}！ オレンジの マトに 当てると 大ダメージ{ロボね}！', {
        mood: 'focus',
        delay: 1.6,
        voice: 'careful',
        once: true,
      });
    } // はじめての ボス HP バトル
    else if (cpu.variant) {
      firstHint('boss', 'ボスは 強い{ロボ}。ジャストを ねらおう{ロボね}！', {
        mood: 'focus',
        delay: 1.6,
        voice: 'careful',
        once: true,
      });
    } // はじめての ボス（タワー）
  };
  if (SIM) {
    weather.start();
    if (hapKey) setHap(hapKey);
    begin();
    return;
  } // バランス監査：らんにゅう・VS・帯を とばして すぐ サーブ
  const vs = () =>
    showVS(() => {
      $('shotBtns').style.display = TOUCH ? 'block' : 'none';
      weather.start(); // ハプニング天気の かぜ：試合の はじめの 風
      if (hapKey) {
        showHapBand(hapKey, G.festa, begin);
      } // イベント球：帯（おまつりルールは ミニ ルーレット）→ サーブ
      else begin();
    });
  if (warn) showWarn(vs);
  else vs();
}

// ボスの らんにゅう：「けいこく！」とサイレン → ボスを正面のアップで（決めポーズ・「チャレンジャー！」）→ VS
//   小さい子が こわがらないよう、短く・明るい色で（CONFIG.tower.warn 秒）
function showWarn(done) {
  $('warnSub').textContent = `${cpu.name}が あらわれた！`;
  $('warn').className = `show ${cpu.variant || ''}`;
  sfx.siren();
  if (CONFIG.tower.voice) {
    setTimeout(() => {
      if (G.phase === 'vs') sfx.bossVoice();
    }, 1000);
  }
  G.closeUp = { who: cpu, t: CONFIG.cutin.start }; // カットインのカメラで、ボスを正面から
  cpu.lookAt = camera.position;
  cpu.char.act('pose');
  setTimeout(() => {
    $('warn').className = '';
    if (G.phase !== 'vs') return; // やめた
    G.closeUp = null;
    cpu.lookAt = null;
    sfx.bgm('boss', { vol: CONFIG.sound.matchBgm });
    done();
  }, CONFIG.tower.warn * 1000);
}
