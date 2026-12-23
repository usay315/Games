// 自動バランス監査（docs/gacha-events.md の 6）：本物の 試合を「自動の 自分」で 早送りして、強すぎ・弱すぎ・かべ・コインの たまり方を 数える
//   node tools/pipeline/cli.mjs balance [--suite chars,tower,floor,surv,cup,happen,lv,coins,ticket,gear,my] [--scale 0.25] [--jobs 3] [--skills beginner,normal,good] [--out dir]
// ・ゲームを ?sim=1 で ひらく（描かない・音なし・VS／リプレイ／けっかの 画面を とばす。js/url-params.js の SIM）→ lib/balance-bot.js を 入れて
//   window.__balance.play / floor / climb / surv / cup を よぶ。ボール・CPU・ミス・ひっさつ・ボス HP は 本物の まま
// ・自動の 自分：うごきは いどうアシスト、押す 時刻は「ジャスト」± ずれ（うでまえ 3つ：はじめて・ふつう・じょうず）
// ・カプセルは ブラウザ なしで js/capsule.js の くじを そのまま 回す。コインは js/coins.js の 計算を そのまま 使う
// ・出す もの：assets/_report/balance/<日時>/balance.md・balance.json（コミットしない）
// ・人の 子どもとは ちがう。「どこが 目立って 強い／弱いか」を 見つける ための 道具。数を 変える 前に、タブレットで 遊んで 確かめる
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { abs, rel, log, list, num, ensureDir, writeJSON, PIPE_DIR } from './util.mjs';
import { launch } from './shots.mjs';
import { startServer, routeCDN } from './server.mjs';

export const SUITES = ['chars', 'tower', 'floor', 'surv', 'cup', 'happen', 'lv', 'coins', 'ticket', 'gear', 'my'];
export const SKILLS = ['beginner', 'normal', 'good'];
const SKILL_NAME = { beginner: 'はじめて', normal: 'ふつう', good: 'じょうず' };

// 1回の 監査の 数（--scale で まとめて かける）
const N = {
  chars: 16,
  floor: 30,
  climb: 8,
  surv: 30,
  cup: 30,
  happen: 60,
  lv: 60,
  free: 40,
  capsule: 4000,
  ticket: 40,
  gear: 80,
  my: 6,
};
// 本物の 時間の 見つもり（秒）：ゲームの 時計に 足す ぶん（VS・入場・けっか・コインを 数える・タワーの 地図 など）
//   special：自分の ひっさつの リプレイ 1回・happen：イベント球の 帯
export const REAL = { match: 12, special: 3, happen: 3 };
// 気になる所の しきい（パーセントの 差）
export const TH = {
  char: 12,
  wall: 25,
  lv: 20,
  happen: 15,
  survMin: 3,
  survMax: 15,
  hoursMin: 1,
  hoursMax: 12,
  matchMin: 5,
  coinGap: 1.4,
  tkMin: 8,
  tkMax: 45,
  gear: 10,
  my: 12,
};
// へんしんチケット（--suite ticket）：むずかしい 階で、自分が へんしん した ときと しない ときを くらべる
//   tkMin・tkMax：ふつうの 子の 勝率が へんしんで 何 ポイント 上がるか（4つの 階の へいきん）。少なすぎ：つかう 意味が ない・多すぎ：かんたんに なりすぎ
//   階は「へんしん なし」で 勝ちきれない 所（ほぼ 100% の 階を まぜると 上がる 分が うすまる）。じょうずは どの 階も ほぼ 100% なので はかない
const TICKET_FLOORS = [4, 7, 9, 10];
const TICKET_SKILLS = ['beginner', 'normal'];
// ギア（--suite gear・docs/gear.md）：ふつうの 子・ふつうの CPU・1ゲーム・はじめの 4人。1つずつ つけて「いつもの」と くらべる
//   ハード・晴れ（みんな）と、効く 場所（その ギアと「いつもの」だけ）。TH.gear：「いつもの」との 差（ポイント）が これより 大きいと 気になる所
//   （docs/gear.md の きまり：強さの 差は ★ 1つ ぶん まで・とくい な 場所でも ±10〜15% くらい）
export const GEAR_BASE = { court: 'hard', weather: 'sunny' };
export const GEAR_HOME = {
  'shoes.spike': [
    { court: 'clay', weather: 'sunny' },
    { court: 'hard', weather: 'rain' },
  ],
  'shoes.cosmo': [{ court: 'space', weather: 'space' }],
  'shoes.feather': [{ court: 'hard', weather: 'wind' }],
};
const COND_NAME = {
  'hard.sunny': 'ハード・晴れ',
  'clay.sunny': 'クレー・晴れ',
  'hard.rain': 'ハード・雨',
  'space.space': 'うちゅう',
  'hard.wind': 'ハード・風',
};
const condKey = (c) => `${c.court}.${c.weather}`;
// トーナメント（--suite cup・G-2b）：カップ × 回 × うでまえ。自分は はじめの 4人・相手は くじ（自分 いがい）。CPU の ギアは ゲームと 同じ（CUPS の gear）
const GEAR_SLOTS_NAME = ['—', 'ラケット', 'ラケット・くつ'];
// マイせんしゅ（--suite my・K-3・docs/kids-wishes.md）：15ポイントの かたよった 組み合わせ（1つ 2〜5・カーブ 3〜5：js/mychar.js の myRange）。ひっさつは ユウの（ひっさつの 差は chars で 見る）
//   12/20：下を 1 に した とき「テクニック5・スピード4・パワー1」が 94%（はじめの 4人 77%・+17）だった → 下を 2 に した
//   ふつうの 子・ふつうの CPU・1ゲーム・ハード・晴れ。相手は 12人 みんな。くらべる 物さしは「はじめの 4人」で 同じ 相手と やった 勝率
//   TH.my：物さしとの 差（ポイント）が これより 大きく 強いと 気になる所（えらぶ だけで 勝てる 組み合わせを 見つける）
export const MY_BUILDS = [
  { key: 'bal', name: 'みんな 3', stats: { power: 3, speed: 3, tech: 3, curve: 3, reach: 3 } },
  { key: 'p5s3', name: 'パワー5・スピード3', stats: { power: 5, speed: 3, tech: 2, curve: 3, reach: 2 } },
  { key: 'p5t3', name: 'パワー5・テクニック3', stats: { power: 5, speed: 2, tech: 3, curve: 3, reach: 2 } },
  { key: 's5t3', name: 'スピード5・テクニック3', stats: { power: 2, speed: 5, tech: 3, curve: 3, reach: 2 } },
  { key: 't5s3', name: 'テクニック5・スピード3', stats: { power: 2, speed: 3, tech: 5, curve: 3, reach: 2 } },
  { key: 't5r3', name: 'テクニック5・リーチ3', stats: { power: 2, speed: 2, tech: 5, curve: 3, reach: 3 } },
  { key: 'r5t3', name: 'リーチ5・テクニック3', stats: { power: 2, speed: 2, tech: 3, curve: 3, reach: 5 } },
  { key: 's4t4', name: 'スピード4・テクニック4', stats: { power: 2, speed: 4, tech: 4, curve: 3, reach: 2 } },
  { key: 'c5t3', name: 'カーブ5・テクニック3', stats: { power: 2, speed: 2, tech: 3, curve: 5, reach: 3 } },
];
export const myDef = (b) => ({ stats: { ...b.stats }, from: 'yu', cv: 'yu', look: {}, name: [0, 0] });
// なかよし Lv を くらべる キャラ（タイプ 1人ずつ）
const LV_CHARS = ['yu', 'gaku', 'haru', 'rin', 'rui', 'robo'];
// タワー・サバイバルの 1回の うちきり（試合の 数）
const CLIMB_CAP = 80;
const SURV_CAP = 60;

