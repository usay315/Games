// あいさつスタンプ：いつでもだれでも押せる（待っている人も）。CPUもときどき押す。ルールにはかかわらない
import { $, htmlToElement, faceImage } from '../ui/dom.js';
import { PLAYER_COLORS } from '../characters.js';
import { sfx as SE } from '../sound/sound.js';
export const EMOTES = [
  ['👏', 'すごい！'],
  ['😆', 'やったー！'],
  ['😱', 'うわー！'],
  ['😭', 'ざんねん'],
  ['🙏', 'ありがとう'],
  ['💪', 'まけないぞ'],
  ['🤔', 'どうしよう'],
  ['🚂', 'しゅっぱつ！'],
];
export function createEmotes({ state, hud, bubble, alive }) {
  let tray = null;
  let who = null;
  let last = 0;
  const hum = () => state.players.filter((p) => p.human);
  function show(p, k, quiet = false) {
    // 駒の上と、名前のカードのよこに出る
    const [i, t] = EMOTES[k];
    if (!quiet) SE.pop();
    bubble(p, `<span class="emoB" style="--c:${PLAYER_COLORS[p]}"><i>${i}</i>${t}</span>`);
    const c = $(`.pl[data-p="${p}"]`, hud.root);
    if (c) {
      const b = htmlToElement(`<i class="emoP">${i}</i>`);
      const r = c.getBoundingClientRect();
      const h = hud.root.getBoundingClientRect();
      b.style.left = `${Math.min(h.width - 64, r.right - h.left - 14)}px`;
      b.style.top = `${r.top - h.top + 2}px`;
      hud.root.append(b);
      setTimeout(() => b.remove(), 2200);
    }
  }
  function close() {
    tray?.remove();
    tray = null;
    $('[data-t="emo"]', hud.tools)?.classList.remove('on');
  }
  function open() {
    if (tray) return close();
    const h = hum();
    if (!h.length) return null;
    if (!h.some((p) => p.i === who)) who = (h.find((p) => p.i !== state.turn) || h[0]).i;
    $('[data-t="emo"]', hud.tools)?.classList.add('on');
    tray = htmlToElement(
      `<div class="emoT">${h.length > 1 ? `<div class="emoW">${h.map((p) => `<button data-w="${p.i}" style="--c:${PLAYER_COLORS[p.i]}" class="${p.i === who ? 'on' : ''}">${faceImage(p.char)}</button>`).join('')}</div>` : ''}<div class="emoL">${EMOTES.map(([i, t], k) => `<button data-e="${k}" data-snd="none"><i>${i}</i>${t}</button>`).join('')}</div></div>`,
    );
    tray.onclick = (e) => {
      const w = e.target.closest('[data-w]');
      if (w) {
        who = +w.dataset.w;
        tray.querySelectorAll('[data-w]').forEach((b) => b.classList.toggle('on', b === w));
        return;
      }
      const b = e.target.closest('[data-e]');
      if (b) {
        show(who, +b.dataset.e);
        close();
      }
    };
    $('#panel').append(tray);
    const y = [...document.querySelectorAll('#hud .act > *, #hud .act .chips')]
      .map((n) => n.getBoundingClientRect())
      .filter((r) => r.height)
      .map((r) => r.top);
    if (y.length) tray.style.bottom = `${Math.max(12, innerHeight - Math.min(...y) + 8)}px`;
    return null;
  }
  function cpu(k, skip = -1, p = null) {
    // CPUの気もち：つづけては出さない
    const c =
      p != null ? [state.players[p]].filter((q) => !q.human) : state.players.filter((q) => !q.human && q.i !== skip);
    if (!c.length || performance.now() - last < 6000 || Math.random() < 0.35) return;
    last = performance.now();
    setTimeout(() => {
      if (alive()) show(c[Math.floor(Math.random() * c.length)].i, k, true);
    }, 500);
  }
  return { open, close, show, cpu };
}
