// 地理のクイズ。都道府県（国）、まち、ランドマーク、あいさつ。
//
// どの関数も (board, state, level, areas) を受けとる。areas は出題してよい都道府県（国）で、盤にまちがある所だけ。
// 作れないときは null を返す。乱数を引く順番を変えると、前と同じ種でも別の問題になる
import { withKana, withoutKana } from '../kana.js';
import { choiceCount, createQuestion } from './quiz-question.js';
import { nextRandom, pickOne, shuffle } from './random.js';

const nameOf = (place) => withKana(place.name, place.kana);
const isWorld = (board) => board.id === 'world';
const otherAreas = (board, area) => board.mapData.areas.filter((other) => other !== area);
const sameRegionAreas = (board, area) => otherAreas(board, area).filter((other) => other.region === area.region);

// 不正解の候補にする都道府県（国）。むずかしさ2からは、数が足りれば同じ地方だけにする
function confusingAreas(board, level, area, minCount) {
  const near = sameRegionAreas(board, area);
  return level >= 2 && near.length > minCount ? near : otherAreas(board, area);
}

// 形を見て、どこかを答える
function askShape(board, state, level, areas) {
  const area = pickOne(state, areas);
  return createQuestion(state, level, {
    kind: 'shape',
    key: `shape:${area.id}`,
    text: isWorld(board) ? 'この 形の 国は どこ？' : 'この 形の {都道府県|とどうふけん}は どこ？',
    right: nameOf(area),
    wrongs: confusingAreas(board, level, area, 3).map(nameOf),
    why: `${nameOf(area)}の 形だよ`,
    shape: area.id,
  });
}

// 有名な物から、どこかを答える
function askFamous(board, state, level, areas) {
  const area = pickOne(state, areas);
  const product = pickOne(state, area.famous);
  const productName = withoutKana(product.name);
  const wrongs = otherAreas(board, area).filter((other) => !isKnownFor(board, other, productName));
  const topText = `とれる 数や 作る 数が ${isWorld(board) ? '{世界|せかい}一' : '日本一'}`;
  const question = product.top ? `の ${topText}なのは どこ？` : 'が {名物|めいぶつ}で 知られるのは どこ？';
  return createQuestion(state, level, {
    kind: 'famous',
    key: `famous:${area.id}:${productName}`,
    text: `${product.icon} 「${product.name}」${question}`,
    right: nameOf(area),
    wrongs: wrongs.map(nameOf),
    why: `${product.icon} ${product.name}は ${nameOf(area)}の ${product.top ? '一番の じまん！' : '{名物|めいぶつ}だよ'}`,
  });
}

// 似た名物や、その名物の店がある所は、不正解の選択肢にできない
function isKnownFor(board, area, productName) {
  const hasProduct = area.famous.some((product) => {
    const name = withoutKana(product.name);
    return name.includes(productName) || productName.includes(name);
  });
  if (hasProduct) return true;
  const beginning = productName.slice(0, 3);
  return board.mapData.towns.some(
    (town) => town.area === area.id && town.shops.some((shop) => withoutKana(shop[1]).includes(beginning)),
  );
}

// 県庁所在地、首都
function askCapital(board, state, level, areas) {
  // むずかしさ2からは、県の名前と同じまち（青森県の青森市など）を出さない
  const isObvious = (area) => withoutKana(area.capital).replace(/[市区]$/, '') === area.name.replace(/[都府県]$/, '');
  const candidates = isWorld(board) ? areas : areas.filter((area) => level < 2 || !isObvious(area));
  const area = pickOne(state, candidates.length ? candidates : areas);
  const capitalOf = (place) => withKana(place.capital, place.capitalKana);
  return createQuestion(state, level, {
    kind: 'capital',
    key: `capital:${area.id}`,
    text: isWorld(board)
      ? `${nameOf(area)}の {首都|しゅと}は どこ？`
      : `${nameOf(area)}の {県庁|けんちょう}が ある まちは どこ？`,
    right: capitalOf(area),
    wrongs: confusingAreas(board, level, area, 4).map(capitalOf),
    why: `${nameOf(area)}の ${isWorld(board) ? '{首都|しゅと}' : '{県庁|けんちょう}'}は ${capitalOf(area)}`,
  });
}

// どの地方（州）にあるか
function askRegion(board, state, level, areas) {
  const area = pickOne(state, areas);
  const { regions } = board.mapData;
  const answer = regions.find((r) => r.id === area.region);
  const regionWord = isWorld(board) ? '{州|しゅう}（大きな {陸|りく}の グループ）' : '{地方|ちほう}';
  return createQuestion(state, level, {
    kind: 'region',
    key: `region:${area.id}`,
    text: `${nameOf(area)}は どの ${regionWord}に ある？`,
    right: answer.name,
    wrongs: regions.filter((r) => r !== answer).map((r) => r.name),
    why: `${nameOf(area)}は ${answer.name}に あるよ`,
  });
}

