// 全画面の自動巡回（shots --preset tour）。画面の大きさ6つで、全部の画面をクリックして回りながら撮影と検査をする
// 画面ごとに、画面の外に出たボタン、ボタンの重なり、小さすぎるボタン、文字のはみ出し、小学4年以上の漢字、鳴り続ける長い音を調べる。
// さらに、試合を始めてやめるのをくり返し、three.js の形・絵・シェーダーの数と JS のメモリが増え続けないかを調べる。
// GPU のない環境で動かすので、速さは測らない
import path from 'node:path';
import fsp from 'node:fs/promises';
import { abs, rel, log, ensureDir, writeJSON, num } from './util.mjs';
import { startServer, routeCDN } from './server.mjs';
import { launch, COUNTER } from './shots.mjs';
import { KANJI_G1, KANJI_G2, KANJI_G3 } from './kanji.mjs';

export const VIEWPORTS = [
  { id: 'ipad-land', name: 'iPad 横', width: 1180, height: 820, touch: true },
  { id: 'ipad-port', name: 'iPad 縦', width: 820, height: 1180, touch: true },
  { id: 'mini-land', name: 'iPad mini 横', width: 1133, height: 744, touch: true },
  { id: 'phone-land', name: 'スマホ 横', width: 844, height: 390, touch: true, mobile: true },
  { id: 'phone-port', name: 'スマホ 縦', width: 390, height: 844, touch: true, mobile: true },
  { id: 'pc', name: 'PC', width: 1440, height: 900, touch: false },
];

// 指で押すボタンの最小の大きさ（CSS の px）。これより小さいと、子どもの指では押しにくい
export const TAP_MIN = { w: 40, h: 32 };

// メモリを測る試合の相手。おまかせにすると、初めて出るキャラの形の分だけ増えて見えるので、毎回同じにする
export const MEM_CPU = 'gaku';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 2つの四角が重なる割合（0〜1）。小さいほうの面積に対する値
export function overlapFrac(a, b) {
  const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  if (w <= 0 || h <= 0) return 0;
  const area = (r) => Math.max(1e-6, (r.right - r.left) * (r.bottom - r.top));
  return (w * h) / Math.min(area(a), area(b));
}

// くり返しのたびに測った値が、増え続けているか。1回目は読みこみで増えるので、2回目から見る
// 最後の値が2回目より minGrow の割合を超えて大きく、最後の3回も増え続けているときに true になる。初めて出る演出で増えただけなら、途中で止まる
export function growing(values, minGrow = 0.1) {
  const v = values.filter((x) => Number.isFinite(x)).slice(1);
  if (v.length < 3) return false;
  const n = v.length;
  return v[n - 1] > v[0] * (1 + minGrow) && v[n - 1] - v[0] >= 2 && v[n - 3] < v[n - 2] && v[n - 2] < v[n - 1];
}

// 鳴り続ける長い音（ループと、8秒を超える音）を数えるコード。ページの最初に入れる
const AUDIO_TRACK = `(() => {
  const S = window.__audioTrack = { live: new Set(), started: 0 };
  const P = window.AudioBufferSourceNode && AudioBufferSourceNode.prototype;
  if (!P) return;
  const start = P.start;
  P.start = function (...a) {
    S.started++;
    if (this.loop || (this.buffer && this.buffer.duration > 8)) {
      const rec = { loop: !!this.loop, dur: this.buffer ? +this.buffer.duration.toFixed(1) : 0 };
      S.live.add(rec);
      this.addEventListener('ended', () => S.live.delete(rec));
    }
    return start.apply(this, a);
  };
})();`;

