// 地方ごとの曲の楽譜を、その場で作る。音階、楽器、リズムを地方ごとに変えていて、もとにした曲はない。
// 音にするのは tune-render.js。ここは画面も音も使わないので、テストからそのまま呼べる。
//
// メロディーの決まり：強い拍は和音の音、それ以外は前の音のとなりの音。4小節ずつ A、A'、B、A' と並べ、A' は主音で終わる
import { SEASON_OF_MONTH } from '../config.js';

// 音階（主音からの半音の数）
const YO = [0, 2, 5, 7, 9];
const RITSU = [0, 2, 5, 7, 10];
const RYUKYU = [0, 4, 5, 7, 11];
const MIYAKO = [0, 1, 5, 7, 8];
const MAJOR_PENTATONIC = [0, 2, 4, 7, 9];
const MINOR_PENTATONIC = [0, 3, 5, 7, 10];

// 地方の id から曲を引く表。
// [1分間の拍の数, 主音（MIDI の番号）, 音階, 4小節の和音の根音（主音からの半音の数）, メロディーの楽器, 伴奏の型, たいこの型, 乱数の種]
export const TUNES = {
  hokkaido: [92, 67, MAJOR_PENTATONIC, [0, 5, 7, 0], 'flute', 'wide', 'soft', 11],
  tohoku: [96, 62, MINOR_PENTATONIC, [0, 5, 10, 0], 'shami', 'step', 'taiko', 23],
  kanto: [116, 67, YO, [0, 5, 7, 0], 'flute', 'bounce', 'matsuri', 31],
  chubu: [104, 65, YO, [0, 7, 5, 0], 'koto', 'bounce', 'soft', 47],
  kinki: [100, 62, MIYAKO, [0, 5, 7, 0], 'koto', 'step', 'soft', 53],
  chugoku: [102, 64, RITSU, [0, 5, 7, 0], 'shami', 'bounce', 'taiko', 61],
  shikoku: [120, 67, YO, [0, 5, 0, 7], 'shami', 'bounce', 'matsuri', 71],
  kyushu: [112, 60, RYUKYU, [0, 5, 7, 0], 'shami', 'step', 'clap', 83],
  asia: [104, 64, MAJOR_PENTATONIC, [0, 9, 7, 0], 'bell', 'step', 'soft', 97],
  europe: [132, 67, MAJOR_PENTATONIC, [0, 7, 5, 0], 'reed', 'waltz', 'soft', 101],
  africa: [116, 65, MAJOR_PENTATONIC, [0, 5, 7, 0], 'bell', 'poly', 'hand', 113],
  namerica: [118, 67, MAJOR_PENTATONIC, [0, 5, 7, 0], 'pluck', 'bounce', 'clap', 127],
  samerica: [112, 62, MINOR_PENTATONIC, [0, 10, 5, 0], 'flute', 'bossa', 'hand', 131],
  oceania: [98, 65, MAJOR_PENTATONIC, [0, 5, 7, 0], 'pluck', 'wide', 'hand', 149],
};

// 季節ごとに、同じメロディーへ重ねる音。[速さの倍率, 重ねる楽器, 重ねる音の強さ]。夏は楽器の代わりに、祭りのたいこを重ねる
export const SEASON_STYLES = {
  spring: [1.03, 'pluck', 0.3],
  summer: [1.07, 'matsuri', 0.8],
  autumn: [0.96, 'flute', 0.32],
  winter: [0.93, 'bell', 0.34],
};
const SEASON_IDS = ['spring', 'summer', 'autumn', 'winter'];
export const seasonOf = (month) => SEASON_IDS[SEASON_OF_MONTH[month - 1]];

// 1小節のリズム。数は音の長さで、単位は半拍（8分音符）
const RHYTHMS_IN_FOUR = [
  [2, 2, 2, 2],
  [3, 1, 2, 2],
  [2, 1, 1, 4],
  [1, 1, 2, 2, 2],
  [4, 2, 2],
  [3, 3, 2],
];
const RHYTHMS_IN_THREE = [
  [2, 2, 2],
  [4, 2],
  [2, 1, 1, 2],
  [3, 1, 2],
];

