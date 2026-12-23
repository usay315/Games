// 本格スコア：ポイント → ゲーム → セット（6-6 でタイブレーク）
const FORMATS = {
  game1: { label: '1ゲーム', games: 1, set: false },
  game3: { label: '3ゲーム先取', games: 3, set: false },
  set1: { label: '1セット（6ゲーム）', games: 6, set: true },
};
const NAMES = ['0', '15', '30', '40'];
const other = (w) => (w === 'me' ? 'cpu' : 'me');

export function createMatch(formatKey, firstServer) {
  return {
    f: FORMATS[formatKey],
    pts: { me: 0, cpu: 0 },
    games: { me: 0, cpu: 0 },
    server: firstServer,
    tiebreak: false,
    tbFirst: null,
    winner: null,
    faults: 0,
  };
}

// タイブレークは最初の1本のあと、2本ずつサーブ交代
export function currentServer(m) {
  if (!m.tiebreak) return m.server;
  const n = m.pts.me + m.pts.cpu;
  return n === 0 || Math.floor((n - 1) / 2) % 2 === 1 ? m.tbFirst : other(m.tbFirst);
}

// ポイント合計が偶数ならデュースサイド（サーバーから見て右）
export const isDeuceCourt = (m) => (m.pts.me + m.pts.cpu) % 2 === 0;

const wouldWinMatch = (m, w) => {
  const g = { ...m.games, [w]: m.games[w] + 1 };
  if (!m.f.set) return g[w] >= m.f.games;
  return m.tiebreak || (g[w] >= 6 && g[w] - g[other(w)] >= 2);
};

export function pointWon(m, w) {
  const o = other(w);
  m.pts[w]++;
  m.faults = 0;
  if (m.pts[w] >= (m.tiebreak ? 7 : 4) && m.pts[w] - m.pts[o] >= 2) {
    const broke = !m.tiebreak && m.server !== w;
    const match = wouldWinMatch(m, w);
    const wasTb = m.tiebreak;
    m.games[w]++;
    m.pts = { me: 0, cpu: 0 };
    m.tiebreak = false;
    m.server = wasTb ? other(m.tbFirst) : other(m.server);
    if (match) m.winner = w;
    else if (m.f.set && m.games.me === 6 && m.games.cpu === 6) {
      m.tiebreak = true;
      m.tbFirst = m.server;
    }
    return { game: true, broke, match };
  }
  return { game: false };
}

export function pointLabels(m) {
  const { me, cpu } = m.pts;
  if (m.tiebreak) return { me: String(me), cpu: String(cpu) };
  if (me >= 3 && cpu >= 3) {
    if (me === cpu) return { me: '40', cpu: '40' };
    return me > cpu ? { me: 'AD', cpu: '' } : { me: '', cpu: 'AD' };
  }
  return { me: NAMES[me], cpu: NAMES[cpu] };
}

export function statusText(m) {
  if (m.winner) return '';
  const need = m.tiebreak ? 7 : 4;
  for (const w of ['me', 'cpu']) {
    if (m.pts[w] + 1 >= need && m.pts[w] + 1 - m.pts[other(w)] >= 2) {
      if (wouldWinMatch(m, w)) return w === 'me' ? 'マッチポイント！' : 'CPUの マッチポイント';
      if (m.server !== w) return w === 'me' ? 'ブレークポイント！' : 'ピンチ！ブレークポイント';
      return w === 'me' ? 'ゲームポイント' : 'CPUの ゲームポイント';
    }
  }
  if (m.tiebreak) return 'タイブレーク';
  if (m.pts.me >= 3 && m.pts.me === m.pts.cpu) return 'デュース';
  return '';
}
