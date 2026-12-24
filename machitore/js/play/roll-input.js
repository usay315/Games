// 手番の最初の入力。さいころを振るか、カプセルを使うか、嵐に備えるか、お金を分けるかを選ぶ
import { formatMoney } from '../config.js';
import { store } from '../save/storage.js';
import { toast } from '../ui/dom.js';
import { itemsPanel } from '../ui/panels/items.js';
import { givePanel } from '../ui/panels/party.js';
import { WEATHER, missionLine, regionName, PEST_INFO } from '../ui/texts.js';

export function createRollInput(context) {
  const { game, state, board, mapData, hud, panel, progress, coach, isPanelOpen } = context;

  function prepButton({ kind, region, cost, can }) {
    const detail = `${WEATHER[kind][0]} ${regionName(mapData, region)}・${cost ? formatMoney(cost) : 'ただ'}`;
    return `<button data-a="prep" ${can ? '' : 'disabled'}>☂️ そなえる<small>${detail}</small></button>`;
  }

  // ふつうは使わない行動のボタン。今できるものだけを出す
  function chipsHtml() {
    const { prep, give } = game.options();
    const buttons = [];
    if (prep) buttons.push(prepButton(prep));
    if (give) buttons.push('<button data-a="give">🤝 お金を わける</button>');
    return buttons.length ? `<div class="chips">${buttons.join('')}</div>` : '';
  }

  // 目的地に着くのに要る出目。needed は、出目の補正を引いたあとの歩数
  function reachText(needed, diceCount) {
    if (needed <= 1) return 'どの 目でも {着|つ}く';
    if (needed > 6 || diceCount > 1) return `ごうけい <b class="in">${needed}</b> いじょうで {着|つ}く`;
    return `<b class="in">${needed}</b>${needed < 6 ? ' いじょうの 目' : 'の 目'}で {着|つ}く`;
  }

  // さいころの出目に足し引きする数（ノリノリで増え、ふしぎな石で減る）の説明
  function modifierText(modifier) {
    if (!modifier) return '';
    return `（${modifier > 0 ? `🎵 ＋${modifier}` : `🪨 −${-modifier}`}）`;
  }

  function infoText(player, modifier) {
    if (player.fx.slow) return '🐌 さいころ はんぶん';
    if (modifier > 0) return `🎵 ノリノリ！ さいころ ＋${modifier}（あと ${player.fx.nori}か月）`;
    if (modifier < 0) return `🪨 石が {重|おも}くて さいころ −${-modifier}`;
    if (player.ms) return `📌 ${missionLine(player.ms, board)}`;
    return `${state.month}月・${player.name}の ばん`;
  }

  // ボタンの横の一言。カラッポン、目的地までの近さ、1年のもうけの順に、大事なものを1つ出す
  function infoHtml(player, diceCount) {
    if (state.pest.on === player.i) {
      const text = state.pest.sleep ? 'いまは ねむって いる' : 'すれちがうと うつせるよ';
      return `<b>👛 ${PEST_INFO.name}つき！</b><span>${text}</span>`;
    }
    const modifier = game.party.mod(player.i);
    if (game.goalKnown() && !player.fx.slow) {
      const distance = game.dist(state.goal, player.at);
      const needed = distance - modifier;
      if (needed <= 6 * diceCount) {
        return `<b>🚩 あと ${distance}マス！</b><span>${reachText(needed, diceCount)}${modifierText(modifier)}</span>`;
      }
    }
    const income = game.shopsOf(player.i).reduce((sum, shopIndex) => sum + game.income(shopIndex), 0);
    return `<b>1年の もうけ ${formatMoney(income)}</b><span>${infoText(player, modifier)}</span>`;
  }

  function rollHtml(player) {
    const diceCount = 1 + (player.fx.pass ? 1 : 0) + (player.fx.dice || 0);
    const diceText = diceCount > 1 ? ` ×${diceCount}` : '';
    return [
      chipsHtml(),
      `<button class="btn sun" data-a="bag">🎒<span>カプセル<small>${player.items.length}こ</small></span></button>`,
      `<button class="btn red big pulse" data-a="roll">🎲 さいころ${diceText}</button>`,
      `<div class="info slim">${infoHtml(player, diceCount)}</div>`,
    ].join('');
  }

  // 押されたボタンに応じた行動を返す。画面を開いて選ばずに閉じたときは null
  async function actionFor(button) {
    if (button === 'roll') return { type: 'roll' };
    if (button === 'prep') return { type: 'prep' };
    if (isPanelOpen()) return null;
    if (button === 'bag') {
      const choice = await itemsPanel(panel, game);
      return choice ? { type: 'item', ...choice } : null;
    }
    if (button === 'give') return givePanel(panel, game);
    return null;
  }

  function showFirstRollHint() {
    const seen = store.get('seen', {});
    if (coach || seen.roll) return;
    store.set('seen', { ...seen, roll: 1 });
    toast(`🎲 さいころを ふって、🚩もくてきちを めざそう！`, 3600);
  }

  // 行動が決まったら返す。中止されたときは null
  return function askRoll(playerIndex) {
    return new Promise((resolve) => {
      const buttons = hud.setAct(rollHtml(state.players[playerIndex]));

      function finish(action) {
        document.removeEventListener('keydown', onKey);
        hud.setAct('');
        resolve(action);
      }
      function onKey(event) {
        if ((event.key !== ' ' && event.key !== 'Enter') || isPanelOpen()) return;
        event.preventDefault();
        finish({ type: 'roll' });
      }
      document.addEventListener('keydown', onKey);
      buttons.onclick = async (event) => {
        const action = await actionFor(event.target.closest('[data-a]')?.dataset.a);
        if (action) finish(action);
      };
      progress.cancelInput = () => {
        progress.cancelInput = null;
        finish(null);
      };
      showFirstRollHint();
    });
  };
}
