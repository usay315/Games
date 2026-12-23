// キャラの登場。キャラ選び、ずかん、カプセルの画面で、選ばれたキャラが型ごとの動きで台座に現れる
//
// 専用の 3D の動きは作らず、決めポーズやばんざいに、位置・向き・大きさの変化と、光の粒と音を重ねる。
// 動かすのはキャラの見た目だけで、立つ位置（a.pos）とカメラは変えない。
// 毎フレーム、キャラの見た目を位置に合わせる処理の前に pre、後に post を呼ぶ（js/game/render.js）。
// 型は js/characters.js の entrance で選び、動きの数字は CONFIG.entrance に置く。
import { CONFIG } from './config.js';
import { clamp01 } from './util.js';

const out3 = (u) => 1 - (1 - u) ** 3;
const outBack = (u) => {
  const c = 1.7;
  return 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2;
};
const DUST = [0xe8dcc2, 0xffffff];

export function createEntrance({ fx, sfx, spx }) {
  // 今の登場。a はキャラ、C は型の数字、t は経過秒、did はもう出した効果の記録、s は今のフレームのずれ
  let E = null;
  const P = () => CONFIG.entrance.poke;
  // つつかれた状態。n は続けてつつかれた回数、last は最後の時刻（秒）、idx はキャラごとの次のひとことの番号
  const pk = { n: 0, last: -9, idx: {} };
  const at = (a, y = 0) => ({ x: a.pos.x, y: a.pos.y + y, z: a.pos.z });
  // キャラの足もとから y（m）上の点を Vector3 で返す。V を使い回すので、受け取った側で取っておかない
  let V = null;
  const vec = (a, y = 0) => {
    const p = at(a, y);
    return V.set(p.x, p.y, p.z);
  };

  // 着地の効果（音、画面の揺れ、砂ぼこり）。boom は音の大きさ（0〜1）で、0 なら軽い着地の音にする
  function land(a, { shake = 0.05, boom = 0, kick = false, n = 12, c = DUST } = {}) {
    if (boom > 0) sfx.spx(boom >= 0.5 ? 'boom' : 'thud', boom);
    else sfx.spx('thud', 0.45);
    if (shake) fx.shake(shake);
    if (kick) fx.kick();
    spx.puff(vec(a, 0.05), c, n, { up: 0.35, sp: 2.2, s: 0.3, life: 0.6 });
  }
  // sec 秒ごとに fn を呼ぶ。id は、ほかの効果と区別する名前
  function every(id, sec, fn) {
    const k = Math.floor(E.t / sec);
    if ((E.did.get(id) ?? -1) < k) {
      E.did.set(id, k);
      fn();
    }
  }
  // when が初めて true になったときに、1回だけ fn を呼ぶ
  function once(id, when, fn) {
    if (when && !E.did.has(id)) {
      E.did.set(id, 1);
      fn();
    }
  }

  // 型の一覧。f(a, C, t, u) は経過秒 t と進み u（0〜1）から、今のフレームのずれを返す。
  //   x と y は位置のずれ（m）、spin は向き（ラジアン）、scale は大きさの倍率、hide は隠すか、vx は走る速さ
  // end は登場が終わったときの効果
  const S = {
    // 横から跳んで入る（ユウ）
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
    // 上から落ちて着地する（ガク）
    drop: {
      f(a, C, t, u) {
        return { y: C.h * (1 - u * u) };
      },
      end(a, C) {
        land(a, { shake: C.shake, boom: C.boom, n: 16 });
        sfx.voice(a.info.voice, a.cv || a.key);
      },
    },
    // 横から走ってきて止まり、正面を向く（ハル）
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
    // 軽く跳びながら回る（リン）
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
    // 煙の中から落ちてくる（シノブ）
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
    // 高い所から落ちて、画面を大きく揺らす（レックス）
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
    // トランプの色の紙吹雪の中で、大きくなりながら現れる（ルイ）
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
    // 台座の下からせり上がる（ロボマル）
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
    // 光の粒と一緒に現れて、あたりを見回す（ミオ）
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
    // ばんざいをして吠える。画面が2回揺れる（キング）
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
    // 風を起こしながら、ゆっくり降りてくる（タツ）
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
    // 左右に揺れながら浮かび上がる（フワリ）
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

  // 登場を途中でやめ、キャラの表示と大きさと速さをもとにもどす
  function reset() {
    if (!E) return;
    const c = E.char;
    c.root.visible = true;
    if (E.scaled) c.setSize(E.size);
    E.a.vel.set(0, 0, 0);
    E = null;
  }

  return {
    // 使い回す Vector3 を受け取る。最初に1回だけ呼ぶ
    init(vec3) {
      V = vec3;
    },
    get busy() {
      return !!E;
    },
    // 登場を始める。キャラを入れかえたあとに呼ぶ。型がないキャラは決めポーズだけにする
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
    // 今のフレームのずれを計算し、走る速さを a.vel に入れる
    pre(dt) {
      if (!E) return;
      E.t += dt;
      const u = clamp01(E.t / E.C.dur);
      E.s = S[E.kind].f(E.a, E.C, E.t, u) || {};
      // 体の向きは post で spin だけ回すので、速さはその逆に回しておく。こうしないと横歩きに見える
      const vx = E.s.vx || 0;
      const sp = E.s.spin || 0;
      E.a.vel.set(Math.cos(sp) * vx, 0, Math.sin(sp) * vx);
    },
    // 計算したずれをキャラの見た目に足す。終わったら効果を出し、決めポーズにする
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
        // roar はばんざいの動きが続いているので、決めポーズで上書きしない
        if (kind !== 'roar') a.char.act('pose');
        a.char.setFace?.('happy', 1.4);
      }
    },
    // つつかれたときの反応。吹き出しに出すひとことを返す（登場中は何もせず null）。
    // 短い間に CONFIG.entrance.poke.tickle 回つつかれると、くすぐったがる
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
