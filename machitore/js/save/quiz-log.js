// クイズの成績と、間違えた問題（保存の quiz）。
//
//   ok, ng  正解と不正解の数
//   kinds   問題の種類から [正解の数, 不正解の数] を引く表
//   weak    '地図＋むずかしさ'（japan1 など）から、間違えた問題を引く表。
//           問題は { 問題の key: 間違えたあとに続けて正解した数 }
import { store } from './storage.js';

const WEAK_LIMIT = 60; // 1つの地図とむずかしさで覚えておく数
const STREAK_TO_FORGET = 2; // 続けて正解したら、間違えた問題から外す数

export const quizLog = () => ({ ok: 0, ng: 0, kinds: {}, weak: {}, ...store.get('quiz', {}) });

// 1問の結果を記録する。question は rules/quiz.js が作る問題
export function addQuiz(map, level, question, isRight) {
  const log = quizLog();
  if (isRight) log.ok++;
  else log.ng++;
  log.kinds[question.kind] ||= [0, 0];
  log.kinds[question.kind][isRight ? 0 : 1]++;

  const listName = `${map}${level}`;
  log.weak[listName] ||= {};
  const weak = log.weak[listName];
  if (!isRight) {
    weak[question.key] = 0;
  } else if (question.key in weak) {
    weak[question.key]++;
    if (weak[question.key] >= STREAK_TO_FORGET) delete weak[question.key];
  }
  const keys = Object.keys(weak);
  if (keys.length > WEAK_LIMIT) delete weak[keys[0]];
  store.set('quiz', log);
}

export const weakQuestions = (map, level) => Object.keys(quizLog().weak[`${map}${level}`] || {});
