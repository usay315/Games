// キャラの 登場アクション（C）：キャラ選び・ずかんで えらぶと、台座へ 登場する。12人で ちがう 型（js/characters.js の entrance）
// ・新しい 3D の動きは 作らない：いまある 動き（決めポーズ・ばんざい・走る）＋コードの 動き（落ちる・せり上がる・回る・大きくなる）
//   ＋ひっさつの 光の つぶ（spx.sparkle・spx.puff）＋いまある 音（sfx.spx など。お金の かかる 音は ふやさない）
// ・カメラは 動かさない（台座の キャラを 見たまま）。動かすのは キャラの 根っこ（位置・向き・大きさ・見える）だけ。
//   a.pos（台座の 上の 立つ所）は そのまま
// ・つつく（poke）：決めポーズか ばんざい＋声。ひとことは キャラの lines を じゅんばんに。つづけて たくさん つつくと くすぐったい
// ・数字は config.js の entrance
import { CONFIG } from './config.js';
import { clamp01 } from './util.js';

const out3 = (u) => 1 - (1 - u) ** 3;
const outBack = (u) => {
  const c = 1.7;
  return 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2;
};
const DUST = [0xe8dcc2, 0xffffff];

export function createEntrance({ fx, sfx, spx }) {
  let E = null; // いまの 登場 { a, char, kind, C, t, did, size, s（このコマの ずれ） }
  const P = () => CONFIG.entrance.poke;
  const pk = { n: 0, last: -9, idx: {} }; // つつく：つづけた 回数・さいごの 時刻・キャラごとの つぎの ひとこと
  const at = (a, y = 0) => ({ x: a.pos.x, y: a.pos.y + y, z: a.pos.z }); // 台座の 上
  // 位置の 入れもの（three.js の Vector3 を 使う 関数に わたす）
  let V = null;
  const vec = (a, y = 0) => {
    const p = at(a, y);
    return V.set(p.x, p.y, p.z);
  };

  // 着地：ドシンの 音・ゆれ・すなぼこり（台座の 上）
  function land(a, { shake = 0.05, boom = 0, kick = false, n = 12, c = DUST } = {}) {
    if (boom > 0) sfx.spx(boom >= 0.5 ? 'boom' : 'thud', boom);
    else sfx.spx('thud', 0.45);
    if (shake) fx.shake(shake);
    if (kick) fx.kick();
    spx.puff(vec(a, 0.05), c, n, { up: 0.35, sp: 2.2, s: 0.3, life: 0.6 });
  }
  // くり返しの つぶ（every 秒ごとに fn）
  function every(id, sec, fn) {
    const k = Math.floor(E.t / sec);
    if ((E.did.get(id) ?? -1) < k) {
      E.did.set(id, k);
      fn();
    }
  }
  // 1回だけ（when が true に なったら）
  function once(id, when, fn) {
    if (when && !E.did.has(id)) {
      E.did.set(id, 1);
      fn();
    }
  }

  // 型ごと：t（秒）・u（0〜1）から このコマの ずれ { x, y, spin, scale, hide, vx } を かえす。end は 着いたとき
  const S = {
    // ユウ：よこから 元気に ジャンプイン
    jumpIn: {
      f(a, C, t, u) {
        once('go', true, () => {
          sfx.voice(a.info.voice, a.cv || a.key);
          sfx.spx('whoosh', 0.4);
        });
        return { x: C.from * (1 - u), y: C.h * 4 * u * (1 - u) };
      },
      end(a) {
        land(a, { shake: 0.04 });
      },
    },
    // ガク：上から ドシン（小さく ゆれる）
    drop: {
      f(a, C, t, u) {
        return { y: C.h * (1 - u * u) };
      },
      end(a, C) {
        land(a, { shake: C.shake, boom: C.boom, n: 16 });
        sfx.voice(a.info.voice, a.cv || a.key);
      },
    },
    // ハル：走ってきて キュッと 止まる（走る 向きを 向いて → さいごに 前を 向く）
    dash: {
      f(a, C, t, u) {
        const x = C.from * (1 - u) ** 2;
        const vx = (-2 * C.from * (1 - u)) / C.dur;
        const turn = clamp01((u - (1 - C.turn)) / C.turn);
        every('dust', 0.12, () => {
          if (u < 0.9) spx.puff(vec(a, 0.05).setX(a.pos.x + x), DUST, 2, { up: 0.3, sp: 0.6, s: 0.22, life: 0.4 });
        });
        return { x, vx, spin: (Math.PI / 2) * (1 - out3(turn)) };
      },
      end(a) {
        sfx.squeak(vec(a));
        spx.puff(vec(a, 0.05), DUST, 10, { up: 0.3, sp: 1.6, s: 0.26, life: 0.5 });
        sfx.voice(a.info.voice, a.cv || a.key);
      },
    },
    // リン：くるっと 回って ポーズ（光の つぶ）
    twirl: {
      f(a, C, t, u) {
        once('go', true, () => sfx.spx('whoosh', 0.35));
        every('sp', 0.08, () => spx.sparkle(vec(a, 0.6 + Math.random()), a.info.shirt ?? 0x17a2a2, 3, 1.5));
        return { spin: C.turns * Math.PI * 2 * out3(u), y: C.h * Math.sin(Math.PI * u) };
      },
      end(a) {
        spx.sparkle(vec(a, 1.1), 0xffffff, 18, 3);
        sfx.spx('sparkle', 0.6);
      },
    },
    // シノブ：けむり → 上から すたっと
    smoke: {
      f(a, C, t) {
        once('go', true, () => {
          spx.puff(vec(a, 0.7), [0x8d84a8, 0xffffff, 0x9b5cff], 22, {
            up: 1.1,
            sp: 1.4,
            s: 0.5,
            life: 0.9,
            grow: 1.2,
            a: 0.8,
          });
          sfx.spx('poof', 1);
        });
        const u2 = clamp01((t - C.hide) / (C.dur - C.hide));
        return { hide: t < C.hide, y: C.h * (1 - u2 * u2) };
      },
      end(a, C) {
        land(a, { shake: C.shake, boom: C.boom, n: 8 });
        spx.puff(vec(a, 0.4), [0x8d84a8, 0xffffff], 8, { up: 0.5, sp: 1, s: 0.35, life: 0.6 });
      },
    },
    // レックス：大きく ドシーン
    bigDrop: {
      f(a, C, t, u) {
        once('go', true, () => sfx.spx('whoosh', 0.6));
        return { y: C.h * (1 - u * u) };
      },
      end(a, C) {
        land(a, { shake: C.shake, boom: C.boom, kick: true, n: 26 });
        fx.ring(vec(a, 0.1), 0xff5a1f, 1.2);
        spx.sparkle(vec(a, 0.3), 0xffb020, 16, 4);
        sfx.voice(a.info.voice, a.cv || a.key);
      },
    },
    // ルイ：トランプが ちって あらわれる
    magic: {
      f(a, C, t, u) {
        once('go', true, () => {
          fx.burst(vec(a, 1.0), 34, 0.7, [0xffffff, 0xe23b3b, 0xffffff, 0x23233a]);
          spx.sparkle(vec(a, 1.0), 0xff5fd2, 16, 3);
          sfx.spx('poof', 0.9);
        });
        return { scale: Math.max(0.02, outBack(u)) };
      },
      end() {
        sfx.spx('sparkle', 0.7);
      },
    },
    // ロボマル：下から せり上がる＋ピピッ
    rise: {
      f(a, C, t, u) {
        once('go', true, () => sfx.spx('charge', 0.55));
        once('b1', t > 0.15, () => sfx.tick());
        once('b2', t > 0.3, () => sfx.tick());
        every('sp', 0.1, () => spx.sparkle(vec(a, 0.1), 0x4de8ff, 3, 1.2));
        return { y: -C.depth * (1 - out3(u)) };
      },
      end(a) {
        sfx.pon();
        spx.sparkle(vec(a, 1.2), 0x4de8ff, 16, 3);
      },
    },
    // ミオ：きらっと あらわれて、あたりを 見まわす
    search: {
      f(a, C, t, u) {
        once('go', true, () => {
          spx.sparkle(vec(a, 1.0), 0xffc23a, 22, 3);
          sfx.spx('sparkle', 0.6);
        });
        return { spin: C.look * Math.sin(u * Math.PI * 2) * (1 - u * 0.3) };
      },
      end(a) {
        sfx.voice(a.info.voice, a.cv || a.key);
      },
    },
    // キング：ばんざいして ほえる（2回 ゆれる）
    roar: {
      f(a, C, t) {
        once('go', true, () => {
          a.char.act('cheer');
          a.char.jump?.(0.3);
        });
        once('r1', t > 0.35, () => {
          fx.shake(C.shake);
          sfx.spx('boom', C.boom);
          sfx.voice((a.info.voice || 1) * 0.85, a.cv || a.key);
          fx.ring(vec(a, 0.1), 0xffd23f, 1.1);
        });
        once('r2', t > 0.7, () => {
          fx.shake(C.shake * 0.7);
          sfx.spx('thud', C.boom);
          spx.sparkle(vec(a, 1.6), 0xffd23f, 14, 3);
        });
        return {};
      },
      end() {},
    },
    // タツ：つばさで ゆっくり おりてくる（風）
    fly: {
      f(a, C, t, u) {
        once('go', true, () => sfx.spx('wind', 0.8));
        const y = C.h * (1 - out3(u));
        every('w', 0.14, () =>
          spx.puff(vec(a, Math.max(0.1, y - 0.2)), [0xffffff, 0x6fe3ff], 3, { up: -0.2, sp: 1.6, s: 0.3, life: 0.5 }),
        );
        return { y };
      },
      end(a) {
        land(a, { shake: 0.06, n: 18 });
        sfx.voice(a.info.voice, a.cv || a.key);
      },
    },
    // フワリ：すーっと うかび出る（ゆれながら）
    float: {
      f(a, C, t, u) {
        once('go', true, () => sfx.spx('ghost', 0.9));
        every('p', 0.12, () =>
          spx.puff(vec(a, 0.3), [0xc9b6ff, 0xffffff], 2, { up: 0.6, sp: 0.5, s: 0.32, life: 0.8, a: 0.5 }),
        );
        return { y: -C.depth * (1 - out3(u)), x: C.sway * Math.sin(t * 5) * (1 - u) };
      },
      end(a) {
        spx.sparkle(vec(a, 1.2), 0xc9b6ff, 14, 2.5);
        sfx.spx('sparkle', 0.5);
      },
    },
  };

  // 前の 登場を やめて、キャラを もとに もどす（大きさ・見える・走る 速さ）
  function reset() {
    if (!E) return;
    const c = E.char;
    c.root.visible = true;
    if (E.scaled) c.setSize(E.size);
    E.a.vel.set(0, 0, 0);
    E = null;
  }

  return {
    // V：位置の 入れもの（THREE.Vector3）。main.js が わたす
    init(vec3) {
      V = vec3;
    },
    get busy() {
      return !!E;
    },
    // 登場を はじめる（キャラを 入れかえた あと）。型が ないキャラは 決めポーズだけ
    play(a) {
      reset();
      const kind = a.info.entrance;
      const C = CONFIG.entrance[kind];
      if (!S[kind] || !C) {
        a.char.act('pose');
        return;
      }
      a.char.holdPose(null);
      E = { a, char: a.char, kind, C, t: 0, did: new Map(), size: a.size || 1, s: {} };
    },
    stop: reset,
    // まいコマ：キャラの 見た目を 合わせる 前（走る 速さを 入れる）
    pre(dt) {
      if (!E) return;
      E.t += dt;
      const u = clamp01(E.t / E.C.dur);
      E.s = S[E.kind].f(E.a, E.C, E.t, u) || {};
      // 走る 速さ：体の 向きは 見た目を 合わせた あとで spin だけ 回すので、速さも 先に 逆へ 回しておく（横歩きでなく 前に 走って 見える）
      const vx = E.s.vx || 0;
      const sp = E.s.spin || 0;
      E.a.vel.set(Math.cos(sp) * vx, 0, Math.sin(sp) * vx);
    },
    // まいコマ：見た目を 合わせた あと（根っこを ずらす）。着いたら 決めポーズ
    post() {
      if (!E) return;
      const { a, char: c, s } = E;
      c.root.position.x += s.x || 0;
      c.root.position.y += s.y || 0;
      c.root.rotation.y += s.spin || 0;
      c.root.visible = !s.hide;
      if (s.scale != null) {
        c.setSize(E.size * s.scale);
        E.scaled = true;
      }
      if (E.t >= E.C.dur) {
        const { kind, C } = E;
        reset();
        S[kind].end(a, C);
        if (kind !== 'roar') a.char.act('pose');
        a.char.setFace?.('happy', 1.4);
      }
    },
    // つつく：ひとことを かえす（ふきだしは main.js）。登場の とちゅうは 何も しない（null）
    poke(a, now) {
      if (E) return null;
      pk.n = now - pk.last < P().within ? pk.n + 1 : 1;
      pk.last = now;
      sfx.voice(a.info.voice, a.cv || a.key);
      if (pk.n >= P().tickle) {
        pk.n = 0;
        a.char.act('cheer');
        a.char.jump?.(0.35);
        a.char.setFace?.('happy', 1.5);
        spx.sparkle(vec(a, 1.7), 0xffd23f, 14, 2.5);
        return P().tickleText;
      }
      const L = a.info.lines || [];
      const i = pk.idx[a.key] ?? 0;
      pk.idx[a.key] = i + 1;
      a.char.act(i % 2 ? 'cheer' : 'pose');
      a.char.setFace?.('happy', 1.2);
      spx.sparkle(vec(a, 1.7), 0xffffff, 8, 1.8);
      return L.length ? L[i % L.length] : null;
    },
  };
}