// ---------- 数の まとめ（ブラウザ なし。テストあり） ----------
// 勝率の 95% の はば（ウィルソン）
export function wilson(k, n, z = 1.96) {
  if (!n) return { p: 0, lo: 0, hi: 0 };
  const p = k / n;
  const z2 = z * z;
  const d = 1 + z2 / n;
  const c = p + z2 / (2 * n);
  const s = z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n));
  return { p, lo: Math.max(0, (c - s) / d), hi: Math.min(1, (c + s) / d) };
}
export const groupBy = (rows, f) =>
  rows.reduce((m, r) => {
    const k = f(r);
    (m[k] ||= []).push(r);
    return m;
  }, {});
const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
const median = (a) => {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  const h = s.length >> 1;
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
};
const quant = (a, q) => {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
};
// 本物の 秒（見つもり）
export const realSecs = (r, R = REAL) => r.secs + R.match + R.special * (r.mySpecials || 0) + (r.happen ? R.happen : 0);
// 試合の まとめ：勝率・はば・ラリー・ひっさつ・長さ
export function stat(rows, R = REAL) {
  const n = rows.length;
  const won = rows.filter((r) => r.won).length;
  const w = wilson(won, n);
  const avg = (f) => mean(rows.map(f));
  return {
    n,
    won,
    p: w.p,
    lo: w.lo,
    hi: w.hi,
    rally: avg((r) => r.rally),
    maxRally: avg((r) => r.maxRally),
    just: avg((r) => r.just),
    sp: avg((r) => r.mySpecials),
    cpuSp: avg((r) => r.cpuSpecials),
    miracles: avg((r) => r.miracles),
    secs: avg((r) => r.secs),
    real: avg((r) => realSecs(r, R)),
    unfinished: rows.filter((r) => !r.done).length,
  };
}
// 1試合の コイン（js/coins.js の matchCoins を そのまま）
export const coinsOf = (matchCoins, CC, r, ctx) =>
  matchCoins(CC, { ...ctx, won: r.won, happen: !!r.happen }).reduce((s, x) => s + x.n, 0);

// なかまカプセル：はじめの 4人から、全員 そろう・全員 Lv5 までの 回数と コイン（Lv5 の かぶりは コインが もどる）
// how：まわし方（K-1）。one：1回ずつ・multi：10回 まとめて・special：まだ いない ★★★ を スペシャルで → あとは 10回 まとめて
//   10回 まとめては とちゅうで ぜんいん そろっても 10回 まわしきる（その ぶんも 数える）
export function capsuleRuns(mod, C, n, rng = Math.random, how = 'one') {
  const out = [];
  const top = how === 'special' ? mod.byTier(C.special.tier) : [];
  for (let i = 0; i < n; i++) {
    const rec = {};
    let all = 0;
    let allCoins = 0;
    let pulls = 0;
    let coins = 0;
    let tk = 0;
    while (!mod.capsuleDone(rec, C) && pulls < 5000) {
      const sp = top.some((k) => !(rec.owned || []).includes(k));
      const ds = sp
        ? [mod.capsuleSpecial(rec, C, rng)]
        : how === 'one'
          ? [mod.capsuleDraw(rec, C, rng)]
          : mod.capsuleMulti(rec, C, rng);
      coins += sp ? C.special.cost : how === 'one' ? C.cost : C.multi.cost;
      for (const d of ds) {
        pulls++;
        coins -= d.refund || 0;
        tk += (d.tickets || []).length;
      }
      if (!all && mod.capsuleAll(rec)) {
        all = pulls;
        allCoins = coins;
      }
    }
    out.push({ all, allCoins, done: pulls, doneCoins: coins, tk });
  }
  const k = (f) => out.map(f);
  return {
    n,
    how,
    all: {
      mean: mean(k((r) => r.all)),
      p90: quant(
        k((r) => r.all),
        0.9,
      ),
      coins: mean(k((r) => r.allCoins)),
    },
    done: {
      mean: mean(k((r) => r.done)),
      p90: quant(
        k((r) => r.done),
        0.9,
      ),
      coins: mean(k((r) => r.doneCoins)),
    },
    tickets: { perPull: mean(k((r) => r.tk)) / Math.max(1, mean(k((r) => r.done))) },
  };
}

