// できごと係：試合の中の「できごと」を、演出（js/fever.js など）に つたえる（docs/next-ideas.md）
// ・試合の作り（main.js）は emit するだけ。演出は on で 聞く。演出を足しても、試合の流れの 作りに 手を入れなくてよい
// ・いまの できごと
//   struck { by: 'me' | 'cpu', rally, practice }：ボールを打った（サーブも。rally は 打った数）
//   pointEnd { winner, rally }：点が決まった（れんしゅうの ミスも）
//   reset：ポイントの はじめ・試合を やめた・終わった
//   feverBonus { pos }：ボールが フィーバーリングを 通った（js/fever.js が出す）
export function createEvents() {
  const list = {};
  return {
    // 聞く。もどり値を よぶと やめる
    on(name, f) {
      (list[name] = list[name] || []).push(f);
      return () => {
        list[name] = (list[name] || []).filter((g) => g !== f);
      };
    },
    // つたえる。聞く側で まちがいが おきても、ほかの 聞く側と 試合は 止めない
    emit(name, data) {
      for (const f of list[name] || []) {
        try {
          f(data);
        } catch (e) {
          console.error(`できごと ${name}:`, e);
        }
      }
    },
  };
}
