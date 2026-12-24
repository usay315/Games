// 決算（3月の終わり）のパネル。店のもうけと、年の終わりの順位
import { formatMoney } from '../../config.js';
import { PLAYER_COLORS } from '../../characters.js';
import { faceImage, sheet } from '../dom.js';
import { worthChart } from '../chart.js';
import { waitForNext } from './common.js';

// ---------- もうけ ----------
// event は settle の出来事。rows はプレイヤーごとの結果で、項目は次のとおり（お金は万円）
//   p 番号、income 店のもうけ、best いちばんもうけた店の番号（なければ -1）、
//   lead リーダーになった地方の id、leadMoney リーダー賞、bank 貯金の利子、debt 借金の利子（負の数）
export function settlePanel(root, { state, board }, mapData, event) {
  const total = (row) => row.income + row.leadMoney;
  const rows = [...event.rows]
    .sort((a, b) => total(b) - total(a))
    .map((row) => settleRow(state.players[row.p], row, board.shops[row.best], mapData));
  const panel = sheet(
    root,
    [
      `<h2 class="ctr">📒 ${event.year}年目の けっさん</h2>`,
      '<p class="ctr sub">1年間 お店が がんばって もうけた お金が 入るよ</p>',
      `<div class="rank">${rows.join('')}</div>`,
    ].join(''),
  );
  return waitForNext(panel);
}

function settleRow(player, row, bestShop, mapData) {
  const leaderNames = row.lead.map((regionId) => mapData.regions.find((region) => region.id === regionId).name);
  return [
    `<div class="rk1 set" style="--c:${PLAYER_COLORS[row.p]}">${faceImage(player.char)}`,
    `<div><span class="hd">${player.name}</span>`,
    `<small>${bestShop ? `いちばんの お店 ${bestShop.icon}${bestShop.name}` : 'お店は まだ ない'}</small>`,
    row.lead.length ? `<small>👑 リーダー：${leaderNames.join('・')}</small>` : '',
    `</div><div class="w">＋${formatMoney(row.income)}`,
    row.leadMoney ? `<small>👑 リーダー{賞|しょう} ＋${formatMoney(row.leadMoney)}</small>` : '',
    row.bank ? `<small>🐷 ちょきん ＋${formatMoney(row.bank)}</small>` : '',
    row.debt ? `<small class="ngT">りし ${formatMoney(row.debt)}</small>` : '',
    '</div></div>',
  ].join('');
}

// ---------- 順位 ----------
// event は rank の出来事。ranking は game.ranking()、team は game.team()、last は最後の年か
export function rankPanel(root, game, event) {
  const panel = sheet(
    root,
    [
      `<h2 class="ctr">🏅 ${event.year}年目が {終|お}わった ところの じゅんい</h2>`,
      rankRows(game, event.ranking),
      event.team ? teamBar(event.team) : '',
      '<p class="ctr sub"><b>そうしさん</b>＝ もっている お金 ＋ お店の ねだん</p>',
      worthChart(event.history),
    ].join(''),
  );
  return waitForNext(panel, event.last ? 'けっかを 見る ▶' : '{次|つぎ}の 年へ ▶');
}

export function rankRows({ state }, ranking) {
  const rows = ranking.map((row, i) => {
    const player = state.players[row.p];
    return [
      `<div class="rk1" style="--c:${PLAYER_COLORS[row.p]}"><span class="no">${i + 1}</span>${faceImage(player.char)}`,
      `<div><span class="hd">${player.name}</span><small>お金 ${formatMoney(row.money)}・お店 ${row.shops}こ</small></div>`,
      `<div class="w">${formatMoney(row.worth)}</div></div>`,
    ].join('');
  });
  return `<div class="rank">${rows.join('')}</div>`;
}

// みんなで遊ぶ時の目標。sum は全員の総資産、target は目標の額
export function teamBar({ sum, target }) {
  const percent = Math.min(100, (sum / target) * 100);
  return `<div class="teamB"><div><b>🤝 みんなの めあて</b><span>${formatMoney(sum)} ／ ${formatMoney(target)}</span></div><i><s style="width:${percent}%"></s></i></div>`;
}
