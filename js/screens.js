// 画面（タイトル、メニュー、フリー対戦、結果など）の切りかえ
//
// 画面は1つだけ表示し、試合中はどれも出さない（hide）。add(name, 画面) で登録する。画面が持つ項目
//   el             その画面の要素
//   display        表示するときの CSS の display。省略すると flex
//   enter(params)  表示したとき。exit() は離れるとき
//   back           もどる先の画面の名前。あれば「もどる」ボタンを出す
//   group          同じ名前どうしの行き来ではワイプしない
//   wipe           false なら、この画面へ移るときにワイプしない
// enter で作ったイベント、タイマー、音は、exit で必ず片づける。残すと、前の画面のボタンが反応したり、音が二重に鳴ったりする。
//
// 流れの違う画面へ移るときは、ボールが転がって画面をかくすワイプ（js/transitions.js）をはさみ、すべてかくれた瞬間に切りかえる。
// もどるときは、ワイプも画面の出方も逆向きになる。
import { createWipe, panelIn, reducedMotion } from './transitions.js';

// onChange(name, prev, { wiped, dir }) は、画面が変わったあとに呼ぶ。wiped はワイプしたか、dir は進むとき 1、もどるとき -1
export function createScreens({ backBtn, wipeEl, wipeSound, onChange } = {}) {
  const list = {};
  let cur = null;
  let curName = null;
  let started = false;
  // ワイプ中だけ { to, params, dir, mid }。mid は、もう切りかえたあとか
  let busy = null;
  const wipe = wipeEl ? createWipe(wipeEl, { sound: wipeSound }) : null;
  const groupOf = (n) => list[n]?.group || n;
  // もどる動きか。試合や結果からメニューへ移るときと、back をたどった先に to があるときに true
  const isBack = (to) => {
    if (!curName || curName === 'over') return true;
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
        // かくし終わる前なら、行き先だけを入れかえる。もう切りかえたあとなら、ワイプなしですぐに移る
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
    // 試合や練習が始まるときに、すべての画面をかくす
    hide() {
      // ワイプでかくし終わる前なら、切りかえを取り消す
      if (busy) busy.to = null;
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
