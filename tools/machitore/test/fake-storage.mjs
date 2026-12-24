// ブラウザの localStorage と document の代わり。ゲームのファイルより先に import する
export const storage = {};

export function clearStorage() {
  for (const key of Object.keys(storage)) delete storage[key];
}

globalThis.localStorage = {
  getItem: (key) => storage[key] ?? null,
  setItem: (key, value) => {
    storage[key] = String(value);
  },
  removeItem: (key) => {
    delete storage[key];
  },
};
globalThis.document ??= { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] };