// 気になる所（しきいは TH）。rep は analyze の かえす 形
export function flagsOf(rep, T = TH) {
  const out = [];
  const P = (x) => Math.round(x * 100);
  // 数が 少なくて たまたま かも しれない ものは 出さない（95% の はばが 物さしの 数を ふくまない ときだけ）
  const sure = (st, ref) => st && st.n && (st.hi < ref || st.lo > ref);
  if (rep.chars) {
    const { avgMe, avgVs, rows } = rep.chars;
    for (const c of rows) {
      const dMe = P(c.me.p - avgMe);
      const dVs = P(c.vs.p - avgVs);
      if (Math.abs(dMe) > T.char && sure(c.me, avgMe)) {
        out.push({
          kind: 'chars',
          text: `${c.name}（${c.type}）を 自分で 使うと 勝率 ${P(c.me.p)}%（へいきん ${P(avgMe)}%・${dMe > 0 ? '+' : ''}${dMe}）${dMe > 0 ? '：強すぎ かも' : '：弱すぎ かも'}`,
        });
      }
      if (Math.abs(dVs) > T.char && sure(c.vs, avgVs)) {
        out.push({
          kind: 'chars',
          text: `CPU の ${c.name}に 勝てる 率 ${P(c.vs.p)}%（へいきん ${P(avgVs)}%・${dVs > 0 ? '+' : ''}${dVs}）${dVs < 0 ? '：CPU で 強すぎ かも' : '：CPU で 弱すぎ かも'}`,
        });
      }
    }
  }
  if (rep.tower?.floors) {
    const fl = rep.tower.floors;
    for (let i = 1; i < fl.length; i++) {
      const a = fl[i - 1].skills.normal;
      const b = fl[i].skills.normal;
      if (a && b && P(a.p - b.p) > T.wall && b.hi < a.p) {
        out.push({
          kind: 'tower',
          text: `タワー ${fl[i].floor}階で かべ：ふつうの 勝率 ${P(a.p)}% → ${P(b.p)}%（${P(b.p - a.p)}）`,
        });
      }
    }
    const f1 = fl[0]?.skills.beginner;
    if (f1 && f1.n && f1.hi < 0.5) {
      out.push({
        kind: 'tower',
        text: `はじめての 子が タワー 1階で 勝てる 率 ${P(f1.p)}%：1階は 半分 以上 勝てる ように したい`,
      });
    }
  }
  if (rep.cup) {
    for (const c of rep.cup.cups) {
      for (let i = 1; i < c.rounds.length; i++) {
        const a = c.rounds[i - 1].skills.normal;
        const b = c.rounds[i].skills.normal;
        if (a && b && P(a.p - b.p) > T.wall && b.hi < a.p) {
          out.push({
            kind: 'cup',
            text: `${c.name}の ${c.rounds[i].name}で かべ：ふつうの 勝率 ${P(a.p)}% → ${P(b.p)}%（${P(b.p - a.p)}）`,
          });
        }
      }
    }
  }
  if (rep.tower?.climbs) {
    for (const c of rep.tower.climbs) {
      if (c.skill === 'normal' && c.top < 0.5) {
        out.push({
          kind: 'tower',
          text: `ふつうの 子が タワーの てっぺんまで 行ける 率 ${P(c.top)}%（いちばん 負けた 階：${c.stuck}階）`,
        });
      }
    }
  }
  if (rep.surv) {
    for (const s of rep.surv.skills) {
      if (s.skill === 'normal' && s.mean < T.survMin) {
        out.push({
          kind: 'surv',
          text: `サバイバル：ふつうの 子の 勝ちぬきが へいきん ${s.mean.toFixed(1)}人（${T.survMin}人 より 少ない：むずかしすぎ かも）`,
        });
      }
      if (s.skill === 'normal' && s.mean > T.survMax) {
        out.push({
          kind: 'surv',
          text: `サバイバル：ふつうの 子の 勝ちぬきが へいきん ${s.mean.toFixed(1)}人（${T.survMax}人 より 多い：おわらない かも）`,
        });
      }
    }
  }
  if (rep.happen) {
    const none = rep.happen.rows.find((h) => h.key === 'none');
    if (none) {
      for (const h of rep.happen.rows) {
        if (h.key !== 'none' && Math.abs(P(h.p - none.p)) > T.happen && sure(h, none.p)) {
          out.push({
            kind: 'happen',
            text: `ハプニング「${h.name}」の 勝率 ${P(h.p)}%（なし ${P(none.p)}%・${P(h.p - none.p) > 0 ? '+' : ''}${P(h.p - none.p)}）`,
          });
        }
      }
    }
  }
  if (rep.lv) {
    for (const c of rep.lv.rows) {
      if (P(c.diff) > T.lv && c.lv5.lo > c.lv1.p) {
        out.push({
          kind: 'lv',
          text: `なかよし Lv5 の ${c.name}（${c.type}）：勝率 +${P(c.diff)}（Lv1 ${P(c.lv1.p)}% → Lv5 ${P(c.lv5.p)}%）：強く なりすぎ かも`,
        });
      }
    }
  }
  if (rep.gear) {
    for (const r of rep.gear.rows) {
      if (r.lift != null) {
        const d = P(r.lift);
        const where = COND_NAME[r.cond] || r.cond;
        if (Math.abs(d) > T.gear && sure(r, r.base.p)) {
          out.push({
            kind: 'gear',
            text: `ギア「${r.name}」（${where}）：勝率 ${P(r.p)}%（いつもの ${P(r.base.p)}%・${d > 0 ? '+' : ''}${d}）${d > 0 ? '：強すぎ かも' : '：弱すぎ かも'}`,
          });
        }
      }
    }
  }
  if (rep.my) {
    for (const r of rep.my.rows) {
      if (r.lift != null) {
        const d = P(r.lift);
        if (d > T.my && sure(r, r.base.p)) {
          out.push({
            kind: 'my',
            text: `マイせんしゅ「${r.name}」：勝率 ${P(r.p)}%（はじめの 4人 ${P(r.base.p)}%・+${d}）：強すぎ かも`,
          });
        }
      }
    }
  }
  if (rep.ticket) {
    for (const r of rep.ticket.rows) {
      if (r.key !== 'none' && r.lift.normal != null) {
        const d = P(r.lift.normal);
        if (d > T.tkMax) {
          out.push({
            kind: 'ticket',
            text: `へんしんチケット「${r.name}」：ふつうの 子の 勝率が +${d}（むずかしい 階 ${rep.ticket.floors.join('・')}の へいきん）：強すぎ かも`,
          });
        }
        if (d < T.tkMin) {
          out.push({
            kind: 'ticket',
            text: `へんしんチケット「${r.name}」：ふつうの 子の 勝率が ${d >= 0 ? '+' : ''}${d}：つかう 意味が 少ない かも`,
          });
        }
      }
    }
  }
  if (rep.coins) {
    // いちばん もうかる 遊びが ほかの 倍 ちかく：その 遊びばかりに なる かも
    const nm = rep.coins.modes
      .filter((m) => m.skill === 'normal' && m.coinsPerHour)
      .sort((a, b) => b.coinsPerHour - a.coinsPerHour);
    if (nm.length > 1 && nm[0].coinsPerHour > T.coinGap * nm[1].coinsPerHour) {
      out.push({
        kind: 'coins',
        text: `ふつうの 子は ${nm[0].label}が いちばん コインが たまる（1時間 ${Math.round(nm[0].coinsPerHour)}・つぎは ${nm[1].label} ${Math.round(nm[1].coinsPerHour)}）：その 遊びばかりに なる かも`,
      });
    }
    for (const m of rep.coins.modes) {
      if (m.skill === 'normal') {
        if (m.hoursAll != null && m.hoursAll > T.hoursMax) {
          out.push({
            kind: 'coins',
            text: `${m.label}だけで 遊ぶと、ふつうの 子が 全員 そろうまで 約 ${m.hoursAll.toFixed(1)} 時間（${T.hoursMax} 時間 より 長い）`,
          });
        }
        if (m.hoursAll != null && m.hoursAll < T.hoursMin) {
          out.push({
            kind: 'coins',
            text: `${m.label}だけで 遊ぶと、ふつうの 子が 全員 そろうまで 約 ${m.hoursAll.toFixed(1)} 時間（${T.hoursMin} 時間 より 短い：すぐ そろいすぎ）`,
          });
        }
        if (m.minPerMatch > T.matchMin) {
          out.push({
            kind: 'coins',
            text: `${m.label}の 1試合が 約 ${m.minPerMatch.toFixed(1)} 分（${T.matchMin} 分 より 長い）`,
          });
        }
      }
    }
  }
  return out;
}

