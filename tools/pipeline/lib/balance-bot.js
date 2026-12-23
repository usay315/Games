// 自動バランス監査の「自動の 自分」（docs/gacha-events.md の 6）
// ?sim=1 で ひらいた ゲームに 道具（balance.mjs）が 入れる。window.__balance.play(o) で 1試合を 早送りして 数を 返す
// ・うごき：いどうアシスト（G.assist）に まかせる。子どもの ちがいは「押す タイミング」で 出す
// ・押す 時刻 ＝「ジャスト」の 時刻（G.justAt）＋ ずれ（ふつう分布。skill の sd・bias）。ときどき 押しわすれる（skip）
// ・金色の レーン（ひっさつチャンス）・ロブ／ドロップ チャンスに 従う わり合い（follow）
// ・ゲームの 中の 計算（ボール・CPU・ミス・ひっさつ・ミラクルカウンター・ボス HP）は 本物の まま。描かないだけ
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

  // 子どもの うでまえ（秒。ジャストの はばは だいたい ±0.1 秒）
  //   sd：押す 時刻の ばらつき・bias：おくれぎみ（＋）・skip：押しわすれ・follow：チャンスに 従う・serveSd：サーブの トスの いちばん上との ずれ
  const SKILLS = {
    beginner: { name: 'はじめて', sd: 0.17, bias: 0.04, skip: 0.12, follow: 0.3, serveSd: 0.22, power: [0.3, 0.7] },
    normal: { name: 'ふつう', sd: 0.11, bias: 0.02, skip: 0.05, follow: 0.6, serveSd: 0.14, power: [0.35, 0.8] },
    good: { name: 'じょうず', sd: 0.06, bias: 0, skip: 0.02, follow: 0.9, serveSd: 0.08, power: [0.4, 0.9] },
  };

  // 打つ 向き・強さ・球種（チャンスが あれば、follow の わり合いで 従う）
  function shotFor(sk) {
    const ch = G.chance;
    const follow = ch && Math.random() < sk.follow;
    if (follow && ch.type === 'lane') {
      return { aim: ch.lane * rand(0.75, 1), lane: ch.lane, power: rand(0.55, 0.9), kind: 'spin' };
    }
    if (follow && (ch.type === 'lob' || ch.type === 'drop')) return { aim: 0, lane: 0, power: 0.5, kind: ch.type };
    if (follow && ch.type === 'pinch') {
      const l = me.pos.x > 0 ? -1 : 1;
      return { aim: l * 0.6, lane: l, power: 0.45, kind: 'spin' };
    } // ピンチ：深く クロス
    const lane = pick([-1, -1, 0, 1, 1]);
    return { aim: lane * rand(0.3, 1), lane, power: rand(...sk.power), kind: Math.random() < 0.12 ? 'slice' : 'spin' };
  }

  // 1 コマ（1/120 秒）ごと
  function step(st, i) {
    const m = G.match;
    if (!m || m.winner || G.phase === 'over') return false;
    const srvMe = S.currentServer(m) === 'me';
    const sk = st.sk;
    // サーブ：少し まって トス → トスの いちばん上 ＋ ずれ で 打つ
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
    if (!coming) {
      st.key = null;
      G.chance = null;
      return;
    } // updateSigns と 同じ：来ていない ときは チャンスなし
    // 描く ところ（updateSigns）が する 2つ：ジャストの 時刻・チャンス（1/60 秒ごと）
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
      // ジャストに ならない 球（遠い・とびこみ）：とどきそうに なったら 押す
      const d = Math.hypot(ball.p.x - me.pos.x, ball.p.z - me.pos.z);
      go = ball.p.z > 0.2 && d < PL.reach * me.mod.reach * 1.25;
    }
    if (!go) return;
    S.onShot(shotFor(sk));
    if (me.pending || G.hitter === 'me') st.done = true; // 飛びこんだ あとの 起き上がり中は 打てない：つぎの コマで もう一度
  }

  // 1試合：o = { me, cpu, format, lv（CPU の つよさの 数 or 形）, variant, floor（タワーの 1行）, happen, court, weather, skill, lvMe, meVariant（へんしんチケット）, gear（{ racket, shoes }。なし：いつもの）, cpuGear（CPU の ギア。タワーは floor の gear）, my（マイせんしゅの 形。me：'my'） }
  async function play(o) {
    if (o.court || o.weather) {
      await g.stage.set({ court: o.court || g.stage.state.court, weather: o.weather || g.stage.state.weather });
    }
    const rec = S.record;
    rec.lv = rec.lv || {};
    if (o.lvMe) {
      rec.owned = [...new Set([...(rec.owned || []), o.me])];
      rec.lv[o.me] = o.lvMe;
    } // なかよし Lv（自分の キャラだけ）
    else rec.lv[o.me] = 1; // 前の 試合の Lv を のこさない
    if (o.my) S.setMy(o.my); // マイせんしゅ（--suite my）：つよさの 組み合わせを 入れてから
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
      for (let sec = 0; sec < 1800 && !G.match.winner && G.phase !== 'over'; sec++) g.advance(1, () => step(st, i++)); // 30分（ゲームの 時計）で うちきり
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

  // タワーの 1つの 階（meVariant：へんしんチケット）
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

  // タワーを 1かいから のぼる（まけたら 同じ 階に もう一度。つよさは かわらない）。cap 試合で うちきり
  async function climb(o) {
    const T = S.TOWER;
    const log = [];
    let floor = 1;
    while (floor <= T.length && log.length < (o.cap || 80)) {
      const f = T[floor - 1];
      const r = await play({
        me: o.me,
        cpu: S.towerCpu(f, o.me),
        variant: f.variant,
        format: f.format,
        lv: f.level,
        floor: f,
        court: f.court,
        weather: f.weather,
        skill: o.skill,
      });
      log.push({ floor, won: r.won, secs: r.secs, sp: r.mySpecials, boss: !!f.boss, final: !!f.final });
      if (r.won) floor++;
    }
    return { me: o.me, skill: o.skill, top: floor > T.length, floor: Math.min(floor, T.length), log };
  }

  // サバイバル：ハートが なくなるまで（相手・コート・天気・ハプニングは ゲームの ルーレットと 同じ きめ方）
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

  // トーナメントの 1しあい（G-2b）：o = { me, cpu, cup（CUPS の id）, round（0〜2）, skill }。CPU の ギアは ゲームと 同じ（S.cpuGear が ない 前の 版は なし）
  function cup(o) {
    const c = S.CUPS.find((x) => x.id === o.cup);
    const R = S.ROUNDS[o.round];
    const gear = S.cpuGear ? S.cpuGear(o.cpu, c.gear?.[o.round] || 0) : null;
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
