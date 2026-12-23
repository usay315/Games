// 試合の出来事を、演出や画面に知らせる
// 試合の進行は emit で知らせるだけにして、受け取る側が on で登録する。演出を足しても、試合の処理は変えずにすむ。
//
//   struck { by, rally, practice }       ボールを打った。by は 'me' か 'cpu'、rally はサーブも入れて打った数
//   shot { res, special, lane, kind, counter, practice }  自分が打った球の結果
//   miracle { sk, pos, combo, found }    ミラクルカウンター。sk は返した必殺ショット、combo は合体ワザ（なければ null）
//   pointEnd { winner, rally }           得点が決まった。練習で1球が終わったときも出す
//   feverBonus { pos }                   自分の球がフィーバータイムの光の輪を通った
//   reset                                ポイントの初めと、試合を終えたとき
//   poke { key }                         キャラ選びの台座のキャラをつついた
export function createEvents() {
  const list = {};
  return {
    // 登録する。戻り値の関数を呼ぶと解除する
    on(name, f) {
      (list[name] = list[name] || []).push(f);
      return () => {
        list[name] = (list[name] || []).filter((g) => g !== f);
      };
    },
    // 知らせる。受け取る側で例外が出ても、試合とほかの受け取る側は止めない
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