// ---------- 試合の 仕事を 作る ----------
const pick = (a) => a[Math.floor(Math.random() * a.length)];
export function buildTasks(suites, meta, scale = 1, skills = SKILLS) {
  const n = (k) => Math.max(1, Math.round(N[k] * scale));
  const T = [];
  const keys = meta.roster;
  const start = meta.start;
  const others = (me) => keys.filter((k) => k !== me);
  if (suites.includes('tower')) {
    for (const skill of skills) {
      for (let i = 0; i < n('climb'); i++) {
        T.push({ suite: 'climb', fn: 'climb', o: { me: start[i % start.length], skill, cap: CLIMB_CAP } });
      }
    }
  }
  if (suites.includes('surv')) {
    for (const skill of skills) {
      for (let i = 0; i < n('surv'); i++) {
        T.push({ suite: 'surv', fn: 'surv', o: { me: start[i % start.length], skill, cap: SURV_CAP } });
      }
    }
  }
  if (suites.includes('cup') && meta.cups) {
    for (const skill of skills) {
      for (const c of meta.cups) {
        for (let r = 0; r < meta.rounds.length; r++) {
          for (let i = 0; i < n('cup'); i++) {
            const me = start[i % start.length];
            T.push({ suite: 'cup', fn: 'cup', o: { me, cpu: pick(others(me)), cup: c.id, round: r, skill } });
          }
        }
      }
    }
  }
  if (suites.includes('chars')) {
    for (const me of keys) {
      for (const cpu of others(me)) {
        for (let i = 0; i < n('chars'); i++) {
          T.push({
            suite: 'chars',
            fn: 'play',
            o: { me, cpu, format: 'game1', lv: 1, court: 'hard', weather: 'sunny', skill: 'normal' },
          });
        }
      }
    }
  }
  // floor：タワーの 階ごと だけ（1かいから のぼるのは なし。数を ふやして 階の 強さを 合わせる とき）
  if (suites.includes('tower') || suites.includes('floor')) {
    for (const skill of skills) {
      for (const f of meta.tower) {
        for (let i = 0; i < n('floor'); i++) {
          T.push({ suite: 'floor', fn: 'floor', o: { me: start[i % start.length], floor: f.floor, skill } });
        }
      }
    }
  }
  if (suites.includes('happen')) {
    for (const h of ['none', ...meta.happen]) {
      for (let i = 0; i < n('happen'); i++) {
        const me = start[i % start.length];
        T.push({
          suite: 'happen',
          fn: 'play',
          o: {
            me,
            cpu: pick(others(me)),
            format: 'game1',
            lv: 1,
            court: 'hard',
            weather: 'sunny',
            skill: 'normal',
            happen: h === 'none' ? null : h,
          },
          tag: h,
        });
      }
    }
  }
  if (suites.includes('lv')) {
    for (const me of LV_CHARS.filter((k) => keys.includes(k))) {
      for (const lvMe of [1, 5]) {
        for (let i = 0; i < n('lv'); i++) {
          T.push({
            suite: 'lv',
            fn: 'play',
            o: {
              me,
              cpu: pick(others(me)),
              format: 'game1',
              lv: 1,
              court: 'hard',
              weather: 'sunny',
              skill: 'normal',
              lvMe,
            },
            tag: lvMe,
          });
        }
      }
    }
  }
  if (suites.includes('ticket')) {
    for (const skill of skills.filter((k) => TICKET_SKILLS.includes(k))) {
      for (const floor of TICKET_FLOORS.filter((f) => meta.tower.some((t) => t.floor === f))) {
        for (const v of ['none', ...(meta.variants || [])]) {
          for (let i = 0; i < n('ticket'); i++) {
            T.push({
              suite: 'ticket',
              fn: 'floor',
              o: { me: start[i % start.length], floor, skill, meVariant: v === 'none' ? null : v },
              tag: v,
            });
          }
        }
      }
    }
  }
  if (suites.includes('gear') && meta.gear) {
    // 仕事：場所（コート・天気）ごとに くらべる ギア。'std'（いつもの）・'racket.big'・'shoes.spike' …
    const items = [
      'std',
      ...['racket', 'shoes'].flatMap((s) =>
        (meta.gear[s] || []).filter((id) => id !== 'std').map((id) => `${s}.${id}`),
      ),
    ];
    const jobs = new Map();
    const add = (c, k) => {
      const ck = condKey(c);
      if (!jobs.has(ck)) jobs.set(ck, { c, ks: new Set() });
      jobs.get(ck).ks.add(k);
    };
    for (const k of items) add(GEAR_BASE, k);
    for (const [k, cs] of Object.entries(GEAR_HOME)) {
      if (items.includes(k)) {
        for (const c of cs) {
          add(c, 'std');
          add(c, k);
        }
      }
    }
    for (const { c, ks } of jobs.values()) {
      for (const k of ks) {
        for (let i = 0; i < n('gear'); i++) {
          const me = start[i % start.length];
          const [slot, id] = k === 'std' ? [null, null] : k.split('.');
          T.push({
            suite: 'gear',
            fn: 'play',
            tag: k,
            cond: condKey(c),
            o: {
              me,
              cpu: pick(others(me)),
              format: 'game1',
              lv: 1,
              court: c.court,
              weather: c.weather,
              skill: 'normal',
              gear: { racket: slot === 'racket' ? id : 'std', shoes: slot === 'shoes' ? id : 'std' },
            },
          });
        }
      }
    }
  }
  if (suites.includes('my')) {
    // 組み合わせ × 相手（12人）× n ・物さし（はじめの 4人 × 相手 × n）
    const play = (tag, me, cpu, my = null) => ({
      suite: 'my',
      fn: 'play',
      tag,
      o: { me, cpu, format: 'game1', lv: 1, court: 'hard', weather: 'sunny', skill: 'normal', ...(my ? { my } : {}) },
    });
    for (const b of MY_BUILDS) {
      for (const cpu of keys) for (let i = 0; i < n('my'); i++) T.push(play(b.key, 'my', cpu, myDef(b)));
    }
    for (const me of start) {
      for (const cpu of others(me)) for (let i = 0; i < n('my'); i++) T.push(play('base', me, cpu));
    }
  }
  if (suites.includes('coins')) {
    for (const skill of skills) {
      for (let i = 0; i < n('free'); i++) {
        const me = start[i % start.length];
        T.push({
          suite: 'free',
          fn: 'play',
          o: { me, cpu: pick(others(me)), format: 'game1', lv: 1, court: 'hard', weather: 'sunny', skill },
        });
      }
    }
  }
  return T;
}

