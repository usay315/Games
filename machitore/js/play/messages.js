// 遊びの途中に出す言葉。大きな字、吹き出し、上に出る知らせ、カード、読み上げ、練習の助言
import { PLAYER_COLORS } from '../characters.js';
import { CONFIG } from '../config.js';
import { learnFeature } from '../save/features.js';
import { checkMedals } from '../save/medals.js';
import { speak } from '../sound/voice.js';
import { card } from '../ui/cards.js';
import { faceImage, htmlToElement, ruby, toast } from '../ui/dom.js';
import { sayBox } from '../ui/hud.js';
import { isBrief } from './speed-control.js';

// 声の長さは実際の時間なので、演出が「みじかく」のときに pause が縮める分を打ち消す
const VOICE_BRIEF_RATE = 1.8;
// CPU の手番に出すカードの表示時間（ミリ秒）
const CPU_CARD_MS = 1500;

// プレイヤーの色を付けた名前
export const nameTag = (player) => `<b style="color:${PLAYER_COLORS[player.i]}">${player.name}</b>`;

// 吹き出しに、話すプレイヤーの顔と色を付けるための設定
export const speakerOf = (player) => ({ char: player.char, color: PLAYER_COLORS[player.i] });

export function createMessages({ panel, floatLayer, stage, waits, speedControl, coach, playLog }) {
  const speechBox = sayBox(panel);
  let coachTip = null;

  // 文を読み上げる。pause に渡す時間（ミリ秒）を返し、読まないときは 0
  function talk(html, isOn = !speedControl.isWatching()) {
    if (!isOn || speedControl.isFast()) return 0;
    return speak(html) * stage.speed * (isBrief() ? VOICE_BRIEF_RATE : 1);
  }

  // 画面の中央に大きな字を出す。small はその下に添える小さい文
  async function shout(html, ms = 1500, small = '') {
    const smallHtml = small ? `<small>${ruby(small)}</small>` : '';
    const element = htmlToElement(`<div class="shout">${ruby(html)}${smallHtml}</div>`);
    panel.append(element);
    await waits.pause(Math.max(ms, talk(`${html}。${small}`)));
    element.remove();
  }

  // 下に吹き出しを出す。look は顔（char）か絵文字（emoji）と、枠の色（color）
  async function tell(html, look = {}, ms = 1500) {
    speechBox.show(html, look);
    await waits.pause(Math.max(ms, talk(html)));
    speechBox.hide();
  }

  // 読み上げのない吹き出し
  async function tellSilently(html, look, ms) {
    speechBox.show(html, look);
    await waits.pause(ms);
    speechBox.hide();
  }

  // 上に出て自動で消える知らせ。進行は待たせない
  function note(html, ms = 2400) {
    if (speedControl.isSkipping()) return;
    talk(html);
    toast(html, speedControl.shorten(ms, 0.6), 'nt');
  }

  // 出来事のカードを出し、時間がたつか、さわると閉じる。初めてでないカード（isFirst が false）は repeatMs で閉じる
  async function showCard(body, { isHuman = true, isFirst = true, ms = 3400, repeatMs = 1700, className = '' } = {}) {
    if (!isHuman && speedControl.isSkipping()) return;
    const opened = card(panel, body, className);
    const humanMs = isFirst ? ms : repeatMs;
    await waits.pause(Math.max(isHuman ? humanMs : CPU_CARD_MS, talk(body, isHuman)));
    opened.close();
  }

  // 新しい遊びを、初めて出たときに1回だけ説明する。説明したら true を返す
  async function introduceFeature(feature, html, emoji) {
    if (!learnFeature(feature)) return false;
    const startedAt = performance.now();
    await tell(`<span class="badge">あたらしい！</span> ${html}`, { emoji }, 4200);
    playLog.addExplanation(performance.now() - startedAt < CONFIG.playLog.quick * 1000);
    return true;
  }

  function hideCoachTip() {
    coachTip?.remove();
    coachTip = null;
  }

  // 練習と初めての遊びで、次にすることを1つ伝える
  function showCoachTip(phase) {
    hideCoachTip();
    const tip = coach?.tip(phase);
    if (!tip) return;
    coachTip = htmlToElement(`<div class="coach">${faceImage('gaku')}<div>${ruby(tip)}</div></div>`);
    floatLayer.append(coachTip);
    talk(tip, true);
  }

  function showNewMedals() {
    for (const medal of checkMedals()) {
      toast(`🏅 <b>メダル</b> ${medal.icon} ${medal.name}`, speedControl.shorten(2600, 0.5));
    }
  }

  return {
    talk,
    shout,
    tell,
    tellSilently,
    note,
    showCard,
    introduceFeature,
    showCoachTip,
    hideCoachTip,
    showNewMedals,
  };
}
