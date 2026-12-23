// 重さの計測（?perf=1）と、自動で打ち合うベンチ（?bench=1）
import { PERF, BENCH, BENCH_OPT, startPerf } from '../perf.js';
import { tossApex } from '../ball.js';
import { CHARACTERS } from '../characters.js';
import { currentServer } from '../match.js';
import { MY } from '../mychar.js';
import { CONFIG } from '../config.js';
import { me } from './actors.js';
import { onShot } from './player-shot.js';
import { renderer, post, stage } from './scene-setup.js';
import { startMatch } from './start-match.js';
import { G, PLAYING, ball } from './state.js';
import { updateHud } from '../ui/hud.js';
import { screens } from '../ui/screen-flow.js';

const PLAYER = CONFIG.player;

// ?bench=1（js/perf.js）：じぶんも 自動で 打つ。いどうアシストで 走り、ボールが 来たら ボタンを おした ことに する。
//   コースは じゅんばんに 左・まん中・右・まん中（毎回 同じ 試合に 近く なるように）
const bot = { t: 0, n: 0 };
export function benchBot(dt) {
  if (!G.match || G.paused) return;
  if (!G.assist) {
    G.assist = true;
    updateHud();
  } // いどうアシストで 自動で 動く（ボタンの 文字も ON に）
  const lane = [-1, 0, 1, 0][bot.n % 4];
  const shot = () => {
    bot.n++;
    return { aim: lane * 0.7, lane, power: 0.5, kind: 'spin' };
  };
  const srvMe = currentServer(G.match) === 'me';
  if (G.phase === 'serve' && srvMe) {
    if ((bot.t += dt) > 0.8) {
      bot.t = 0;
      onShot(shot());
    }
    return;
  }
  bot.t = 0;
  if (G.phase === 'toss' && srvMe) {
    if (G.clock - G.tossAt >= tossApex()) onShot(shot());
    return;
  }
  if (G.phase === 'rally' && G.live && G.hitter === 'cpu' && !me.pending && !G.prov && ball.v.z > 0.5) {
    const t = (me.pos.z - ball.p.z) / ball.v.z;
    if (t > 0 && t < PLAYER.swingWindow * 0.7) onShot(shot());
  }
}

export function initBench() {
  // ?perf=1・?bench=1：重さの 板（js/perf.js）。場面の 名前：試合中は「試合」、ほかは 画面の 名前
  if (PERF) {
    const dbg = renderer.getContext().getExtension('WEBGL_debug_renderer_info');
    const gpu = dbg ? renderer.getContext().getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '';
    startPerf({
      scene: () =>
        G.match && PLAYING.includes(G.phase)
          ? '試合'
          : G.phase === 'replay'
            ? 'リプレイ'
            : screens.current || (G.match ? '試合の あいだ' : 'その他'),
      info: () => {
        const q = post.state();
        return {
          label: q.label,
          choice: q.choice,
          ratio: renderer.getPixelRatio(),
          scale: q.scale,
          size: `${renderer.domElement.width}×${renderer.domElement.height}`,
          gpu,
        };
      },
      onBenchDone: () => {
        G.paused = true;
      },
    });
  }
  // ?bench=1：ユウ × ガク・ハードコート・晴れ・1セットを すぐ 始める（せーぶは しない：とちゅうで 止める）
  //   （?me=・?cpu=：動きの 確かめ用に キャラを かえる。いない キャラ・マイせんしゅが ない ときは ユウ × ガク）
  if (BENCH) {
    stage.set({ court: BENCH_OPT.court, weather: BENCH_OPT.weather }).finally(() =>
      startMatch(BENCH_OPT.format, {
        me: CHARACTERS[BENCH_OPT.me] ? BENCH_OPT.me : 'yu',
        cpu: CHARACTERS[BENCH_OPT.cpu] && BENCH_OPT.cpu !== MY ? BENCH_OPT.cpu : 'gaku',
      }),
    );
  }
}
