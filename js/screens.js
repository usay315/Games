// 画面の切りかえ係（タイトル・メニュー・フリーたいせん・けっか など）
// 画面は { el（その画面の要素）, enter(params), exit(), back（もどる先の画面の名前）, group, wipe } を持つ。いつも1つだけ表示する
// enter で作ったイベント・タイマー・音は、exit で必ず片づける（前の画面のボタンが残る・音が二重に鳴る、を防ぐ）
// 試合中は、どの画面も出さない（hide）
// 画面のつなぎ（docs/screens-3d.md の A。見た目は js/transitions.js）
// ・ちがう流れの画面へ：ボール・ワイプ。画面が ぜんぶ かくれた所で 切りかえる。ワイプの間は ボタンを受けつけない
//   group が同じ画面どうし（キャラ選び ↔ コートと てんき など）は ワイプしない（カメラの「シュッ」と 出だしの動きだけ）
//   wipe: false の画面（けっか：得点のカメラの上に出す）・さいしょの画面も ワイプしない
// ・もどる（もどる先を たどった画面・試合やけっかから メニューへ）は、ワイプも 出だしも 反対向き
// ・onChange(name, prev, { wiped, dir })：画面が変わった時（カメラの「シュッ」に使う）
import { createWipe, panelIn, reducedMotion } from './transitions.js';

export function createScreens({ backBtn, wipeEl, wipeSound, onChange } = {}) {
  const list = {};
  let cur = null;
  let curName = null;
  let started = false;
  let busy = null; // ワイプ中：{ to, params, dir, mid（もう切りかえた）}
  const wipe = wipeEl ? createWipe(wipeEl, { sound: wipeSound }) : null;
  const groupOf = (n) => list[n]?.group || n;
  const isBack = (to) => {
    if (!curName || curName === 'over') return true; // 試合・けっか から もどる
    for (let n = cur?.back, i = 0; n && i < 9; n = list[n]?.back, i++) if (n === to) return true;
    return false;
  };
  const leave = () => {
    if (!cur) return;
    cur.exit?.();
    if (cur.el) cur.el.style.display = 'none';
  };
  const show = (name, params, dir, wiped) => {
    const prev = curName;
    leave();
    cur = list[name];
    curName = name;
    if (cur.el) {
      cur.el.style.display = cur.display || 'flex';
      panelIn(cur.el, dir);
    }
    if (backBtn) backBtn.style.display = cur.back ? 'block' : 'none';
    document.body.classList.add('menuing');
    document.body.dataset.screen = name;
    cur.enter?.(params);
    onChange?.(name, prev, { wiped, dir });
  };
  const api = {
    add(name, s) {
      list[name] = s;
      if (s.el) s.el.style.display = 'none';
      return api;
    },
    go(name, params = {}) {
      const next = list[name];
      if (!next) return;
      if (busy) {
        // ワイプ中：かくし終わる前なら 行き先を おきかえる。もう切りかえたあとは すぐ切りかえる
        if (!busy.mid) {
          busy.to = name;
          busy.params = params;
          return;
        }
        return show(name, params, 1, false);
      }
      const dir = isBack(name) ? -1 : 1;
      const doWipe =
        wipe &&
        started &&
        next.wipe !== false &&
        name !== curName &&
        (!curName || groupOf(curName) !== groupOf(name)) &&
        !reducedMotion();
      started = true;
      if (!doWipe) return show(name, params, dir, false);
      const b = (busy = { to: name, params, dir, mid: false });
      document.body.classList.add('wiping');
      wipe.run(
        dir,
        () => {
          b.mid = true;
          if (b.to) show(b.to, b.params, b.dir, true);
        },
        () => {
          if (busy === b) busy = null;
          document.body.classList.remove('wiping');
        },
      );
    },
    back() {
      if (!busy && cur?.back) api.go(cur.back);
    },
    hide() {
      if (busy) busy.to = null; // かくし終わる前に 試合が始まった：切りかえない
      leave();
      cur = null;
      curName = null;
      if (backBtn) backBtn.style.display = 'none';
      document.body.classList.remove('menuing');
      document.body.dataset.screen = '';
    },
    get current() {
      return curName;
    },
    get busy() {
      return !!busy;
    },
  };
  backBtn?.addEventListener('click', () => api.back());
  return api;
}
