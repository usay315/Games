// タイトルのうしろで流れるデモ試合
import { solveShot } from '../ball.js';
import { CHARACTERS } from '../characters.js';
import { sfx } from '../sound.js';
import { createDemo } from '../demo.js';
import { $ } from '../dom.js';
import { CONFIG } from '../config.js';
import { me, cpu, setChar } from './actors.js';
import { moveActor, toward, isForehand } from './movement.js';
import { canUse } from './profile.js';
import { ROSTER, portraits } from './roster.js';
import { post, fx, trajectory, specials } from './scene-setup.js';
import { sel } from './selection.js';
import { visibleOnCourt, specialOf, cssHex, curveSide, curveOf, startDive } from './shot.js';
import { kindColor } from './shot-kinds.js';
import { snapBall } from './swing-timing.js';
import { ball } from './state.js';

const EFFECTS = CONFIG.fx;

function demoCast(a, b, text) {
  const el = $('demoCast');
  const face = (k, L) => `<img src="${portraits[k]?.face || ''}" alt=""${L ? ' class="flip"' : ''}>`;
  el.innerHTML = text
    ? `${face(text.who === cpu ? b : a, text.who.hand === 'L')}<em>${text.say}</em>`
    : `${face(a, me.hand === 'L')}<b>${CHARACTERS[a].name}</b><i>VS</i><b>${CHARACTERS[b].name}</b>${face(b, cpu.hand === 'L')}`;
  el.classList.add('show');
}

export let demo;

export function initDemoMatch() {
  demo = createDemo({
    me,
    cpu,
    ball,
    spx: specials,
    fx,
    sfx,
    traj: trajectory,
    kindColor,
    roster: () => ROSTER, // デモは CPU どうし：12人 みんな（まだ なかまに なっていない キャラも 見せる）
    back: () => ({ me: canUse(sel.me) ? sel.me : 'yu' }), // タイトルを はなれたら：自分は えらんだ キャラ（メニューの 台座）
    setChar,
    isFore: isForehand,
    moveActor,
    toward,
    startDive,
    snapBall,
    specOf: specialOf,
    shoot: (a, tx, tz, T, kind) => solveShot(ball.p, tx, tz, T, kind, curveSide(ball.p, tx, tz, curveOf(a, kind))),
    specialFx(a, sk) {
      // ひっさつ：試合と 同じ 光・ゆれ・声（スローは なし）
      sfx.special();
      sfx.voice(a.info.voice, a.cv || a.key, a.pos);
      fx.setSpecial(visibleOnCourt(sk));
      fx.specialHit(ball.p);
      post.pulse(EFFECTS.bloomSpecial, 0.9);
      fx.flash(cssHex(sk.color));
      fx.shake(Math.min(0.2, sk.shake));
      fx.kick();
    },
    cast: (a, b, text) => demoCast(a, b, text),
    onToggle(on) {
      $('title').classList.toggle('demo', on);
      if (!on) $('demoCast').classList.remove('show');
    },
  });
}
