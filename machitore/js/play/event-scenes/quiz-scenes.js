// クイズの答え合わせと、12月のクイズ大会。問題を出すのは turn-action.js
import { addQuiz } from '../../save/quiz-log.js';
import { sfx } from '../../sound/effects.js';
import { playBgm } from '../../sound/sound.js';
import { cupResultPanel } from '../../ui/panels/party.js';
import { PEST_INFO } from '../../ui/texts.js';
import { EMOTE } from '../emotes.js';
import { nameTag, speakerOf } from '../messages.js';

export function createQuizScenes(context) {
  const { game, state, mapData, stage, hud, panel, progress } = context;
  const { waits, messages, effects, emotes, music, speedControl } = context;

  // 開いている問題に正解と理由を出し、「つぎへ」が押されるまで待って閉じる
  async function revealAnswer(event, warning = '') {
    if (!progress.openQuiz) return;
    messages.talk(`${event.ok ? 'せいかい！' : 'おしい！'}${event.q.why}`, true);
    await progress.openQuiz.reveal(event.choice, event.ok, warning);
    progress.openQuiz.close();
    progress.openQuiz = null;
  }

  async function openCup(event) {
    hud.setAct('');
    speedControl.apply(true);
    sfx.news();
    playBgm('win');
    await messages.shout(
      'クイズ大会！',
      1500,
      `🏆 ${event.year}年目の おわり：みんな 1{問|もん}ずつ。ぜんいん せいかいで おまけ！`,
    );
  }

  async function showCupResult(event) {
    if (event.all) sfx.arrive();
    else sfx.star();
    const result = cupResultPanel(panel, game, event);
    if (event.all) {
      for (const row of event.rows) effects.confetti(stage.tokenFrame(row.p), 30, { speed: 12, life: 1.6 });
    }
    await waits.pause(2800);
    result.close();
    emotes.cpuReact(event.all ? EMOTE.great : EMOTE.determined);
    music.play();
  }

  return {
    // CPU がクイズに答える前の一言
    async quiz(event) {
      const player = state.players[event.p];
      if (player.human || speedControl.isSkipping()) return;
      await messages.tellSilently(`${nameTag(player)}が クイズに ちょうせん中…`, speakerOf(player), 700);
    },

    async answer(event) {
      const player = state.players[event.p];
      const { q: question, ok: isRight } = event;
      if (player.human) {
        addQuiz(mapData.id, player.quizLv, question, isRight);
        const isPestComing = event.why === 'pest' && !isRight;
        const warning = isPestComing ? `<span class="ngT">${PEST_INFO.name}の いたずらが くるぞ…</span>` : '';
        await revealAnswer(event, warning);
        return;
      }
      if (isRight) sfx.right();
      else sfx.wrong();
      if (speedControl.isSkipping()) return;
      const result = isRight ? 'せいかい！' : `ざんねん（${question.choices[question.answer]}）`;
      await messages.tell(
        `${question.text}<br>${nameTag(player)}：${question.choices[event.choice]} → <b>${result}</b>`,
        speakerOf(player),
        2100,
      );
    },

    // クイズ大会。act は open が始まり、answer が1人の答え、end が結果
    async cup(event) {
      if (event.act === 'open') {
        await openCup(event);
        return;
      }
      if (event.act !== 'answer') {
        await showCupResult(event);
        return;
      }
      const player = state.players[event.p];
      if (!player.human || !progress.openQuiz) return;
      addQuiz(mapData.id, player.quizLv, event.q, event.ok);
      await revealAnswer(event);
    },
  };
}
