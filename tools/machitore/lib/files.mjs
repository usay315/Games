// ゲームのファイルの一覧と、importmap の組み立て。版の書きかえ（version.mjs）、フォント作り、テストが使う
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const GAME = path.join(ROOT, 'machitore');
export const readGame = (file) => fs.readFileSync(path.join(GAME, file), 'utf8');

// machitore/ からの相対パスで返す。例：js/rules/board.js
export function scriptFiles(dir = 'js') {
  return fs
    .readdirSync(path.join(GAME, dir), { withFileTypes: true })
    .flatMap((entry) => {
      const file = `${dir}/${entry.name}`;
      if (entry.isDirectory()) return scriptFiles(file);
      return entry.name.endsWith('.js') ? [file] : [];
    })
    .sort();
}

// importmap に書くファイル。main.js は index.html の script が直接読む
export const mappedFiles = () => [...scriptFiles('js').filter((f) => f !== 'js/main.js'), ...scriptFiles('data')];

export const importmapLines = (version) => mappedFiles().map((f) => `  "./${f}": "./${f}?v=${version}"`);

// コメントを空白に置きかえる。行の番号は変わらない。文字列とテンプレートの中の // は残す
export function stripComments(source) {
  const token =
    /\/\/[^\n]*|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\[\s\S]|[^`\\])*`|(?<=[(,=:[!&|?{};\n]\s*)\/(?![/*])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n])+\/[a-z]*/g;
  return source.replace(token, (t) => (/^\/[/*]/.test(t) ? t.replace(/[^\n]/g, ' ') : t));
}