// 画面を検査する。ページの中で動くので、外の変数は使えない
// okStr は使ってよい漢字、tap はボタンの最小の大きさ
export function audit({ okStr, tap }) {
  const ok = new Set(okStr);
  const W = innerWidth;
  const H = innerHeight;
  const touch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  const vis = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) return false;
    }
    return true;
  };
  const label = (el) => {
    const id = el.id ? `#${el.id}` : '';
    const cls =
      typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/)[0]}` : '';
    const t = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 18);
    return `${el.tagName.toLowerCase()}${id}${cls}${t ? ` 「${t}」` : ''}`;
  };
  const box = (r) => [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)];
  const frac = (a, b) => {
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return w <= 0 || h <= 0 ? 0 : (w * h) / Math.max(1e-6, Math.min(a.width * a.height, b.width * b.height));
  };
  // 確認の窓（.screen ではない .overlay）が出ているときは、最も手前の窓の中だけを調べる。後ろのボタンが押せないのは正しい
  const modal = [...document.querySelectorAll('.overlay:not(.screen)')].filter(vis).pop() || null;
  const inScope = (el) => !modal || modal.contains(el);
  const scrolls = (el) => {
    for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (
        (/auto|scroll/.test(cs.overflowY) && e.scrollHeight > e.clientHeight + 2) ||
        (/auto|scroll/.test(cs.overflowX) && e.scrollWidth > e.clientWidth + 2)
      ) {
        return true;
      }
    }
    return false;
  };
  // 見えている範囲の四角。スクロールする箱の中身は、箱の見える範囲で切る。スクロールすれば見える所を、重なりや隠れと数えないため。
  // 箱の下に残るボタンの列（position: sticky）があれば、その上までを見える範囲とする
  const seen = (el) => {
    const r = el.getBoundingClientRect();
    let l = r.left;
    let t = r.top;
    let rt = r.right;
    let bt = r.bottom;
    for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (!/auto|scroll/.test(cs.overflowY + cs.overflowX)) continue;
      const c = e.getBoundingClientRect();
      l = Math.max(l, c.left);
      t = Math.max(t, c.top);
      rt = Math.min(rt, c.right);
      bt = Math.min(bt, c.bottom);
      for (const child of e.children) {
        if (child.contains(el) || getComputedStyle(child).position !== 'sticky') continue;
        const bar = child.getBoundingClientRect();
        if (bar.top > c.top + c.height / 2) bt = Math.min(bt, bar.top);
      }
    }
    return rt - l < 1 || bt - t < 1 ? null : { left: l, top: t, right: rt, bottom: bt, width: rt - l, height: bt - t };
  };
  const btns = [...new Set(document.querySelectorAll('button, .tile, [data-mode], [data-go], a[href]'))].filter(
    (b) => inScope(b) && vis(b),
  );
  const outside = [];
  const small = [];
  const overlap = [];
  const covered = [];
  for (const b of btns) {
    const r = b.getBoundingClientRect();
    if ((r.left < -2 || r.top < -2 || r.right > W + 2 || r.bottom > H + 2) && !scrolls(b)) {
      outside.push({ el: label(b), box: box(r) });
    }
    if (touch && (r.width < tap.w || r.height < tap.h)) small.push({ el: label(b), box: box(r) });
    const v = seen(b);
    const x = v ? v.left + v.width / 2 : -1;
    const y = v ? v.top + v.height / 2 : -1;
    if (x > 0 && y > 0 && x < W && y < H) {
      const top = document.elementFromPoint(x, y);
      if (top && !b.contains(top) && !top.contains(b)) covered.push({ el: label(b), by: label(top) });
    }
  }
  for (let i = 0; i < btns.length; i++) {
    for (let j = i + 1; j < btns.length; j++) {
      const a = btns[i];
      const b = btns[j];
      if (a.contains(b) || b.contains(a)) continue;
      const ra = seen(a);
      const rb = seen(b);
      const f = ra && rb ? frac(ra, rb) : 0;
      if (f > 0.12) overlap.push({ a: label(a), b: label(b), frac: +f.toFixed(2) });
    }
  }
  // 文字を直接持つ要素のうち、中身を切っているもの（overflow が hidden や clip）と、画面の外に出たもの。
  // 切らないはみ出し（overflow: visible）は、ロゴなど意図したものが多いので数えない
  const overflow = [];
  const textOutside = [];
  for (const el of document.body.querySelectorAll('*')) {
    if (!el.firstChild || /^(SCRIPT|STYLE|CANVAS|svg|path)$/.test(el.tagName) || !inScope(el)) continue;
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own || !vis(el)) continue;
    const r = el.getBoundingClientRect();
    if ((r.right > W + 2 || r.bottom > H + 2 || r.left < -2) && !scrolls(el)) {
      textOutside.push({ el: label(el), box: box(r) });
    }
    const cs = getComputedStyle(el);
    const cuts = /hidden|clip/.test(cs.overflowX) || cs.textOverflow === 'ellipsis';
    if (!cuts || el.clientWidth <= 0) continue;
    if (el.scrollWidth > el.clientWidth + 2) overflow.push({ el: label(el), over: el.scrollWidth - el.clientWidth });
  }
  // 使ってよい漢字（okStr）にない字を、見えている文字から探す
  const kanji = {};
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) {
    const t = n.textContent;
    if (!/[一-鿿]/.test(t)) continue;
    const p = n.parentElement;
    if (!p || p.closest('script,style,noscript') || !vis(p)) continue;
    for (const ch of t) {
      if (/[一-鿿]/.test(ch) && !ok.has(ch) && !kanji[ch]) kanji[ch] = t.replace(/\s+/g, ' ').trim().slice(0, 30);
    }
  }
  return { modal: modal ? label(modal) : null, outside, small, overlap, covered, overflow, textOutside, kanji };
}

// 画面の名前、BGM、鳴り続ける音、メモリなどを読む。これもページの中で動く
function probe() {
  const g = window.__game || {};
  const mem = g.renderer?.info?.memory || {};
  const live = window.__audioTrack ? [...window.__audioTrack.live].map((s) => s.dur).sort((a, b) => b - a) : [];
  return {
    screen: document.body.dataset.screen || null,
    menuing: document.body.classList.contains('menuing'),
    bgm: g.sfx?.state?.().bgm ?? null,
    longSounds: live,
    geometries: mem.geometries ?? null,
    textures: mem.textures ?? null,
    programs: g.renderer?.info?.programs?.length ?? null,
    heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
    objects: (() => {
      let n = 0;
      g.scene?.traverse?.(() => n++);
      return n || null;
    })(),
    match: !!g.G?.match,
    dom: document.getElementsByTagName('*').length,
  };
}

export async function tour({ out, only = null, loops = 8, page: pagePath = 'index.html', query = '' } = {}) {
  const { server, url } = await startServer();
  const browser = await launch({}, ['--js-flags=--expose-gc', '--enable-precise-memory-info']);
  const dir = abs(out || `assets/_report/tour/${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}`);
  await ensureDir(dir);
  const okStr = KANJI_G1 + KANJI_G2 + KANJI_G3;
  const vps = only ? VIEWPORTS.filter((v) => only.includes(v.id)) : VIEWPORTS;
  const report = { page: pagePath, at: new Date().toISOString(), viewports: [], memory: null };
  try {
    for (const [vi, vp] of vps.entries()) {
      log.step(`${vp.name}（${vp.width}×${vp.height}）`);
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: 1,
        hasTouch: !!vp.touch,
        isMobile: !!vp.mobile,
      });
      await routeCDN(context);
      await context.addInitScript(COUNTER);
      await context.addInitScript(AUDIO_TRACK);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
      page.on('console', (m) => {
        if (m.type() === 'error' && !/status of 404/.test(m.text())) errors.push(`console: ${m.text()}`);
      });
      const shots = [];
      const snap = async (name) => {
        const f = path.join(dir, `${vp.id}-${String(shots.length).padStart(2, '0')}-${name}.png`);
        await page.screenshot({ path: f });
        const a = await page.evaluate(audit, { okStr, tap: TAP_MIN });
        const p = await page.evaluate(probe);
        const stats = await page.evaluate(() => window.__gpuStats && window.__gpuStats.last);
        shots.push({ name, file: path.basename(f), ...p, stats, audit: a });
        const n =
          a.outside.length +
          a.overlap.length +
          a.covered.length +
          a.overflow.length +
          a.textOutside.length +
          Object.keys(a.kanji).length;
        log.ok(
          `${name}（${p.screen || '試合'}）${n ? `  気になる所 ${n}` : ''}${p.longSounds.length > 2 ? `  長い音 ${p.longSounds.length}` : ''}`,
        );
      };
      const click = async (sel, wait = 1600) => {
        const el = await page.$(sel);
        if (!el) return false;
        // メニューの隠れたタブ（[data-mpane]）の中のボタンなら、先にそのタブを開く
        const pane = await el
          .evaluate((e) => {
            const p = e.closest('[data-mpane]');
            return p && p.hidden ? p.dataset.mpane : null;
          })
          .catch(() => null);
        if (pane) {
          const t = await page.$(`[data-mtab="${pane}"]`);
          if (t) {
            await t.click({ force: true }).catch(() => {});
            await sleep(500);
          }
        }
        if (!(await el.isVisible().catch(() => false))) return false;
        await el.click({ force: true }).catch(() => {});
        await sleep(wait);
        return true;
      };
      // 画面が切りかわる間（ワイプ）はボタンが効かないので、終わるまで待つ
      const idle = () =>
        page
          .waitForFunction(() => !document.body.classList.contains('wiping'), null, { timeout: 8000 })
          .catch(() => {});
      const screen = () => page.evaluate(() => document.body.dataset.screen || null).catch(() => null);
      // 画面を開く。初めての人に出る練習の案内は「あとで」で閉じて、もう一度押す
      // expect の画面に着かなければ、もう1回試す
      const open = async (sel, wait, expect = null) => {
        for (let i = 0; i < 2; i++) {
          await idle();
          if (!(await click(sel, wait))) return false;
          if (await click('#tutNo', 1200)) {
            await idle();
            await click(sel, wait);
          }
          await idle();
          if (!expect || (await screen()) === expect) return true;
        }
        return (await screen()) === expect;
      };
      // メニューに戻る。メニューにいるときに戻るボタンを押すと、タイトルまで戻ってしまう
      const back = async () => {
        await idle();
        if ((await screen()) === 'menu') return;
        await click('#backBtn', 1500);
        await idle();
        if ((await screen()) !== 'menu') {
          await page.evaluate(() => window.__game?.screens?.go('menu'));
          await sleep(1200);
          await idle();
        }
      };
      try {
        await page.goto(`${url}/${pagePath}${query ? `?${query}` : ''}`, { waitUntil: 'load', timeout: 120000 });
        await page.waitForSelector('#title:not(.loading)', { timeout: 120000 }).catch(() => {});
        await sleep(2500);
        await snap('title');
        if (await click('#startBtn', 2200)) {
          await snap('menu');
          // メニューのほかのタブも撮る。練習の案内が出ているとタブを押せないので、先に閉じる
          if (await click('#tutNo', 1200)) await idle();
          for (const t of ['team', 'shop', 'rec']) {
            if (await click(`[data-mtab="${t}"]`, 700)) await snap(`menu-${t}`);
          }
          await click('[data-mtab="play"]', 500);
        }
        for (const m of ['tower', 'cup', 'surv', 'practice', 'zukan', 'capsule', 'shop', 'my']) {
          if (await open(`[data-mode="${m}"]`, 2400, m)) await snap(m);
          else errors.push(`tour: ${m} の画面に移れなかった`);
          await back();
        }
        for (const m of ['help', 'settings']) {
          if (await open(`[data-go="${m}"]`, 1800, m)) await snap(m);
          else errors.push(`tour: ${m} の画面に移れなかった`);
          await back();
        }
        if (await open('[data-mode="free"]', 2400, 'free')) {
          await snap('free');
          if (await click('button[data-format="game1"]', 2400)) {
            await snap('stage');
            await click('#stageGo', 7000);
            await snap('serve');
            await page.keyboard.press('Space');
            await sleep(2000);
            await snap('rally');
            if (await click('#quitBtn', 1200)) {
              await snap('quit');
              await click('#quitYes', 3000);
              await snap('after-quit');
            }
          }
        }
        // 最初の画面の大きさだけで、試合を始めてやめるのを loops 回くり返し、メモリを測る
        if (vi === 0 && loops > 0) {
          log.step(`メモリ：試合を始めてやめるのを ${loops}回（相手は ${MEM_CPU}）`);
          const samples = [];
          // BGM や観客の音は数秒かけて小さくなってから止まるので、それを待ってから測る
          const measure = async (label, played = null) => {
            await sleep(4500);
            await page.evaluate(() => window.gc && window.gc());
            await sleep(300);
            const p = await page.evaluate(probe);
            samples.push({ label, played, ...p });
            log.info(
              `  ${label}${played === false ? '（試合が始まらなかった）' : ''}：形 ${p.geometries}・絵 ${p.textures}・シェーダー ${p.programs}・シーンの物 ${p.objects}・JS ${p.heapMB}MB・長い音 ${p.longSounds.length}`,
            );
          };
          await sleep(1500);
          await measure('開始前');
          for (let i = 1; i <= loops; i++) {
            if (!(await open('[data-mode="free"]', 2400, 'free'))) {
              await page.evaluate(() => window.__game?.screens?.go('menu'));
              await sleep(1500);
              await open('[data-mode="free"]', 2400, 'free');
            }
            await click(`#pickCpu [data-k="${MEM_CPU}"]`, 600);
            await click('button[data-format="game1"]', 2400);
            await click('#stageGo', 6000);
            const played = await page.evaluate(() => !!window.__game?.G?.match);
            await page.keyboard.press('Space');
            await sleep(2500);
            await click('#quitBtn', 1000);
            await click('#quitYes', 3000);
            await measure(`${i}回目`, played);
          }
          const keys = ['geometries', 'textures', 'programs', 'objects', 'heapMB', 'dom'];
          report.memory = { loops, samples, growing: keys.filter((k) => growing(samples.map((s) => s[k]))) };
          if (report.memory.growing.length) log.warn(`増え続けている：${report.memory.growing.join('・')}`);
        }
      } catch (e) {
        errors.push(`tour: ${e.message}`);
        log.warn(`途中で止まった：${e.message}`);
      } finally {
        await context.close();
      }
      report.viewports.push({ ...vp, shots, errors });
      if (errors.length) {
        log.warn(`エラー ${errors.length}件`);
        for (const e of errors.slice(0, 5)) log.info(`  ${e}`);
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
  report.summary = summarize(report);
  await writeJSON(path.join(dir, 'tour-report.json'), report);
  await fsp.writeFile(path.join(dir, 'tour.html'), html(report));
  log.ok(`${rel(path.join(dir, 'tour.html'))}`);
  return report;
}