// 地図に立てたピンから、まちの場所を選ぶ
const PIN_LABELS = ['①', '②', '③', '④'];
function askLocate(board, state, level) {
  const towns = builtInTowns(board);
  const town = pickOne(state, towns);
  const distanceTo = (other) => Math.hypot(other.lat - town.lat, other.lon - town.lon);
  const minDistance = minPinDistance(board, level);
  let candidates = towns.filter((other) => other.area !== town.area && distanceTo(other) > minDistance);
  // むずかしさ2からは、近い10か所から選ぶ
  if (level > 1) candidates = candidates.sort((a, b) => distanceTo(a) - distanceTo(b)).slice(0, 10);
  const wrongTowns = shuffle(state, candidates).slice(0, choiceCount(level) - 1);
  if (wrongTowns.length < 2) return null;
  const pins = shuffle(state, [town, ...wrongTowns]);
  return {
    key: `locate:${town.id}`,
    kind: 'locate',
    text: `${nameOf(town)}は 地図の どこ？`,
    choices: pins.map((_, i) => PIN_LABELS[i]),
    answer: pins.indexOf(town),
    why: `${nameOf(town)}は ${nameOf(board.areas[town.area])}に あるよ`,
    pins: pins.map((pin) => pin.id),
  };
}

// ピンどうしの間をあける角度（度）
function minPinDistance(board, level) {
  if (isWorld(board)) return level > 1 ? 14 : 30;
  return level > 1 ? 2.2 : 4;
}

const builtInTowns = (board) => board.townIds.map((id) => board.towns[id]).filter((town) => !town.mine);

// いちばん北（南）にあるまち
function askNorth(board, state, level) {
  const minGap = minLatitudeGap(board, level);
  const picked = [];
  for (const town of shuffle(state, builtInTowns(board))) {
    if (picked.every((other) => Math.abs(other.lat - town.lat) >= minGap && other.area !== town.area)) {
      picked.push(town);
    }
    if (picked.length === choiceCount(level)) break;
  }
  if (picked.length < 3) return null;
  const isNorth = nextRandom(state) < 0.6;
  const sorted = [...picked].sort((a, b) => (isNorth ? b.lat - a.lat : a.lat - b.lat));
  const direction = isNorth ? '北' : '南';
  return createQuestion(state, level, {
    kind: 'north',
    key: `north:${sorted[0].id}:${isNorth}`,
    text: `いちばん ${direction}に ある まちは どこ？`,
    right: nameOf(sorted[0]),
    wrongs: sorted.slice(1).map(nameOf),
    why: `${direction}から じゅんに ${sorted.map(nameOf).join('・')}`,
  });
}

// 見分けられるように、緯度を離す角度（度）
function minLatitudeGap(board, level) {
  if (isWorld(board)) return 9;
  return level > 1 ? 0.7 : 1.5;
}

// ランドマークの写真から、どこかを答える
function askLandmark(board, state, level, areas) {
  const landmarks = (board.mapData.landmarks || []).filter((l) => board.towns[l.town]);
  if (!landmarks.length) return null;
  const inAreas = landmarks.filter((l) => areas.some((area) => area.id === board.towns[l.town].area));
  const picked = pickOne(state, inAreas.length ? inAreas : landmarks);
  const town = board.towns[picked.town];
  const area = board.areas[town.area];
  return createQuestion(state, level, {
    kind: 'landmark',
    key: `landmark:${area.id}`,
    text: isWorld(board)
      ? 'この ランドマークが ある 国は どこ？'
      : 'この ランドマークが ある {都道府県|とどうふけん}は どこ？',
    right: nameOf(area),
    wrongs: confusingAreas(board, level, area, 3).map(nameOf),
    why: `${picked.name}。${nameOf(area)}の ${nameOf(town)}の となりに 立って いるよ（この ゲームの 地図では）`,
    photo: picked.town,
  });
}

// 国旗（世界だけ）
function askFlag(board, state, level, areas) {
  if (!isWorld(board)) return null;
  const area = pickOne(state, areas);
  const wrongAreas = level < 2 ? otherAreas(board, area) : sameRegionAreas(board, area);
  return createQuestion(state, level, {
    kind: 'flag',
    key: `flag:${area.id}`,
    text: 'この {国旗|こっき}は どこの 国？',
    right: nameOf(area),
    wrongs: wrongAreas.map(nameOf),
    why: `${nameOf(area)}の {国旗|こっき}だよ`,
    flag: area.iso2,
  });
}

// あいさつの言葉から、国を答える（世界だけ）
function askHello(board, state, level, areas) {
  if (!isWorld(board)) return null;
  const allAreas = board.mapData.areas;
  // 同じあいさつの国が4つ以上あるもの（英語など）は、なるべく出さない
  const isRare = ({ hello: greeting }) =>
    greeting && allAreas.filter((other) => other.hello?.text === greeting.text).length < 4;
  const candidates = areas.filter(isRare);
  const area = pickOne(state, candidates.length ? candidates : areas);
  const { text, lang } = area.hello;
  const wrongAreas = allAreas.filter((other) => other.hello.text !== text && other.hello.lang !== lang);
  return createQuestion(state, level, {
    kind: 'hello',
    key: `hello:${area.id}`,
    text: `「${text}」は どこの 国の「こんにちは」？`,
    right: nameOf(area),
    wrongs: wrongAreas.map(nameOf),
    why: `${lang}の あいさつだよ`,
  });
}

// 問題の種類ごとの関数。名前は、問題の key の先頭と同じ
export const PLACE_QUIZZES = {
  shape: askShape,
  famous: askFamous,
  capital: askCapital,
  region: askRegion,
  locate: askLocate,
  north: askNorth,
  landmark: askLandmark,
  flag: askFlag,
  hello: askHello,
};
