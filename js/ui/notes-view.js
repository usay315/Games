// ずかんの「ひみつノート」。試合やカプセルで新しいしくみに出会うと、ページが1つずつ増える
import { BENCH } from '../perf.js';
import { CONFIG } from '../config.js';
import { icon } from '../icons.js';
import { NOTES, NOTE_KEYS, loadNotes, saveNotes } from '../notes.js';
import { SIM } from '../url-params.js';
import { $ } from '../dom.js';
import { zukan } from './zukan-screen.js';

// ページごとの記録。1 は出会ったがまだ開いていない（NEW）、2 は開いた、項目がなければ出会っていない
export const notes = loadNotes();
// しくみに出会ったときに呼ぶ。自動で動かす試合（SIM と BENCH）では記録しない
export function meetNote(key) {
  if (!NOTE_KEYS.has(key) || notes[key] || SIM || BENCH) return;
  notes[key] = 1;
  saveNotes(notes);
}

// NEW のページの key
export const noteFresh = () => NOTES.filter((n) => notes[n.key] === 1).map((n) => n.key);
// ページの文の {cost} などを CONFIG の数字に、{coin} などをアイコンに置きかえる
const noteText = (t) =>
  t.replace(
    /\{(\w+)\}/g,
    (m, k) =>
      ({ cost: CONFIG.capsule.cost, stamp: CONFIG.capsule.stamp.need, keep: CONFIG.news.keep })[k] ??
      (k.length > 1 ? icon(k) : m),
  );
// 一覧の1枚。出会っていないページは「？？？」にする
function noteTile(n) {
  const met = !!notes[n.key];
  const cls = `nt${met ? ' got' : ''}${n.key === zukan.nk && met ? ' on' : ''}${notes[n.key] === 1 ? ' new' : ''}`;
  const name = met ? (n.tile || n.name).split('|').join('<wbr>') : '？？？';
  return `<button class="${cls}" data-nk="${n.key}">${met ? icon(n.icon) : '<i>？</i>'}<b>${name}</b></button>`;
}

// 上に開いているページ、下に全ページの一覧を描く
export function paintNotes() {
  const got = NOTES.filter((n) => notes[n.key]).length;
  const fresh = noteFresh();
  for (const b of document.querySelectorAll('[data-ztab="note"]')) b.classList.toggle('nw', fresh.length > 0);
  if (zukan.tab !== 'note') return;
  const open = NOTES.find((n) => n.key === zukan.nk && notes[n.key]);
  $('znPage').innerHTML = open
    ? `<div class="nh">${icon(open.icon)}<b>${open.name}</b></div><div class="hpic">${open.pic.split(' > ').map(noteText).join('<i>→</i>')}</div>${open.lines.map((l) => `<p>${noteText(l)}</p>`).join('')}`
    : `<div class="nh">${icon('book')}<b>ひみつノート</b></div><p>しあいで 新しい しくみに 出会うと、ページが ふえるよ。</p><p>？？？ を タップすると、出会い方が わかる。</p>`;
  $('znList').innerHTML = `<div class="nc">${got} / ${NOTES.length}</div>${NOTES.map(noteTile).join('')}`;
}

// NEW の印を消す
export function markNoteRead(key) {
  if (notes[key] !== 1) return;
  notes[key] = 2;
  saveNotes(notes);
}

// ページを開く
export function openNote(key) {
  zukan.nk = key;
  markNoteRead(key);
  paintNotes();
}
