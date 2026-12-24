// 巡回（tour.mjs）で、ページを開く前に端末に入れておく記録
// localStorage のキーは、先頭の machitore. を除いて書く。形は machitore/js/save/profile.js と tickets.js にある

const SETTINGS = { pace: 1.6, cpu: 'fast', guide: 'auto' };

// 少しだけ遊んだ人。初めの画面から通しで遊ぶ部分で使う
export const BEGINNER_STORAGE = {
  zukan: {
    towns: { 'japan:sapporo': 3, 'japan:aomori': 2 },
    shops: {},
    marks: { 'japan:himeji': 1, 'world:paris': 1 },
    wins: 2,
    plays: 5,
  },
  settings: SETTINGS,
};

const seenTwice = (keys) => Object.fromEntries(keys.map((key) => [key, 2]));

const COLLECTION = {
  towns: seenTwice(['japan:sapporo', 'japan:aomori', 'japan:himeji', 'world:paris', 'world:cairo', 'world:tokyo']),
  shops: seenTwice(['japan:sapporo:0', 'japan:aomori:1', 'world:paris:0']),
  marks: seenTwice(['japan:himeji', 'world:paris']),
  items: seenTwice(['dice2', 'charm', 'tic3', 'air']),
  fests: seenTwice(['japan:aomori']),
  locals: seenTwice(['japan:akita', 'japan:aomori', 'world:france']),
  friends: {},
  trios: {},
  wins: 2,
  plays: 5,
};

const RECORDS = {
  best: {
    'japan:1': { w: 45200, name: 'ユウ', char: 'yu', d: '2026/12/20' },
    'world:3': { w: 182300, name: 'リン', char: 'rin', d: '2026/12/21' },
  },
  top: {
    arrived: { v: 4, name: 'ユウ', char: 'yu', d: '2026/12/20' },
    shops: { v: 12, name: 'ユウ', char: 'yu', d: '2026/12/20' },
  },
  log: [
    {
      d: '2026/12/21',
      map: 'japan',
      years: 1,
      coop: 0,
      rank: [
        { c: 'yu', n: 'ユウ', w: 45200, h: true },
        { c: 'gaku', n: 'ガク', w: 30100 },
        { c: 'rin', n: 'リン', w: 22000 },
        { c: 'king', n: 'キング', w: 18000 },
      ],
    },
    { d: '2026/12/20', map: 'world', years: 3, coop: 2, ok: true, rank: [{ c: 'yu', n: 'ユウ', w: 45200, h: true }] },
  ],
  coop: 1,
  abroad: 0,
  rainbow: 1,
  safe: 1,
  dream: 0,
  star: 1,
  perfect: 0,
};

const MY_TOWN = {
  id: 'my1',
  mine: true,
  map: 'japan',
  area: 'nagano',
  name: 'ひみつきち',
  kana: 'ひみつきち',
  lon: 137.9,
  lat: 35.8,
  fact: '「ひみつきち」は、自分で 作った えき。',
  hint: 'だれかが 作った えき',
  shops: [
    ['🍞', 'パンや', 'food', 1],
    ['📚', 'ほんや', 'make', 2],
    ['🎡', 'ゆうえんち', 'sight', 3],
  ],
};

// 何度も遊んだ人。ずかん、記録、メダル、きっぷ、自分で作った駅がある
export const EXPERIENCED_STORAGE = {
  zukan: COLLECTION,
  rec: RECORDS,
  medals: { play1: 1, win1: 1, star1: 1, rainbow: 1, coop: 1 },
  settings: SETTINGS,
  feat: { store: 1, rainbow: 1 },
  tix: { n: 9, all: 14, have: { 'd-berry': 1, 't-sea': 1 }, on: { dice: 'd-berry' } },
  mine: [MY_TOWN],
};
