// ルーレットの表示を入れかえる時刻（始めてからの秒数）。[0, 1回目, 2回目, …, steps 回目] の配列で返す。
// 間隔は first から last の比でだんだん長くなり、最後の1回がちょうど time 秒になる。
// 端末が重くて遅れても time 秒で止まるように、回数ではなく、時計とこの時刻を比べて進める
export function rouletteTimes({ first, last, time }, steps) {
  const at = [0];
  for (let k = 1; k <= steps; k++) at.push(at[k - 1] + first + (last - first) * (k / steps) ** 2);
  const scale = time / at[steps];
  return at.map((t) => t * scale);
}
