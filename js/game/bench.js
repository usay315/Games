// 重さの表示（?perf=1）と、自動で打ち合って重さを測るベンチ（?bench=1）。計測そのものは js/perf.js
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

// ベンチのとき、自分の操作を代わりに行う。走るのは移動アシストに任せ、ボールが近づいたら打つ。
// 毎回同じような試合になるように、コースは左・中央・右・中央の順にくり返す
const bot = { t: 0, n: 0 };
export function benchBot(dt) {
  if (!G.match || G.paused) return;
  if (!G.assist) {
    G.assist = true;
    updateHud();
  }
  const lane = [-1, 0, 1, 0][bot.n % 4];
  const shot = () => {
    bot.n++;
    return { aim: lane * 0.7, lane, power: 0.5, kind: 'spin' };
  };
  const myServe = currentServer(G.match) === 'me';
  if (G.phase === 'serve' && myServe) {
    if ((bot.t += dt) > 0.8) {
      bot.t = 0;
      onShot(shot());
    }
    return;
  }
  bot.t = 0;
  if (G.phase === 'toss' && myServe) {
    if (G.clock - G.tossAt >= tossApex()) onShot(shot());
    return;
  }
  if (G.phase === 'rally' && G.live && G.hitter === 'cpu' && !me.pending && !G.prov && ball.v.z > 0.5) {
    const t = (me.pos.z - ball.p.z) / ball.v.z;
    if (t > 0 && t < PLAYER.swingWindow * 0.7) onShot(shot());
  }
}

// 今の場面の名前。重さの記録は、場面ごとに分けて集計される
function sceneName() {
  if (G.match && PLAYING.includes(G.phase)) return '試合';
  if (G.phase === 'replay') return 'リプレイ';
  return screens.current || (G.match ? '試合の あいだ' : 'その他');
}

export function initBench() {
  if (PERF) {
    const debugInfo = renderer.getContext().getExtension('WEBGL_debug_renderer_info');
    const gpu = debugInfo ? renderer.getContext().getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : '';
    startPerf({
      scene: sceneName,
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
  // 決まった組み合わせの試合をすぐに始める。条件は URL で変えられ（js/perf.js の BENCH_OPT）、
  // 存在しないキャラを指定したときは、自分はユウ、CPU はガクになる。
  // 測りおわったら一時停止するだけで、試合の結果は保存しない
  if (BENCH) {
    stage.set({ court: BENCH_OPT.court, weather: BENCH_OPT.weather }).finally(() =>
      startMatch(BENCH_OPT.format, {
        me: CHARACTERS[BENCH_OPT.me] ? BENCH_OPT.me : 'yu',
        cpu: CHARACTERS[BENCH_OPT.cpu] && BENCH_OPT.cpu !== MY ? BENCH_OPT.cpu : 'gaku',
      }),
    );
  }
}
