// 出来事の名前のテスト。ルールが出す出来事（emit）、一覧（rules/events.js）、見せ方（play/event-scenes/）で名前がそろうか。
// 見せ方がない出来事は、画面では黙って飛ばされるので、ここで見つける
import './fake-storage.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readGame, scriptFiles } from '../lib/files.mjs';

// 速さの設定（play/speed-control.js）が、読みこむときに URL を見る
globalThis.location ??= { search: '' };
const { createEventScenes } = await import('../../../machitore/js/play/event-scenes/index.js');

// 見せ方がなくてよい出来事。over のあとは、play.js が結果の画面に切りかえる
const WITHOUT_SCENE = ['over'];

const emittedTypes = new Set(
  scriptFiles('js/rules').flatMap((file) => [...readGame(file).matchAll(/\bemit\('(\w+)'/g)].map(([, type]) => type)),
);

// どの項目を読んでも、同じ形の空の部品を返す
const createEmptyContext = () => new Proxy(() => {}, { get: () => createEmptyContext() });

test('どの出来事にも見せ方がある', () => {
  const scenes = createEventScenes(createEmptyContext());
  const missing = [...emittedTypes].filter((type) => !(type in scenes) && !WITHOUT_SCENE.includes(type));
  assert.deepEqual(missing, []);
  const unused = Object.keys(scenes).filter((type) => !emittedTypes.has(type));
  assert.deepEqual(unused, []);
});

test('どの出来事も、rules/events.js の一覧に説明がある', () => {
  const documented = new Set([...readGame('js/rules/events.js').matchAll(/^\/\/ {3}(\w+)/gm)].map(([, type]) => type));
  assert.deepEqual(
    [...emittedTypes].filter((type) => !documented.has(type)),
    [],
  );
});
