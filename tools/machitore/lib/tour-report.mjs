// 巡回（tour.mjs）の検査の結果から、直すところを拾って表にする
const RENDER_LIMIT = { calls: 180, triangles: 400000 }; // 1フレームに描く回数と三角形の上限

const LAYOUT_PROBLEMS = {
  outside: '画面の外に出ている',
  overlap: '重なっている',
  covered: '上に物がある',
  overflow: '文字が切れている',
  textOutside: '文字が画面の外に出ている',
  small: '指で押すには小さい',
};

// 窓の下に固定した行（つぎへ、とじる）の後ろを、店の一覧がスクロールして通る。スクロールすれば押せるので数えない
function isBehindFixedRow(kind, { a = '', b = '', el = '', by = '' }) {
  if (kind === 'covered' && by.startsWith('div.row ')) return true;
  const names = `${a}${b}${el}${by}`;
  return names.includes('whyB') && /つぎへ|とじる/.test(names);
}

function screenProblems({ name, layout, kanji, render }) {
  const problems = [];
  for (const [kind, description] of Object.entries(LAYOUT_PROBLEMS)) {
    for (const item of layout[kind]) {
      if (!isBehindFixedRow(kind, item)) problems.push(`${name} ${description}：${JSON.stringify(item)}`);
    }
  }
  for (const [character, text] of Object.entries(kanji)) {
    problems.push(`${name} ふりがながない：${character}「${text}」`);
  }
  if (render && (render.calls > RENDER_LIMIT.calls || render.triangles > RENDER_LIMIT.triangles)) {
    problems.push(`${name} 描く量が多い：${JSON.stringify(render)}`);
  }
  return problems;
}

// results は1つの画面の大きさと部分ごとの結果。problemCount が0なら合格
export function createReport(results) {
  const lines = ['# まちトレ！の画面の巡回', ''];
  let problemCount = 0;
  for (const { viewport, partKey, screens, errors } of results) {
    const problems = [
      ...new Set([...errors.map((message) => `エラー：${message}`), ...screens.flatMap(screenProblems)]),
    ];
    problemCount += problems.length;
    const renders = screens.map((screen) => screen.render).filter(Boolean);
    const maxCalls = Math.max(0, ...renders.map((render) => render.calls));
    const maxTriangles = Math.max(0, ...renders.map((render) => render.triangles));
    lines.push(
      `## ${viewport.name}・${partKey}（${screens.length}画面、描く回数は最大${maxCalls}回、三角形は最大${Math.round(maxTriangles / 1000)}千）`,
      ...(problems.length ? problems.map((problem) => `- ${problem}`) : ['- 問題なし']),
      '',
    );
  }
  return { markdown: lines.join('\n'), problemCount };
}