// ---------- まとめる ----------
const P = (x) => `${Math.round(x * 100)}%`;
const PR = (s) => (s && s.n ? `${P(s.p)} <small>(${Math.round(s.lo * 100)}–${Math.round(s.hi * 100)})</small>` : '—');
export function analyze(tasks, meta, game, capsule) {
  const ok = tasks.filter((t) => t.r);
  const by = groupBy(ok, (t) => t.suite);
  const rep = { meta: { roster: meta.roster, skills: meta.skills, real: REAL, th: TH } };
  const nm = (k) => meta.chars[k]?.name || k;
  const ty = (k) => meta.chars[k]?.type || '';
  if (by.chars) {
    const rs = by.chars;
    const rows = meta.roster.map((k) => {
      const mine = rs.filter((t) => t.o.me === k).map((t) => t.r);
      const vs = rs.filter((t) => t.o.cpu === k).map((t) => t.r);
      return { key: k, name: nm(k), type: ty(k), me: stat(mine), vs: stat(vs) };
    });
    const grid = {};
    for (const a of meta.roster) {
      grid[a] = {};
      for (const b of meta.roster) {
        if (a !== b) grid[a][b] = stat(rs.filter((t) => t.o.me === a && t.o.cpu === b).map((t) => t.r));
      }
    }
    rep.chars = {
      rows,
      grid,
      avgMe: mean(rows.map((r) => r.me.p)),
      avgVs: mean(rows.map((r) => r.vs.p)),
      all: stat(rs.map((t) => t.r)),
    };
  }
  if (by.floor || by.climb) {
    rep.tower = {};
    if (by.floor) {
      rep.tower.floors = meta.tower.map((f) => ({
        ...f,
        name: nm(f.cpu),
        skills: Object.fromEntries(
          meta.skills.map((s) => [
            s,
            stat(by.floor.filter((t) => t.o.floor === f.floor && t.o.skill === s).map((t) => t.r)),
          ]),
        ),
      }));
    }
    if (by.climb) {
      rep.tower.climbs = meta.skills.map((s) => {
        const cs = by.climb.filter((t) => t.o.skill === s).map((t) => t.r);
        const losses = {};
        for (const c of cs) for (const l of c.log) if (!l.won) losses[l.floor] = (losses[l.floor] || 0) + 1;
        const stuck = Object.entries(losses).sort((a, b) => b[1] - a[1])[0];
        const matches = cs.map((c) => c.log.length);
        const real = cs.map((c) => c.log.reduce((t, l) => t + l.secs + REAL.match + REAL.special * l.sp, 0));
        const coins = cs.map((c) =>
          c.log.reduce(
            (t, l) =>
              t +
              coinsOf(game.matchCoins, game.CONFIG.coins, l, {
                mode: 'tower',
                floor: l.floor,
                boss: l.boss,
                final: l.final,
              }),
            0,
          ),
        );
        return {
          skill: s,
          n: cs.length,
          capped: cs.filter((c) => !c.top && c.log.length >= CLIMB_CAP).length,
          top: cs.length ? cs.filter((c) => c.top).length / cs.length : 0,
          matches: mean(matches),
          minutes: mean(real) / 60,
          coins: mean(coins),
          stuck: stuck ? +stuck[0] : '—',
          losses,
          coinsPerHour: mean(real) ? (mean(coins) / mean(real)) * 3600 : 0,
          secsPerMatch: mean(real) / Math.max(1, mean(matches)),
        };
      });
    }
  }
  if (by.surv) {
    const runs = by.surv.map((t) => t.r);
    const allMatches = runs.flatMap((r) => r.log.map((l) => ({ ...l, skill: r.skill })));
    const skills = meta.skills.map((s) => {
      const rs = runs.filter((r) => r.skill === s);
      const w = rs.map((r) => r.wins);
      const real = rs.map((r) =>
        r.log.reduce((t, l) => t + l.secs + REAL.match + REAL.special * l.sp + (l.happen ? REAL.happen : 0), 0),
      );
      const coins = rs.map((r) =>
        r.log.reduce((t, l) => t + coinsOf(game.matchCoins, game.CONFIG.coins, l, { mode: 'surv', boss: l.boss }), 0),
      );
      const ms = allMatches.filter((l) => l.skill === s);
      const matches = mean(rs.map((r) => r.log.length));
      const band = (a, b) => {
        const x = ms.filter((l) => l.n >= a && l.n <= b && !l.boss);
        return { n: x.length, p: x.length ? x.filter((l) => l.won).length / x.length : 0 };
      };
      const boss = ms.filter((l) => l.boss);
      return {
        skill: s,
        n: rs.length,
        mean: mean(w),
        median: median(w),
        max: Math.max(0, ...w),
        minutes: mean(real) / 60,
        coins: mean(coins),
        matches,
        coinsPerHour: mean(real) ? (mean(coins) / mean(real)) * 3600 : 0,
        secsPerMatch: mean(real) / Math.max(1, matches),
        bands: { '1〜4': band(1, 4), '6〜9': band(6, 9), '11〜': band(11, 999) },
        boss: { n: boss.length, p: boss.length ? boss.filter((l) => l.won).length / boss.length : 0 },
      };
    });
    const hap = groupBy(
      allMatches.filter((l) => !l.boss),
      (l) => l.happen || 'none',
    );
    rep.surv = {
      skills,
      happen: Object.entries(hap).map(([k, a]) => ({
        key: k,
        name: k === 'none' ? 'なし' : meta.happenName[k] || k,
        n: a.length,
        p: a.filter((l) => l.won).length / a.length,
      })),
    };
  }
  if (by.cup) {
    rep.cup = {
      cups: meta.cups.map((c) => ({
        ...c,
        rounds: meta.rounds.map((R, r) => ({
          ...R,
          level: c.levels[r],
          gear: c.gear?.[r] || 0,
          skills: Object.fromEntries(
            meta.skills.map((s) => [
              s,
              stat(by.cup.filter((t) => t.o.cup === c.id && t.o.round === r && t.o.skill === s).map((t) => t.r)),
            ]),
          ),
        })),
      })),
    };
  }
  if (by.happen) {
    const g = groupBy(by.happen, (t) => t.tag);
    rep.happen = {
      rows: ['none', ...meta.happen]
        .filter((k) => g[k])
        .map((k) => ({ key: k, name: k === 'none' ? 'なし' : meta.happenName[k] || k, ...stat(g[k].map((t) => t.r)) })),
    };
  }
  if (by.lv) {
    rep.lv = {
      rows: LV_CHARS.filter((k) => by.lv.some((t) => t.o.me === k)).map((k) => {
        const lv1 = stat(by.lv.filter((t) => t.o.me === k && t.tag === 1).map((t) => t.r));
        const lv5 = stat(by.lv.filter((t) => t.o.me === k && t.tag === 5).map((t) => t.r));
        return { key: k, name: nm(k), type: ty(k), lv1, lv5, diff: lv5.p - lv1.p };
      }),
    };
  }
  if (by.ticket) {
    const floors = TICKET_FLOORS.filter((f) => by.ticket.some((t) => t.o.floor === f));
    const vs = ['none', ...(meta.variants || [])].filter((v) => by.ticket.some((t) => t.tag === v));
    const cell = (v, f, s) =>
      stat(by.ticket.filter((t) => t.tag === v && t.o.floor === f && t.o.skill === s).map((t) => t.r));
    const skills = meta.skills.filter((s) => by.ticket.some((t) => t.o.skill === s));
    const rows = vs.map((v) => ({
      key: v,
      name: v === 'none' ? 'へんしん なし' : meta.variantName?.[v] || v,
      cells: Object.fromEntries(floors.map((f) => [f, Object.fromEntries(skills.map((s) => [s, cell(v, f, s)]))])),
    }));
    const avg = (r, s) => mean(floors.map((f) => r.cells[f][s].p).filter((x) => x != null));
    const none = rows.find((r) => r.key === 'none');
    for (const r of rows) r.lift = Object.fromEntries(skills.map((s) => [s, none ? avg(r, s) - avg(none, s) : 0]));
    rep.ticket = { floors, skills, rows };
  }
  if (by.gear) {
    const rows = [];
    const conds = [...new Set(by.gear.map((t) => t.cond))];
    for (const cond of conds) {
      const g = groupBy(
        by.gear.filter((t) => t.cond === cond),
        (t) => t.tag,
      );
      const base = g.std ? stat(g.std.map((t) => t.r)) : null;
      for (const k of Object.keys(g).sort((a, b) => (a === 'std' ? -1 : b === 'std' ? 1 : 0))) {
        const s = stat(g[k].map((t) => t.r));
        rows.push({
          key: k,
          cond,
          name: meta.gearName?.[k] || k,
          ...s,
          base,
          lift: base && k !== 'std' ? s.p - base.p : null,
        });
      }
    }
    rep.gear = { conds, rows };
  }
  if (by.my) {
    const g = groupBy(by.my, (t) => t.tag);
    const base = g.base ? stat(g.base.map((t) => t.r)) : null;
    const rows = MY_BUILDS.filter((b) => g[b.key]).map((b) => {
      const st = stat(g[b.key].map((t) => t.r));
      return { key: b.key, name: b.name, stats: b.stats, ...st, base, lift: base ? st.p - base.p : null };
    });
    rep.my = { base, rows };
  }
  if (by.free || rep.tower?.climbs || rep.surv) {
    const CC = game.CONFIG.coins;
    const cost = game.CONFIG.capsule.cost;
    const modes = [];
    const need = capsule ? capsule.all.coins : 0;
    // hoursAll・hoursDone：カプセルを 回して いない（--suite に coins が ない）ときは null（表は —・気になる所に 出さない）
    const push = (label, skill, cph, spm, extra = {}) =>
      modes.push({
        label,
        skill,
        coinsPerHour: cph,
        pullsPerHour: cph / cost,
        minPerMatch: spm / 60,
        hoursAll: cph && capsule ? need / cph : null,
        hoursDone: cph && capsule ? capsule.done.coins / cph : null,
        ...extra,
      });
    if (by.free) {
      for (const s of meta.skills) {
        const rs = by.free.filter((t) => t.o.skill === s).map((t) => t.r);
        if (!rs.length) continue;
        const c = mean(rs.map((r) => coinsOf(game.matchCoins, CC, r, { mode: 'free' })));
        const sec = mean(rs.map((r) => realSecs(r)));
        push('フリーたいせん（ふつうの CPU）', s, (c / sec) * 3600, sec, { win: stat(rs).p, coinsPerMatch: c });
      }
    }
    if (rep.tower?.climbs) {
      for (const c of rep.tower.climbs) {
        if (c.n) {
          push('タワー（1かいから のぼる）', c.skill, c.coinsPerHour, c.secsPerMatch, {
            coinsPerMatch: c.coins / Math.max(1, c.matches),
          });
        }
      }
    }
    if (rep.surv) {
      for (const s of rep.surv.skills) {
        if (s.n) {
          push('サバイバル', s.skill, s.coinsPerHour, s.secsPerMatch, {
            coinsPerMatch: s.coins / Math.max(1, s.matches),
          });
        }
      }
    }
    rep.coins = { cost, capsule, modes };
  } else if (capsule) rep.coins = { cost: game.CONFIG.capsule.cost, capsule, modes: [] };
  rep.flags = flagsOf(rep);
  return rep;
}

