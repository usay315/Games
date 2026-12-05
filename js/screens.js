// 画面の切りかえ係（タイトル・メニュー・フリーたいせん・けっか など）
// 画面は { el（その画面の要素）, enter(params), exit(), back（もどる先の画面の名前） } を持つ。いつも1つだけ表示する
// enter で作ったイベント・タイマー・音は、exit で必ず片づける（前の画面のボタンが残る・音が二重に鳴る、を防ぐ）
// 試合中は、どの画面も出さない（hide）
export function createScreens({ backBtn } = {}) {
  const list = {};
  let cur = null, curName = null;
  const leave = () => {
    if (!cur) return;
    cur.exit?.();
    if (cur.el) cur.el.style.display = 'none';
  };
  const api = {
    add(name, s) { list[name] = s; if (s.el) s.el.style.display = 'none'; return api; },
    go(name, params = {}) {
      const next = list[name];
      if (!next) return;
      leave();
      cur = next; curName = name;
      if (cur.el) cur.el.style.display = cur.display || 'flex';
      if (backBtn) backBtn.style.display = cur.back ? 'block' : 'none';
      document.body.classList.add('menuing');
      document.body.dataset.screen = name;
      cur.enter?.(params);
    },
    back() { if (cur?.back) api.go(cur.back); },
    hide() {
      leave();
      cur = null; curName = null;
      if (backBtn) backBtn.style.display = 'none';
      document.body.classList.remove('menuing');
      document.body.dataset.screen = '';
    },
    get current() { return curName; },
  };
  backBtn?.addEventListener('click', () => api.back());
  return api;
}
