// あいさつのスタンプ。人はいつでも押せて、CPU も出来事に合わせてときどき押す。ルールの計算には関わらない
import { $, $$, htmlToElement, faceImage } from '../ui/dom.js';
import { PLAYER_COLORS } from '../characters.js';
import { sfx } from '../sound/sound.js';

// [絵文字, 言葉]。並び順の番号をスタンプの番号として使う
const EMOTES = [
  ['👏', 'すごい！'],
  ['😆', 'やったー！'],
  ['😱', 'うわー！'],
  ['😭', 'ざんねん'],
  ['🙏', 'ありがとう'],
  ['💪', 'まけないぞ'],
  ['🤔', 'どうしよう'],
  ['🚂', 'しゅっぱつ！'],
];
// CPU が出来事に合わせて押すスタンプの番号
export const EMOTE = { great: 0, joy: 1, shock: 2, determined: 5 };

const CPU_INTERVAL_MS = 6000; // CPU のスタンプは、前のスタンプからこの時間が過ぎるまで出さない
const CPU_SILENT_CHANCE = 0.35; // CPU がスタンプを押さない割合
const CPU_DELAY_MS = 500;
const CARD_EMOTE_MS = 2200; // 名前の札の横に出す時間

// floatEmote(playerIndex, html) は、駒の上にスタンプを出す関数
export function createEmotes({ state, hud, progress, floatEmote }) {
  let tray = null; // 開いているスタンプの一覧
  let selected = null; // 一覧で選んでいるプレイヤーの番号
  let lastCpuAt = 0;
  const trayButton = $('[data-t="emo"]', hud.tools);

  // 駒の上と、名前の札の横に出す
  function show(playerIndex, emoteIndex) {
    const [icon, text] = EMOTES[emoteIndex];
    floatEmote(
      playerIndex,
      `<span class="emoB" style="--c:${PLAYER_COLORS[playerIndex]}"><i>${icon}</i>${text}</span>`,
    );
    const card = $(`.pl[data-p="${playerIndex}"]`, hud.root);
    if (!card) return;
    const mark = htmlToElement(`<i class="emoP">${icon}</i>`);
    const cardRect = card.getBoundingClientRect();
    const hudRect = hud.root.getBoundingClientRect();
    mark.style.left = `${Math.min(hudRect.width - 64, cardRect.right - hudRect.left - 14)}px`;
    mark.style.top = `${cardRect.top - hudRect.top + 2}px`;
    hud.root.append(mark);
    setTimeout(() => mark.remove(), CARD_EMOTE_MS);
  }

  function trayHtml(humans) {
    const faces = humans.map((player) => {
      const className = player.i === selected ? 'on' : '';
      const style = `--c:${PLAYER_COLORS[player.i]}`;
      return `<button data-w="${player.i}" style="${style}" class="${className}">${faceImage(player.char)}</button>`;
    });
    const emotes = EMOTES.map(
      ([icon, text], index) => `<button data-e="${index}" data-snd="none"><i>${icon}</i>${text}</button>`,
    );
    const facesHtml = humans.length > 1 ? `<div class="emoW">${faces.join('')}</div>` : '';
    return `<div class="emoT">${facesHtml}<div class="emoL">${emotes.join('')}</div></div>`;
  }

  // 下のボタンに重ならない高さに置く
  function placeTray() {
    const tops = $$('#hud .act > *, #hud .act .chips')
      .map((element) => element.getBoundingClientRect())
      .filter((rect) => rect.height)
      .map((rect) => rect.top);
    if (tops.length) tray.style.bottom = `${Math.max(12, innerHeight - Math.min(...tops) + 8)}px`;
  }

  function onTrayClick(event) {
    const face = event.target.closest('[data-w]');
    if (face) {
      selected = Number(face.dataset.w);
      $$('[data-w]', tray).forEach((button) => button.classList.toggle('on', button === face));
      return;
    }
    const emote = event.target.closest('[data-e]');
    if (emote) {
      sfx.pop();
      show(selected, Number(emote.dataset.e));
      close();
    }
  }

  function close() {
    tray?.remove();
    tray = null;
    trayButton?.classList.remove('on');
  }

  // 一覧を開く。開いていれば閉じる
  function toggle() {
    if (tray) {
      close();
      return;
    }
    const humans = state.players.filter((player) => player.human);
    if (!humans.length) return;
    // 手番を待っているプレイヤーを先に選んでおく
    if (!humans.some((player) => player.i === selected)) {
      selected = (humans.find((player) => player.i !== state.turn) || humans[0]).i;
    }
    trayButton?.classList.add('on');
    tray = htmlToElement(trayHtml(humans));
    tray.onclick = onTrayClick;
    $('#panel').append(tray);
    placeTray();
  }

  // CPU がスタンプを押す。only は押すプレイヤーの番号、except は押さないプレイヤーの番号
  function cpuReact(emoteIndex, { only = null, except = null } = {}) {
    const candidates = state.players.filter(
      (player) => !player.human && player.i !== except && (only == null || player.i === only),
    );
    if (!candidates.length || performance.now() - lastCpuAt < CPU_INTERVAL_MS) return;
    if (Math.random() < CPU_SILENT_CHANCE) return;
    lastCpuAt = performance.now();
    setTimeout(() => {
      if (progress.isDisposed) return;
      show(candidates[Math.floor(Math.random() * candidates.length)].i, emoteIndex);
    }, CPU_DELAY_MS);
  }

  return { toggle, close, cpuReact };
}