// 伴奏の型。[小節の中の位置（半拍）, 和音の何番目の音か（0 は低音）, 長さ（半拍）]
const ACCOMPANIMENTS = {
  wide: [
    [0, 0, 4],
    [2, 1, 2],
    [4, 2, 4],
    [6, 1, 2],
  ],
  step: [
    [0, 0, 2],
    [2, 2, 2],
    [4, 1, 2],
    [6, 2, 2],
  ],
  bounce: [
    [0, 0, 1],
    [2, 1, 1],
    [2, 2, 1],
    [4, 0, 1],
    [6, 1, 1],
    [6, 2, 1],
  ],
  waltz: [
    [0, 0, 2],
    [2, 1, 1],
    [2, 2, 1],
    [4, 1, 1],
    [4, 2, 1],
  ],
  poly: [
    [0, 0, 1],
    [1.5, 1, 1],
    [3, 2, 1],
    [4, 0, 1],
    [5.5, 1, 1],
    [7, 2, 1],
  ],
  bossa: [
    [0, 0, 2],
    [3, 1, 1],
    [3, 2, 1],
    [4, 0, 2],
    [6, 1, 1],
    [7, 2, 1],
  ],
};

// たいこの型。[小節の中の位置（半拍）, 楽器]
const DRUMS = {
  soft: [
    [2, 'tick'],
    [6, 'tick'],
  ],
  taiko: [
    [0, 'don'],
    [3, 'don'],
    [4, 'don'],
    [6, 'tick'],
  ],
  matsuri: [
    [0, 'don'],
    [2, 'tick'],
    [3, 'tick'],
    [4, 'don'],
    [6, 'tick'],
  ],
  clap: [
    [0, 'don'],
    [2, 'clap'],
    [4, 'don'],
    [6, 'clap'],
  ],
  hand: [
    [0, 'don'],
    [1.5, 'tick'],
    [3, 'pon'],
    [4, 'don'],
    [5, 'tick'],
    [6, 'pon'],
    [7, 'pon'],
  ],
};
// 夏の曲に、1小節おきに重ねる祭りのたいこ
const SUMMER_DRUMS = [
  [0, 'don'],
  [1, 'tick'],
  [2, 'don'],
  [3, 'tick'],
  [4, 'don'],
  [5, 'don'],
];

// 楽譜を作る。tuneId は「地方の id」か「地方の id:季節」（kanto:spring など）。
// 返す値は { len 長さ（秒）, notes, scale 音階, key 主音 }。
// notes は { t 始まり（秒）, d 長さ（秒）, m 高さ（MIDI の番号。たいこは 0）, v 強さ（0〜1）, k 楽器 } の配列
export function composeTune(tuneId) {
  const [area, season] = tuneId.split(':');
  const [bpm, key, scale, chordRoots, lead, accompaniment, drum, seed] = TUNES[area];
  const seasonStyle = SEASON_STYLES[season];
  const beat = 60 / (bpm * (seasonStyle ? seasonStyle[0] : 1));
  const beatsPerBar = accompaniment === 'waltz' ? 3 : 4;
  const tune = {
    key,
    scale,
    chordRoots,
    lead,
    accompaniment: ACCOMPANIMENTS[accompaniment],
    drums: DRUMS[drum],
    beat,
    half: beat / 2,
    beatsPerBar,
    halvesPerBar: beatsPerBar * 2,
  };
  const bars = composeMelody(tune, createRandom(seed));
  const notes = bars.flatMap((bar, i) => composeBar(tune, bar, i));
  const len = bars.length * beatsPerBar * beat;
  if (seasonStyle) notes.push(...composeSeasonLayer(tune, season, notes, bars.length, len));
  return { len, notes, scale, key };
}

// 0以上1未満の乱数。種が同じなら、いつも同じ曲になる
function createRandom(seed) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

const barStart = (tune, barIndex) => barIndex * tune.beatsPerBar * tune.beat;

// 音階の degree 番目の音（MIDI の番号）。音階の音の数をこえたら、1オクターブ上がる
function pitchOf({ key, scale }, degree) {
  const step = ((degree % scale.length) + scale.length) % scale.length;
  return key + scale[step] + 12 * Math.floor(degree / scale.length);
}

// その小節の和音。[根音, 3度, 5度] を、主音からの半音の数（0〜11）で返す。3度は音階にある音を選び、なければ5度にする
function chordOf({ scale, chordRoots }, barIndex) {
  const root = chordRoots[barIndex % chordRoots.length] % 12;
  const third = [4, 3].find((interval) => scale.includes((root + interval) % 12)) ?? 7;
  return [root, (root + third) % 12, (root + 7) % 12];
}

// ---------- メロディー ----------

// 16小節のメロディー。小節は { at 位置（半拍）, length 長さ（半拍）, degree 音階の何番目か } の配列
function composeMelody(tune, random) {
  const tonic = tune.scale.length;
  const partA = composePhrase(tune, random, tonic);
  const partB = composePhrase(tune, random, tonic + 2);
  const endingA = endOnTonic(tune, partA);
  return [...partA, ...endingA, ...partB, ...endingA];
}