// 画面の大きさごとに、見つかった問題の数をまとめる
export function summarize(report) {
  return report.viewports.map((v) => {
    const c = {
      outside: 0,
      overlap: 0,
      covered: 0,
      small: 0,
      overflow: 0,
      textOutside: 0,
      kanji: 0,
      longSounds: 0,
      errors: v.errors.length,
    };
    const kanji = new Set();
    for (const s of v.shots) {
      for (const k of ['outside', 'overlap', 'covered', 'small', 'overflow', 'textOutside']) c[k] += s.audit[k].length;
      for (const ch of Object.keys(s.audit.kanji)) kanji.add(ch);
      c.longSounds = Math.max(c.longSounds, s.longSounds.length);
    }
    c.kanji = kanji.size;
    return { id: v.id, name: v.name, shots: v.shots.length, ...c, kanjiChars: [...kanji].join('') };
  });
}

const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
function html(report) {
  const rows = report.summary
    .map(
      (s) =>
        `<tr><td>${esc(s.name)}</td><td>${s.shots}</td><td>${s.outside}</td><td>${s.overlap}</td><td>${s.covered}</td><td>${s.small}</td><td>${s.overflow}</td><td>${s.textOutside}</td><td>${s.kanji} ${esc(s.kanjiChars)}</td><td>${s.longSounds}</td><td>${s.errors}</td></tr>`,
    )
    .join('');
  const list = (title, arr, f) =>
    arr.length
      ? `<details><summary>${title} ${arr.length}</summary><ul>${arr.map((x) => `<li>${esc(f(x))}</li>`).join('')}</ul></details>`
      : '';
  const shots = report.viewports
    .map(
      (v) =>
        `<h2>${esc(v.name)}（${v.width}×${v.height}）</h2>${v.errors.length ? `<pre class="err">${esc(v.errors.join('\n'))}</pre>` : ''}<div class="grid">${v.shots
          .map(
            (
              s,
            ) => `<figure><img src="${s.file}" loading="lazy"><figcaption><b>${esc(s.name)}</b>（${esc(s.screen || '試合')}・BGM ${esc(s.bgm || 'なし')}・長い音 ${s.longSounds.length}）
${list('画面の外', s.audit.outside, (x) => `${x.el} ${x.box}`)}${list('ボタンの重なり', s.audit.overlap, (x) => `${x.a} × ${x.b}（${x.frac}）`)}${list('ほかの物に隠れて押せない', s.audit.covered, (x) => `${x.el} ← ${x.by}`)}${list('小さいボタン', s.audit.small, (x) => `${x.el} ${x.box}`)}${list('文字のはみ出し', s.audit.overflow, (x) => `${x.el} +${x.over}px`)}${list('画面の外の文字', s.audit.textOutside, (x) => `${x.el} ${x.box}`)}${list('小学4年以上の漢字', Object.entries(s.audit.kanji), ([k, t]) => `${k}：${t}`)}</figcaption></figure>`,
          )
          .join('')}</div>`,
    )
    .join('');
  const mem = report.memory
    ? `<h2>メモリ（試合を始めてやめるのを ${report.memory.loops}回）</h2><table><tr><th></th><th>形</th><th>絵</th><th>シェーダー</th><th>シーンの物</th><th>JS MB</th><th>DOM</th><th>長い音</th></tr>${report.memory.samples.map((s) => `<tr><td>${esc(s.label)}${s.played === false ? '（試合が始まらなかった）' : ''}</td><td>${s.geometries}</td><td>${s.textures}</td><td>${s.programs}</td><td>${s.objects}</td><td>${s.heapMB}</td><td>${s.dom}</td><td>${s.longSounds.length}</td></tr>`).join('')}</table><p>増え続けている：${esc(report.memory.growing.join('・') || 'なし')}</p>`
    : '';
  return `<!doctype html><meta charset="utf-8"><title>tour</title><style>body{font-family:system-ui;background:#111;color:#eee;margin:16px}table{border-collapse:collapse}td,th{border:1px solid #444;padding:3px 8px;text-align:right}td:first-child{text-align:left}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:16px}img{max-width:100%;border:1px solid #333}figcaption{font-size:12px}.err{color:#f88;white-space:pre-wrap}details{margin:2px 0}</style>
<h1>全画面の自動巡回（${esc(report.at)}）</h1>
<table><tr><th>画面の大きさ</th><th>枚数</th><th>画面の外</th><th>重なり</th><th>隠れ</th><th>小さい</th><th>はみ出し</th><th>外の文字</th><th>漢字</th><th>長い音</th><th>エラー</th></tr>${rows}</table>${mem}${shots}`;
}

export async function cli(args) {
  const only = args.only ? String(args.only).split(',') : null;
  const r = await tour({
    out: args.out,
    only,
    loops: num(args.loops, 8),
    page: args.page || 'index.html',
    query: args.query || '',
  });
  if (r.viewports.some((v) => v.errors.some((e) => e.startsWith('pageerror')))) process.exitCode = 1;
  return r;
}
