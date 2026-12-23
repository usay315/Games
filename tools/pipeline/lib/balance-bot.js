// 自動バランス監査のボット。balance.mjs が ?sim=1 のゲームに読みこませ、window.__balance の関数で試合を早送りして結果を受け取る
// 動きは移動アシスト（G.assist）に任せ、腕前の違いは押すタイミングで表す。押す時刻は、ジャストの時刻（G.justAt）に正規分布のずれを足したもの。
// ボール・CPU・ミス・必殺ショットなどの計算は、ゲームのものをそのまま使う
(() => {
  const g = window.__game;
  const S = g.sim;
  const G = g.G;
  const me = g.me;
  const ball = g.ball;
  const C = S.CONFIG;
  const PL = C.player;
  const gauss = () => {
    let u = 0;
    while (!u) u = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random());
  };
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  // 腕前。時間は秒で、ジャストの幅は約 ±0.1秒
  //   sd       押す時刻のばらつき
  //   bias     押す時刻の遅れ
  //   skip     押し忘れる割合
  //   follow   チャンスの表示に従う割合
  //   serveSd  サーブを打つ時刻の、トスが最も高い瞬間からのばらつき
  //   power    打つ強さの範囲（0〜1）
  const SKILLS = {
    beginner: { name: '初心者', sd: 0.17, bias: 0.04, skip: 0.12, follow: 0.3, serveSd: 0.22, power: [0.3, 0.7] },
    normal: { name: 'ふつう', sd: 0.11, bias: 0.02, skip: 0.05, follow: 0.6, serveSd: 0.14, power: [0.35, 0.8] },
    good: { name: '上手', sd: 0.06, bias: 0, skip: 0.02, follow: 0.9, serveSd: 0.08, power: [0.4, 0.9] },
  };

  // 打つ向き・強さ・球種を決める。チャンスが出ているときは、follow の割合で従う
  function shotFor(sk) {
    const ch = G.chance;
    const follow = ch && Math.random() < sk.follow;
    if (follow && ch.type === 'lane') {
      return { aim: ch.lane * rand(0.75, 1), lane: ch.lane, power: rand(0.55, 0.9), kind: 'spin' };
    }
    if (follow && (ch.type === 'lob' || ch.type === 'drop')) return { aim: 0, lane: 0, power: 0.5, kind: ch.type };
    // ピンチのときは、深くクロスへ返す
    if (follow && ch.type === 'pinch') {
      const l = me.pos.x > 0 ? -1 : 1;
      return { aim: l * 0.6, lane: l, power: 0.45, kind: 'spin' };
    }
    const lane = pick([-1, -1, 0, 1, 1]);
    return { aim: lane * rand(0.3, 1), lane, power: rand(...sk.power), kind: Math.random() < 0.12 ? 'slice' : 'spin' };
  }

  // 1コマ（1/120秒）ごとに呼ぶ。試合が終わったら false を返す
  function step(st, i) {
    const m = G.match;
    if (!m || m.winner || G.phase === 'over') return false;
    const srvMe = S.currentServer(m) === 'me';
    const sk = st.sk;
    // サーブは、少し待ってからトスを上げ、トスが最も高い時刻にずれを足して打つ
    if (G.phase === 'serve' && srvMe) {
      if (st.serveAt === null) st.serveAt = G.clock + rand(0.3, 0.9);
      else if (G.clock >= st.serveAt) {
        st.serveAt = null;
        st.tossHit = null;
        S.onShot({ aim: 0, lane: 0, power: 0.5, kind: 'spin' });
      }
      return;
    }
    st.serveAt = null;
    if (G.phase === 'toss' && srvMe) {
      if (st.tossHit === null) st.tossHit = G.tossAt + S.tossApex() + gauss() * sk.serveSd + sk.bias * 0.5;
      if (G.clock >= st.tossHit) {
        st.tossHit = Infinity;
        const l = pick([-1, 1]);
        S.onShot({ aim: l * rand(0.2, 1), lane: l, power: rand(...sk.power), kind: 'spin' });
      }
      return;
    }
    st.tossHit = null;
    const coming = G.live && G.hitter === 'cpu';
    // 球が来ていないときは、描画側の updateSigns と同じようにチャンスを消す
    if (!coming) {
      st.key = null;
      G.chance = null;
      return;
    }
    // 描画を止めているので、updateSigns が毎フレームする2つ（ジャストの時刻とチャンスの更新）を、ここで 1/60秒ごとにする
    if (i % 2 === 0) {
      S.updateJust();
      if (!G.chance) G.chance = S.computeChance();
      if (G.chance) G.chanceSeen = true;
    }
    const key = `${G.rally}`;
    if (st.key !== key) {
      st.key = key;
      st.done = Math.random() < sk.skip;
      st.off = gauss() * sk.sd + sk.bias;
    }
    if (st.done || me.pending) return;
    let go;
    if (G.justAt !== null) go = G.clock >= G.justAt + st.off;
    else {
      // ジャストの時刻が出ない球（遠い球、飛びこむ球）は、届きそうになったら押す
      const d = Math.hypot(ball.p.x - me.pos.x, ball.p.z - me.pos.z);
      go = ball.p.z > 0.2 && d < PL.reach * me.mod.reach * 1.25;
    }
    if (!go) return;
    S.onShot(shotFor(sk));
    // 飛びこんだあとの起き上がり中は打てないので、次のコマでもう一度押す
    if (me.pending || G.hitter === 'me') st.done = true;
  }

  // 1試合を早送りして、結果の数字を返す。o の中身は次のとおり
  //   me, cpu    キャラ。me が 'my' ならマイせんしゅ
  //   format     試合の形（'game1' など）
  //   lv         CPU の強さ。タワーの強さの数か、CONFIG.cpuLevels の形
  //   variant    CPU のへんしん
  //   meVariant  自分のへんしん（へんしんチケット）
  //   floor      タワーの階（S.TOWER の1つ）
  //   happen     ハプニング
  //   court      コート。weather は天気
  //   skill      腕前
  //   lvMe       自分のキャラのなかよしレベル
  //   gear       自分のギア { racket, shoes }。なければ標準のギア
  //   cpuGear    CPU のギア。タワーでは floor の gear が使われる
  //   my         マイせんしゅの定義（myDef の形）
  async function play(o) {
    if (o.court || o.weather) {
      await g.stage.set({ court: o.court || g.stage.state.court, weather: o.weather || g.stage.state.weather });
    }
    const rec = S.record;
    rec.lv = rec.lv || {};
    if (o.lvMe) {
      rec.owned = [...new Set([...(rec.owned || []), o.me])];
      rec.lv[o.me] = o.lvMe;
    } else rec.lv[o.me] = 1; // 前の試合の値を残さない
    if (o.my) S.setMy(o.my);
    const lv = typeof o.lv === 'number' ? S.towerLevel(o.lv) : o.lv || C.cpuLevels.normal;
    S.startMatch(o.format || 'game1', {
      me: o.me,
      meVariant: o.meVariant || null,
      cpu: o.cpu,
      variant: o.variant || null,
      lv,
      floor: o.floor || null,
      happen: o.happen || null,
      gear: o.gear || null,
      cpuGear: o.cpuGear || null,
    });
    G.assist = true;
    const st = { sk: SKILLS[o.skill || 'normal'], key: null, done: false, off: 0, serveAt: null, tossHit: null };
    const pts = [];
    const off = g.events.on('pointEnd', (e) => pts.push({ w: e.winner, rally: e.rally }));
    const t0 = G.clock;
    const wall = performance.now();
    let i = 0;
    try {
      // ゲームの時計で30分たったら打ち切る
      for (let sec = 0; sec < 1800 && !G.match.winner && G.phase !== 'over'; sec++) g.advance(1, () => step(st, i++));
    } finally {
      off();
    }
    const m = G.match;
    const ms = G.ms || {};
    return {
      won: m.winner === 'me',
      done: !!m.winner,
      games: { ...m.games },
      secs: +(G.clock - t0).toFixed(1),
      wallMs: Math.round(performance.now() - wall),
      points: pts.length,
      myPts: pts.filter((p) => p.w === 'me').length,
      rally: pts.length ? +(pts.reduce((s, p) => s + p.rally, 0) / pts.length).toFixed(2) : 0,
      maxRally: ms.maxRally || 0,
      just: ms.just || 0,
      mySpecials: ms.specials || 0,
      cpuSpecials: G.cpuSpecials || 0,
      miracles: ms.miracles || 0,
      boss: G.boss ? { hp: G.boss.hp, hearts: G.boss.hearts } : null,
      happen: G.hap || null,
    };
  }

  // タワーの階で1試合する
  function floor(o) {
    const f = S.TOWER[o.floor - 1];
    return play({
      me: o.me,
      meVariant: o.meVariant,
      cpu: S.towerCpu(f, o.me),
      variant: f.variant,
      format: f.format,
      lv: f.level,
      floor: f,
      court: f.court,
      weather: f.weather,
      skill: o.skill,
    });
  }

  // タワーを1階から登る。負けたら同じ階をやりなおし、cap 試合で打ち切る
  async function climb(o) {
    const T = S.TOWER;
    const log = [];
    let n = 1;
    while (n <= T.length && log.length < (o.cap || 80)) {
      const f = T[n - 1];
      const r = await floor({ me: o.me, floor: n, skill: o.skill });
      log.push({ floor: n, won: r.won, secs: r.secs, sp: r.mySpecials, boss: !!f.boss, final: !!f.final });
      if (r.won) n++;
    }
    return { me: o.me, skill: o.skill, top: n > T.length, floor: Math.min(n, T.length), log };
  }

  // ハートがなくなるまでサバイバルを続ける。相手・コート・天気・ハプニングは、ゲームのルーレットと同じ決め方で選ぶ
  async function surv(o) {
    const SU = C.survival;
    const run = { me: o.me, wins: 0, hearts: SU.hearts, bag: [], next: null };
    const log = [];
    while (run.hearts > 0 && log.length < (o.cap || 60)) {
      const nx = g.surv.pickNext(run);
      const r = await play({
        me: o.me,
        cpu: nx.cpu,
        variant: nx.variant,
        format: SU.format,
        lv: g.surv.level(nx),
        cpuGear: nx.gear,
        court: nx.court,
        weather: nx.weather,
        happen: nx.happen,
        skill: o.skill,
      });
      log.push({ n: nx.n, boss: nx.boss, happen: nx.happen, won: r.won, secs: r.secs, sp: r.mySpecials });
      if (r.won) {
        run.wins++;
        if (nx.boss) run.hearts = Math.min(SU.hearts, run.hearts + SU.boss.heal);
      } else run.hearts--;
    }
    return { me: o.me, skill: o.skill, wins: run.wins, log };
  }

  // トーナメントの1試合。cup は CUPS の id、round は 0〜2
  function cup(o) {
    const c = S.CUPS.find((x) => x.id === o.cup);
    const R = S.ROUNDS[o.round];
    const gear = S.cpuGear(o.cpu, c.gear?.[o.round] || 0);
    return play({
      me: o.me,
      cpu: o.cpu,
      format: R.format,
      lv: c.levels[o.round],
      court: c.court,
      weather: c.weather,
      cpuGear: gear,
      skill: o.skill,
    });
  }

  window.__balance = { SKILLS, play, floor, climb, surv, cup };
})();
