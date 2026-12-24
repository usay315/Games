// 月の始まり、決まった月の行事、年に1回の決算と順位
import { CATEGORY_ICON, CATEGORY_NAME, CONFIG, formatMoney } from '../../config.js';
import { sfx } from '../../sound/effects.js';
import { playBgm } from '../../sound/sound.js';
import { monthPop, omikujiBody } from '../../ui/cards.js';
import { rankPanel, settlePanel } from '../../ui/panels/settle.js';
import { seasonNote } from '../../ui/texts.js';
import { nameTag } from '../messages.js';
import { LAST_SPURT_MONTHS, monthsUntilSettle } from '../play-music.js';

// 店の種類ごとの出来事の見出し
const CATEGORY_NEWS = {
  farm: '大{豊作|ほうさく}！',
  fish: '大りょう！',
  food: '行れつが できた！',
  make: 'ちゅうもんが いっぱい！',
  sight: 'おきゃくさんが いっぱい！',
  tech: '大はつめい！',
};

export function createCalendarScenes(context) {
  const { game, state, board, mapData, stage, hud, panel, goalHints, hasHuman } = context;
  const { waits, messages, music, speedControl } = context;

  // 「なぞなぞ」で、今月増えたヒントを伝える。すべて出たら、目的地を地図で光らせる
  async function showNewHint(event) {
    if (!event.known) {
      await messages.tell(`あたらしい ヒント「${goalHints().at(-1)}」`, { emoji: '🕵️' }, 1900);
      return;
    }
    if (state.hints !== CONFIG.riddleHints + 1) return;
    stage.setGoal();
    hud.setGoal();
    hud.goalBar();
    await messages.tell('ヒントが ぜんぶ 出た！ もくてきちが 地図で 光ったよ', { emoji: '🚩' }, 1800);
  }

  // 月の絵に添える説明。季節の変わり目と7月、遊び始めた月だけ出す
  function monthNote(month) {
    if (month === 7) return '夏休み：みんなの {次|つぎ}の さいころが 1こ ふえる';
    return month % 3 === 0 || state.round === 0 ? seasonNote(month) : '';
  }

  function harvestText({ p, shops, total }) {
    const icons = shops.slice(0, 5).map((shopIndex) => board.shops[shopIndex].icon);
    return `${nameTag(state.players[p])} ${icons.join('')} ＋${formatMoney(total)}`;
  }

  return {
    async month(event) {
      stage.season(event.month);
      hud.calendar();
      hud.goalBar();
      sfx.month();
      if (state.opts.riddle && state.round > 0) await showNewHint(event);
      if (state.opts.years === state.year && monthsUntilSettle(event.month) === LAST_SPURT_MONTHS) {
        playBgm('last');
        await messages.shout('のこり 半年！', 1300);
      }
      const note = monthNote(event.month);
      monthPop(panel, event.month, note, speedControl.shorten(note ? 3000 : 1700, 0.5));
    },

    // 旬の月を迎えた店のもうけ
    async harvest(event) {
      sfx.coin(5);
      messages.note(`🌾 <b>${event.month}月の しゅうかく！</b><br>${event.rows.map(harvestText).join('<br>')}`, 3400);
      await waits.pause(250);
    },

    // 順位の低い人への応援のお金
    async cheer(event) {
      sfx.star();
      const rows = event.rows.map((row) => `${nameTag(state.players[row.p])} ＋${formatMoney(row.d)}`);
      messages.note(`📣 <b>おうえん！</b> ${rows.join('　')}`, 3200);
      await waits.pause(250);
    },

    // 店の種類ごとの出来事
    async catday(event) {
      const icon = CATEGORY_ICON[event.cat];
      sfx.coin(5);
      await messages.introduceFeature(
        'cat',
        'もって いる お店の <b>しゅるい</b>で、お金が 入る ことが ある。どの しゅるいを あつめる？',
        icon,
      );
      const title = `${icon} <b>${CATEGORY_NAME[event.cat]} ${CATEGORY_NEWS[event.cat]}</b>`;
      const rows = event.rows.map(
        (row) => `${nameTag(state.players[row.p])} お店${row.shops.length} ＋${formatMoney(row.d)}`,
      );
      messages.note(`${title}<br>${rows.join('<br>')}`, 3400);
      await waits.pause(250);
    },

    async omikuji(event) {
      sfx.fest();
      const body = omikujiBody(state, event.rows);
      await messages.showCard(body, { isHuman: hasHuman(), ms: 3600, className: 'om' });
    },

    async settle(event) {
      playBgm('win');
      sfx.star();
      if (hasHuman()) await settlePanel(panel, game, mapData, event);
    },

    async rank(event) {
      if (hasHuman()) await rankPanel(panel, game, event);
      state.players.forEach((player) => hud.count(player.i, player.money));
      if (!event.last) music.play();
    },
  };
}