// ---------- 表（Markdown） ----------
export function toMarkdown(rep, info) {
  const L = [];
  const sk = (s) => SKILL_NAME[s] || s;
  L.push('# 自動バランス監査', '');
  L.push(
    `- 日時：${info.when}・試合 ${info.matches} 回（エラー ${info.errors}）・かかった 時間 ${info.minutes.toFixed(1)} 分・ページ ${info.jobs} つ`,
  );
  L.push(
    `- 自動の 自分：うごきは いどうアシスト。押す 時刻 ＝ ジャスト ＋ ずれ（ふつう分布）。うでまえ：${info.skills.map((s) => `${sk(s.key)}（ずれ ±${s.sd}秒・おくれ ${s.bias}・押しわすれ ${P(s.skip)}・チャンスに 従う ${P(s.follow)}）`).join('／')}`,
  );
  L.push(
    `- 本物の 時間の 見つもり：ゲームの 時計 ＋ 1試合 ${REAL.match}秒 ＋ ひっさつの リプレイ ${REAL.special}秒／回 ＋ イベント球の 帯 ${REAL.happen}秒`,
  );
  L.push('- 勝率の（ ）は 95% の はば。数が 少ない ところは はばが 広い', '');
  L.push('## 気になる所', '');
  if (rep.flags.length) for (const f of rep.flags) L.push(`- ${f.text}`);
  else L.push('- なし（しきいを こえた ところは ない）');
  L.push('');
  if (rep.chars) {
    const c = rep.chars;
    L.push('## キャラ（ふつうの 子・ふつうの CPU・1ゲーム・ハード・はれ）', '');
    L.push(`ぜんぶで ${c.all.n} 試合・勝率 ${P(c.all.p)}・へいきん ラリー ${c.all.rally.toFixed(1)}`, '');
    L.push(
      '| キャラ | タイプ | 自分で 使って 勝つ | CPU の この キャラに 勝つ | ラリー | 自分の ひっさつ／試合 |',
      '|---|---|---|---|---|---|',
    );
    for (const r of [...c.rows].sort((a, b) => b.me.p - a.me.p)) {
      L.push(
        `| ${r.name} | ${r.type} | ${PR(r.me)} | ${PR(r.vs)} | ${r.me.rally.toFixed(1)} | ${r.me.sp.toFixed(2)} |`,
      );
    }
    L.push('', '<details><summary>組み合わせ（たて：自分・よこ：CPU。自分の 勝率）</summary>', '');
    const ks = rep.meta.roster;
    const nm = Object.fromEntries(c.rows.map((r) => [r.key, r.name]));
    L.push(`| | ${ks.map((k) => nm[k]).join(' | ')} |`, `|---|${ks.map(() => '---').join('|')}|`);
    for (const a of ks) {
      L.push(
        `| ${nm[a]} | ${ks.map((b) => (a === b ? '—' : c.grid[a][b].n ? Math.round(c.grid[a][b].p * 100) : '')).join(' | ')} |`,
      );
    }
    L.push('', '</details>', '');
  }
  if (rep.tower) {
    L.push('## タワー', '');
    if (rep.tower.floors) {
      L.push('1つの 階ごとの 勝率（はじめの 4人で 遊んだ とき）', '');
      L.push(
        `| 階 | 相手 | つよさ | ${info.skills.map((s) => sk(s.key)).join(' | ')} | 試合の 長さ（ふつう） |`,
        `|---|---|---|${info.skills.map(() => '---').join('|')}|---|`,
      );
      for (const f of rep.tower.floors) {
        const tag = [
          f.variant
            ? { giant: 'きょだい', gold: 'ゴールド', rampage: 'ぼうそう', dark: 'ダーク' }[f.variant] || f.variant
            : '',
          f.hp ? 'HP' : '',
          f.format === 'game3' ? '3ゲーム' : '',
        ]
          .filter(Boolean)
          .join('・');
        L.push(
          `| ${f.floor} | ${f.name}${tag ? `（${tag}）` : ''} | ${f.level} | ${info.skills.map((s) => PR(f.skills[s.key])).join(' | ')} | ${f.skills.normal ? `${(f.skills.normal.real / 60).toFixed(1)}分` : '—'} |`,
        );
      }
      L.push('');
    }
    if (rep.tower.climbs) {
      L.push(`1かいから てっぺんまで（まけたら 同じ 階に もう一度）。${CLIMB_CAP} 試合で うちきり`, '');
      L.push(
        '| うでまえ | てっぺんまで 行けた | 試合の 数 | 時間 | コイン | いちばん 負けた 階 | 階ごとの 負け |',
        '|---|---|---|---|---|---|---|',
      );
      for (const c of rep.tower.climbs) {
        L.push(
          `| ${sk(c.skill)} | ${P(c.top)}（${c.n}回${c.capped ? `・うちきり ${c.capped}` : ''}） | ${c.matches.toFixed(1)} | ${c.minutes.toFixed(0)}分 | ${Math.round(c.coins)} | ${c.stuck} | ${
            Object.entries(c.losses)
              .map(([f, k]) => `${f}階×${k}`)
              .join(' ') || '—'
          } |`,
        );
      }
      L.push('');
    }
  }
  if (rep.surv) {
    L.push('## サバイバル', '');
    L.push(
      '| うでまえ | 勝ちぬき へいきん | まん中 | 最高 | 1〜4人目 | 6〜9人目 | 11人目〜 | ボス | 1回の 時間 |',
      '|---|---|---|---|---|---|---|---|---|',
    );
    for (const s of rep.surv.skills) {
      L.push(
        `| ${sk(s.skill)} | ${s.mean.toFixed(1)} | ${s.median} | ${s.max} | ${P(s.bands['1〜4'].p)} | ${s.bands['6〜9'].n ? P(s.bands['6〜9'].p) : '—'} | ${s.bands['11〜'].n ? P(s.bands['11〜'].p) : '—'} | ${s.boss.n ? P(s.boss.p) : '—'} | ${s.minutes.toFixed(0)}分 |`,
      );
    }
    L.push(
      '',
      `ハプニングごとの 勝率（サバイバルの ボス 以外）：${rep.surv.happen.map((h) => `${h.name} ${P(h.p)}（${h.n}）`).join('・')}`,
      '',
    );
  }
  if (rep.cup) {
    L.push('## トーナメント（はじめの 4人・相手は くじ。CPU の ギアは カップの 回ごと）', '');
    L.push(
      `| カップ | 回 | つよさ | CPU の ギア | ${info.skills.map((s) => sk(s.key)).join(' | ')} | 試合の 長さ（ふつう） |`,
      `|---|---|---|---|${info.skills.map(() => '---').join('|')}|---|`,
    );
    for (const c of rep.cup.cups) {
      for (const r of c.rounds) {
        L.push(
          `| ${c.name} | ${r.name} | ${r.level} | ${GEAR_SLOTS_NAME[r.gear] || r.gear} | ${info.skills.map((s) => PR(r.skills[s.key])).join(' | ')} | ${r.skills.normal?.n ? `${(r.skills.normal.real / 60).toFixed(1)}分` : '—'} |`,
        );
      }
    }
    L.push('');
  }
  if (rep.happen) {
    L.push('## ハプニング（ふつうの 子・ふつうの CPU・1ゲーム・ハード）', '');
    L.push(
      '| ハプニング | 勝率 | ラリー | 自分の ひっさつ／試合 | CPU の ひっさつ／試合 | 試合の 長さ |',
      '|---|---|---|---|---|---|',
    );
    for (const h of rep.happen.rows) {
      L.push(
        `| ${h.name} | ${PR(h)} | ${h.rally.toFixed(1)} | ${h.sp.toFixed(2)} | ${h.cpuSp.toFixed(2)} | ${(h.real / 60).toFixed(1)}分 |`,
      );
    }
    L.push('');
  }
  if (rep.lv) {
    L.push('## なかよし Lv（Lv1 と Lv5。ふつうの 子・ふつうの CPU）', '');
    L.push('| キャラ | タイプ | Lv1 | Lv5 | 差 |', '|---|---|---|---|---|');
    for (const r of rep.lv.rows) {
      L.push(
        `| ${r.name} | ${r.type} | ${PR(r.lv1)} | ${PR(r.lv5)} | ${r.diff >= 0 ? '+' : ''}${Math.round(r.diff * 100)} |`,
      );
    }
    L.push('');
  }
  if (rep.ticket) {
    const t = rep.ticket;
    L.push('## へんしんチケット（タワーの むずかしい 階で 自分が へんしん。はじめの 4人）', '');
    const ks = t.skills || info.skills.map((s) => s.key);
    L.push(
      `| へんしん | ${t.floors.flatMap((f) => ks.map((s) => `${f}階 ${sk(s)}`)).join(' | ')} | ${ks.map((s) => `上がる（${sk(s)}）`).join(' | ')} |`,
      `|---|${t.floors.flatMap(() => ks.map(() => '---')).join('|')}|${ks.map(() => '---').join('|')}|`,
    );
    for (const r of t.rows) {
      L.push(
        `| ${r.name} | ${t.floors.flatMap((f) => ks.map((s) => PR(r.cells[f][s]))).join(' | ')} | ${ks.map((s) => (r.key === 'none' ? '—' : `${r.lift[s] >= 0 ? '+' : ''}${Math.round(r.lift[s] * 100)}`)).join(' | ')} |`,
      );
    }
    L.push('');
  }
  if (rep.gear) {
    L.push('## ギア（ふつうの 子・ふつうの CPU・1ゲーム・はじめの 4人。1つずつ つけて「いつもの」と くらべる）', '');
    L.push(
      '| ギア | コート・天気 | 勝率 | いつもの との 差 | ラリー | ジャスト／試合 | 自分の ひっさつ／試合 |',
      '|---|---|---|---|---|---|---|',
    );
    for (const r of rep.gear.rows) {
      L.push(
        `| ${r.name} | ${COND_NAME[r.cond] || r.cond} | ${PR(r)} | ${r.lift == null ? '—' : `${r.lift >= 0 ? '+' : ''}${Math.round(r.lift * 100)}`} | ${r.rally.toFixed(1)} | ${r.just.toFixed(1)} | ${r.sp.toFixed(2)} |`,
      );
    }
    L.push('');
  }
  if (rep.my) {
    const st = (x) => ['power', 'speed', 'tech', 'curve', 'reach'].map((k) => x[k]).join('・');
    L.push('## マイせんしゅ（15ポイントの 組み合わせ。ふつうの 子・ふつうの CPU・1ゲーム・ひっさつは ユウの）', '');
    L.push(`- 物さし：はじめの 4人（同じ 相手と）${PR(rep.my.base)}`, '');
    L.push(
      '| 組み合わせ | パワー・スピード・テクニック・カーブ・リーチ | 勝率 | はじめの 4人 との 差 | ラリー | ジャスト／試合 |',
      '|---|---|---|---|---|---|',
    );
    for (const r of rep.my.rows) {
      L.push(
        `| ${r.name} | ${st(r.stats)} | ${PR(r)} | ${r.lift == null ? '—' : `${r.lift >= 0 ? '+' : ''}${Math.round(r.lift * 100)}`} | ${r.rally.toFixed(1)} | ${r.just.toFixed(1)} |`,
      );
    }
    L.push('');
  }
  if (rep.coins) {
    const c = rep.coins;
    L.push('## コインと なかまカプセル', '');
    if (c.capsule) {
      L.push(
        `- カプセル 1回 ${c.cost} コイン。はじめの 4人から 全員 そろう まで：へいきん ${c.capsule.all.mean.toFixed(1)} 回（10人に 9人は ${c.capsule.all.p90} 回 まで）・${Math.round(c.capsule.all.coins)} コイン`,
        `- 全員 Lv5 まで：へいきん ${c.capsule.done.mean.toFixed(1)} 回（${c.capsule.done.p90} 回 まで）・${Math.round(c.capsule.done.coins)} コイン（Lv5 の かぶりは 半分 もどる）`,
        `- へんしんチケット：1回 まわすと へいきん ${(c.capsule.tickets?.perPull || 0).toFixed(2)} まい`,
        `- トロフィー・合体ワザ・練習の コインは 入れていない（その ぶん 早く たまる）`,
        '',
      );
    }
    // K-1：まわし方ごと（10回 まとめて・スペシャル）
    const hows = [
      ['1回ずつ', c.capsule],
      ['10回 まとめて だけ', c.capsule?.multi],
      ['★★★ を スペシャルで → 10回 まとめて', c.capsule?.special],
    ].filter(([, r]) => r);
    if (hows.length > 1) {
      L.push('| まわし方 | 全員 そろう まで | 全員 Lv5 まで |', '|---|---|---|');
      for (const [label, r] of hows) {
        L.push(
          `| ${label} | ${Math.round(r.all.coins)} コイン（${r.all.mean.toFixed(1)} 回） | ${Math.round(r.done.coins)} コイン（${r.done.mean.toFixed(1)} 回） |`,
        );
      }
      L.push('');
    }
    if (c.modes.length) {
      L.push(
        '| 遊び | うでまえ | 1試合の 時間 | 1試合の コイン | 1時間の コイン | 1時間の カプセル | 全員 そろう まで | 全員 Lv5 まで |',
        '|---|---|---|---|---|---|---|---|',
      );
      for (const m of c.modes) {
        L.push(
          `| ${m.label} | ${sk(m.skill)} | ${m.minPerMatch.toFixed(1)}分 | ${m.coinsPerMatch ? Math.round(m.coinsPerMatch) : '—'} | ${Math.round(m.coinsPerHour)} | ${m.pullsPerHour.toFixed(1)} | ${m.hoursAll != null ? `${m.hoursAll.toFixed(1)}時間` : '—'} | ${m.hoursDone != null ? `${m.hoursDone.toFixed(1)}時間` : '—'} |`,
        );
      }
      L.push('');
    }
  }
  L.push('## 読み方の 注意', '');
  L.push(
    '- 自動の 自分は 子どもでは ない（うごきは アシスト・押す 時刻だけ ばらつく）。くらべる ための 物さし として 使う',
  );
  L.push(
    '- 数を 変えたら もう一度 回して、前の balance.json と くらべる。変える かどうかは タブレットで 遊んで きめる',
  );
  return `${L.join('\n')}\n`;
}