function composePhrase(tune, random, firstDegree) {
  const rhythms = tune.beatsPerBar === 3 ? RHYTHMS_IN_THREE : RHYTHMS_IN_FOUR;
  const highest = tune.scale.length * 2 - 1;
  const bars = [];
  let degree = firstDegree;
  for (let barIndex = 0; barIndex < 4; barIndex++) {
    const chord = chordOf(tune, barIndex);
    const bar = [];
    let at = 0;
    for (const length of rhythms[Math.floor(random() * rhythms.length)]) {
      const isStrongBeat = at % 4 === 0;
      if (isStrongBeat) degree = nearestChordDegree(tune, random, chord, degree);
      else degree += random() < 0.5 ? 1 : -1;
      degree = Math.max(0, Math.min(highest, degree));
      bar.push({ at, length, degree });
      at += length;
    }
    bars.push(bar);
  }
  return bars;
}

// 前の音の近くにある、和音の音。いつも同じ音にならないように、近さに乱数を足して比べる
function nearestChordDegree(tune, random, chord, previous) {
  let nearest = previous;
  let shortest = Infinity;
  for (let degree = previous - 3; degree <= previous + 3; degree++) {
    if (degree < 0 || degree >= tune.scale.length * 2) continue;
    const interval = (pitchOf(tune, degree) - tune.key + 120) % 12;
    if (!chord.includes(interval)) continue;
    const distance = Math.abs(degree - previous) + random() * 1.5;
    if (distance < shortest) {
      shortest = distance;
      nearest = degree;
    }
  }
  return nearest;
}

// 最後の小節を、主音を長くのばして終わる形に替える
function endOnTonic(tune, phrase) {
  const [first] = phrase.at(-1);
  const ending = [
    { at: 0, length: 2, degree: first.degree },
    { at: 2, length: tune.halvesPerBar - 2, degree: tune.scale.length },
  ];
  return [...phrase.slice(0, -1), ending];
}

// ---------- 音符 ----------

// 1小節分の音符。メロディー、伴奏、たいこの順
function composeBar(tune, bar, barIndex) {
  const { key, half } = tune;
  const start = barStart(tune, barIndex);
  const chord = chordOf(tune, barIndex % 4);
  const bass = key - 24 + chord[0] - (chord[0] > 7 ? 12 : 0);
  const melody = bar.map(({ at, length, degree }) => ({
    t: start + at * half,
    d: length * half * 0.95,
    m: pitchOf(tune, degree),
    v: at ? 0.8 : 1,
    k: tune.lead,
  }));
  const accompaniment = tune.accompaniment.map(([at, chordTone, length]) => ({
    t: start + at * half,
    d: length * half * 1.4,
    m: chordTone ? key - 12 + chord[chordTone] : bass,
    v: chordTone ? 0.34 : 0.62,
    k: chordTone ? 'comp' : 'bass',
  }));
  const drums = composeDrums(tune, tune.drums, start, (at) => (at ? 0.7 : 1));
  return [...melody, ...accompaniment, ...drums];
}

// 3拍子の小節に入らない位置の音は省く
function composeDrums(tune, pattern, start, volumeAt) {
  return pattern
    .filter(([at]) => at < tune.halvesPerBar)
    .map(([at, instrument]) => ({ t: start + at * tune.half, d: 0.2, m: 0, v: volumeAt(at), k: instrument }));
}

// 季節の音。メロディーの音から作るので、もとの曲とぶつからない
function composeSeasonLayer(tune, season, notes, barCount, len) {
  const [, instrument, volume] = SEASON_STYLES[season];
  if (season === 'summer') {
    const oddBars = Array.from({ length: Math.floor(barCount / 2) }, (_, i) => i * 2 + 1);
    return oddBars.flatMap((i) => composeDrums(tune, SUMMER_DRUMS, barStart(tune, i), () => volume));
  }
  const melody = notes.filter((note) => note.k === tune.lead);
  if (season === 'autumn') {
    // 小節の頭の音を、1拍半おくれて1オクターブ下でくり返す
    const delay = tune.beat * 1.5;
    return melody
      .filter((note) => note.v === 1 && note.t + delay < len)
      .map((note) => ({ ...note, t: note.t + delay, m: note.m - 12, v: volume, k: instrument }));
  }
  // 春と冬は、1つおきの音に1オクターブ上を重ねる。春は少しおくらせる
  const delay = season === 'spring' ? tune.half / 2 : 0;
  return melody
    .filter((note, i) => i % 2 === 0 && note.m + 12 <= 100)
    .map((note) => ({
      ...note,
      t: Math.min(len - 0.05, note.t + delay),
      d: Math.min(note.d, 0.5),
      m: note.m + 12,
      v: volume,
      k: instrument,
    }));
}
