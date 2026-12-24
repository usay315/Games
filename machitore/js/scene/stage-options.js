// createStage と measureSpeed に渡す設定のうち、どの画面でも同じもの
export const STAGE_OPTIONS = {
  // 地形データの URL の後ろに付ける版（?v=…）。index.html の版を新しくすると、データも読みなおされる
  url: new URL(import.meta.url).search,
  font: "'MT Head', sans-serif",
};
