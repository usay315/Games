// 旅のきっぷ：さいごまで遊ぶともらえて、さいころ・きらきら・汽笛ととりかえる。お金では買えない（遊んだ分だけ）
import { store } from './profile.js';
export const TICKET_GOODS = [
  {
    id: 'd-berry',
    k: 'dice',
    name: 'いちごの さいころ',
    icon: '🍓',
    cost: 5,
    bg: '#ff6b81',
    dot: '#ffffff',
    one: '#ffe14d',
  },
  {
    id: 'd-sky',
    k: 'dice',
    name: 'そらの さいころ',
    icon: '🩵',
    cost: 5,
    bg: '#5ec8ff',
    dot: '#ffffff',
    one: '#fff27a',
  },
  {
    id: 'd-choco',
    k: 'dice',
    name: 'チョコの さいころ',
    icon: '🍫',
    cost: 8,
    bg: '#7a4a2f',
    dot: '#ffe9cf',
    one: '#ff9ec4',
  },
  {
    id: 'd-night',
    k: 'dice',
    name: 'よぞらの さいころ',
    icon: '🌙',
    cost: 12,
    bg: '#1c2656',
    dot: '#ffd23f',
    one: '#ff7ad9',
  },
  {
    id: 'd-gold',
    k: 'dice',
    name: '金の さいころ',
    icon: '👑',
    cost: 20,
    bg: '#ffc93a',
    dot: '#7a4a00',
    one: '#e63946',
  },
  {
    id: 't-sakura',
    k: 'trail',
    name: 'さくらの きらきら',
    icon: '🌸',
    cost: 6,
    colors: ['#ff9ec4', '#ffd6e6', '#ffffff'],
  },
  { id: 't-sea', k: 'trail', name: 'なみの きらきら', icon: '🌊', cost: 6, colors: ['#4fc3ff', '#b8ecff', '#ffffff'] },
  {
    id: 't-star',
    k: 'trail',
    name: 'ほしの きらきら',
    icon: '🌟',
    cost: 10,
    colors: ['#ffd23f', '#fff6c2', '#ff9f1c'],
  },
  {
    id: 't-rainbow',
    k: 'trail',
    name: 'にじの きらきら',
    icon: '🌈',
    cost: 15,
    colors: ['#ff5d73', '#ffb03b', '#ffe14d', '#5cc46b', '#3b9bff', '#9b6bff'],
  },
  { id: 'h-horn', k: 'horn', name: 'ラッパの 音', icon: '🎺', cost: 6 },
  { id: 'h-bell', k: 'horn', name: 'すずの 音', icon: '🔔', cost: 6 },
  { id: 'h-song', k: 'horn', name: 'メロディーの 音', icon: '🎵', cost: 12 },
];
export const TICKET_KINDS = {
  dice: ['🎲', 'さいころの 色'],
  trail: ['✨', '{走|はし}る ときの きらきら'],
  horn: ['📯', '{出発|しゅっぱつ}の 音'],
};
export const tickets = () => ({ n: 0, all: 0, have: {}, on: {}, ...store.get('tix', {}) });
export const equippedGoods = (k) => TICKET_GOODS.find((g) => g.id === tickets().on[k] && g.k === k) || null;
export function addTickets(n) {
  const t = tickets();
  t.n += n;
  t.all += n;
  store.set('tix', t);
  return t.n;
}
export function exchangeTicket(id) {
  const t = tickets();
  const g = TICKET_GOODS.find((x) => x.id === id);
  if (!g || t.have[id] || t.n < g.cost) return false;
  t.n -= g.cost;
  t.have[id] = 1;
  t.on[g.k] = id;
  store.set('tix', t);
  return true;
}
export function equip(k, id) {
  const t = tickets();
  if (id && !t.have[id]) return;
  t.on[k] = t.on[k] === id ? '' : id;
  store.set('tix', t);
}
// 1回の遊びでもらえる数：さいごまで 2・一番のり 1回 1・ミッション 1つ 1・1位（みんなではめあて）2・あたらしいメダル 1つ 2
export function earnedTickets(game, medalN = 0) {
  const { state } = game;
  const h = state.players.filter((p) => p.human);
  if (!h.length) return [];
  const tm = state.over?.team;
  const win = tm ? tm.ok : state.players[state.over.ranking[0].p].human;
  return [
    ['さいごまで {遊|あそ}んだ', 2],
    ['一番のり', h.reduce((n, p) => n + p.arrived, 0)],
    ['ミッション', h.reduce((n, p) => n + p.n.ms, 0)],
    [tm ? 'めあて たっせい' : '1{位|い}', win ? 2 : 0],
    ['メダル', medalN * 2],
  ].filter((x) => x[1]);
}