// ---------- ブラウザで 回す ----------
async function openPage(browser, url, bot) {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 400 }, deviceScaleFactor: 1 });
  await routeCDN(ctx);
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('tennis.tutAsked', '1');
      localStorage.setItem(
        'tennis.seen',
        JSON.stringify(['boss', 'bossHp', 'rage', 'combo', 'miracle', 'power', 'lobdrop', 'fever']),
      );
    } catch {
      /* なくても 動く */
    }
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`${url}/index.html?sim=1&demo=0`, { waitUntil: 'load', timeout: 180000 });
  await page.waitForSelector('#title:not(.loading)', { timeout: 180000 });
  await page.addScriptTag({ path: bot });
  return { page, ctx, errs };
}

export async function run({ suites = SUITES, scale = 1, jobs = 3, skills = SKILLS, out } = {}) {
  const t0 = Date.now();
  const dir = abs(out || `assets/_report/balance/${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}`);
  const game = {
    CONFIG: (await import(pathToFileURL(abs('js/config.js')).href)).CONFIG,
    matchCoins: (await import(pathToFileURL(abs('js/coins.js')).href)).matchCoins,
  };
  const capMod = await import(pathToFileURL(abs('js/capsule.js')).href);
  const capN = Math.max(200, Math.round(N.capsule * scale));
  const capsule = suites.includes('coins') ? capsuleRuns(capMod, game.CONFIG.capsule, capN) : null;
  if (capsule && capMod.capsuleMulti) {
    for (const how of ['multi', 'special']) {
      capsule[how] = capsuleRuns(capMod, game.CONFIG.capsule, capN, Math.random, how);
    }
  } // K-1：10回 まとめて・スペシャル
  let tasks = [];
  let meta = null;
  let pages;
  const { server, url } = await startServer();
  const browser = await launch();
  try {
    log.step(`ゲームを ${jobs} ページ ひらく（?sim=1）`);
    const bot = path.join(PIPE_DIR, 'lib', 'balance-bot.js');
    pages = await Promise.all(Array.from({ length: jobs }, () => openPage(browser, url, bot)));
    meta = await pages[0].page.evaluate(() => {
      const S = window.__game.sim;
      const B = window.__balance;
      return {
        roster: S.ROSTER.slice(),
        start: ['yu', 'gaku', 'haru', 'rin'].filter((k) => S.ROSTER.includes(k)),
        chars: Object.fromEntries(S.ROSTER.map((k) => [k, { name: S.CHARACTERS[k].name, type: S.CHARACTERS[k].type }])),
        tower: S.TOWER.map((f) => ({
          floor: f.floor,
          cpu: f.cpu,
          level: f.level,
          variant: f.variant || null,
          boss: !!f.boss,
          hp: f.hp || 0,
          format: f.format,
          final: !!f.final,
          gear: f.gear || null,
        })),
        cups: S.CUPS.map((c) => ({
          id: c.id,
          name: c.name,
          levels: c.levels.slice(),
          gear: (c.gear || []).slice(),
          court: c.court,
          weather: c.weather,
        })),
        rounds: S.ROUNDS.map((r) => ({ name: r.name, format: r.format })),
        happen: Object.keys(S.HAPPENINGS).filter((k) => S.happenList('hard').includes(k)),
        happenName: Object.fromEntries(Object.entries(S.HAPPENINGS).map(([k, h]) => [k, h.name])),
        variants: (S.CONFIG.capsule.tickets?.order || []).filter((v) => S.CONFIG.variants[v]?.me),
        variantName: Object.fromEntries(Object.entries(S.CONFIG.variants).map(([k, v]) => [k, v.name])),
        skillDefs: B.SKILLS,
        gear: { racket: Object.keys(S.CONFIG.gear.racket), shoes: Object.keys(S.CONFIG.gear.shoes) },
        gearName: {
          std: 'いつもの',
          ...Object.fromEntries(
            ['racket', 'shoes'].flatMap((s) =>
              Object.entries(S.CONFIG.gear[s]).map(([id, d]) => [`${s}.${id}`, d.name]),
            ),
          ),
        },
      };
    });
    meta.skills = skills;
    tasks = buildTasks(suites, meta, scale, skills);
    log.step(
      `試合の 仕事 ${tasks.length} こ（${Object.entries(groupBy(tasks, (t) => t.suite))
        .map(([k, a]) => `${k} ${a.length}`)
        .join('・')}）`,
    );
    let next = 0;
    let done = 0;
    let lastPct = -1;
    await Promise.all(
      pages.map(async (p) => {
        while (next < tasks.length) {
          const t = tasks[next++];
          try {
            t.r = await p.page.evaluate(({ fn, o }) => window.__balance[fn](o), t);
          } catch (e) {
            t.err = String(e.message || e).split('\n')[0];
          }
          done++;
          const pct = Math.floor((done / tasks.length) * 10);
          if (pct !== lastPct) {
            lastPct = pct;
            log.info(`  ${done}/${tasks.length}（${Math.round((Date.now() - t0) / 1000)}秒）`);
          }
        }
      }),
    );
  } finally {
    await browser.close();
    server.close();
  }
  const errors = tasks.filter((t) => t.err);
  const pageErrs = pages.flatMap((p) => p.errs);
  const matches = tasks.reduce((s, t) => s + (!t.r ? 0 : t.fn === 'climb' || t.fn === 'surv' ? t.r.log.length : 1), 0);
  const rep = analyze(tasks, meta, game, capsule);
  const info = {
    when: new Date().toISOString(),
    matches,
    errors: errors.length + pageErrs.length,
    minutes: (Date.now() - t0) / 60000,
    jobs,
    suites,
    scale,
    skills: skills.map((k) => ({ key: k, ...meta.skillDefs[k] })),
  };
  await ensureDir(dir);
  await writeJSON(path.join(dir, 'balance.json'), {
    info,
    report: rep,
    errors: errors.slice(0, 20).map((t) => ({ suite: t.suite, o: t.o, err: t.err })),
    pageErrors: pageErrs.slice(0, 20),
  });
  await fs.writeFile(path.join(dir, 'balance.md'), toMarkdown(rep, info));
  return { dir, rep, info, errors, pageErrs };
}

export async function cli(args) {
  const suites = list(args.suite, SUITES).filter((s) => SUITES.includes(s));
  const scale = args.quick ? 0.25 : num(args.scale, 1);
  const r = await run({
    suites,
    scale,
    jobs: Math.max(1, num(args.jobs, 3)),
    skills: list(args.skills, SKILLS).filter((s) => SKILLS.includes(s)),
    out: args.out,
  });
  log.ok(`試合 ${r.info.matches} 回・${r.info.minutes.toFixed(1)} 分 → ${rel(r.dir)}/balance.md`);
  if (r.errors.length || r.pageErrs.length) {
    log.warn(`エラー：仕事 ${r.errors.length}・ページ ${r.pageErrs.length}（balance.json の errors）`);
  }
  if (r.rep.flags.length) {
    log.warn(`気になる所 ${r.rep.flags.length}`);
    for (const f of r.rep.flags) log.info(`  - ${f.text}`);
  } else log.ok('気になる所 なし');
  if (r.pageErrs.length) process.exitCode = 1;
}
