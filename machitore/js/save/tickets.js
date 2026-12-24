// 旅のきっぷ。最後まで遊ぶともらえて、さいころの色、走るときのきらきら、出発の音と取りかえる。
//
// 保存の tix の中身
//   n     持っている枚数
//   all   これまでにもらった枚数の合計
//   have  取りかえた品物。{ 品物の id: 1 }
//   on    使っている品物。{ 種類（k）: 品物の id。使っていなければ空文字 }
import { store } from './storage.js';

// 取りかえられる品物。k は種類（TICKET_KINDS の名前）、cost は必要な枚数。
// さいころの bg は地の色、dot は目の色、one は1の目の色。きらきらの colors は粒の色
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

// 種類ごとの、画面での [絵文字, 名前]
export const TICKET_KINDS = {
  dice: ['🎲', 'さいころの 色'],
  trail: ['✨', '{走|はし}る ときの きらきら'],
  horn: ['📯', '{出発|しゅっぱつ}の 音'],
};

export const tickets = () => ({ n: 0, all: 0, have: {}, on: {}, ...store.get('tix', {}) });

// その種類で、使っている品物。なければ null
export function equippedGoods(kind) {
  const equippedId = tickets().on[kind];
  return TICKET_GOODS.find((goods) => goods.id === equippedId && goods.k === kind) || null;
}

// 枚数を足し、足したあとの枚数を返す
export function addTickets(count) {
  const saved = tickets();
  saved.n += count;
  saved.all += count;
  store.set('tix', saved);
  return saved.n;
}

// 品物と取りかえて、そのまま使う。枚数が足りないときや、もう持っているときは false
export function exchangeTicket(id) {
  const saved = tickets();
  const goods = TICKET_GOODS.find((item) => item.id === id);
  if (!goods || saved.have[id] || saved.n < goods.cost) return false;
  saved.n -= goods.cost;
  saved.have[id] = 1;
  saved.on[goods.k] = id;
  store.set('tix', saved);
  return true;
}

// 品物を使う。もう使っている品物なら、使うのをやめる
export function equip(kind, id) {
  const saved = tickets();
  if (id && !saved.have[id]) return;
  saved.on[kind] = saved.on[kind] === id ? '' : id;
  store.set('tix', saved);
}

const TICKETS_FOR_FINISH = 2;
const TICKETS_FOR_WIN = 2;
const TICKETS_PER_MEDAL = 2;

// 1回の対戦でもらえるきっぷ。[理由, 枚数] の配列で、0枚の理由は入れない。
// 目的地への一番のりと、ミッションは1つにつき1枚。人が操作したプレイヤーがいなければ空
export function earnedTickets(game, newMedalCount = 0) {
  const { state } = game;
  const humans = state.players.filter((player) => player.human);
  if (!humans.length) return [];
  const team = state.over?.team;
  const isWin = team ? team.ok : state.players[state.over.ranking[0].p].human;
  return [
    ['さいごまで {遊|あそ}んだ', TICKETS_FOR_FINISH],
    ['一番のり', humans.reduce((sum, player) => sum + player.arrived, 0)],
    ['ミッション', humans.reduce((sum, player) => sum + player.n.ms, 0)],
    [team ? 'めあて たっせい' : '1{位|い}', isWin ? TICKETS_FOR_WIN : 0],
    ['メダル', newMedalCount * TICKETS_PER_MEDAL],
  ].filter(([, count]) => count);
}
