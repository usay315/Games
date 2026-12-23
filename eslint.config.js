import js from '@eslint/js';
import globals from 'globals';

export default [
  // まちトレ！（machitore）は別のゲームなので対象にしない
  { ignores: ['machitore/**', 'tools/machitore/**', '**/node_modules/**', '**/.cache/**', 'assets/**'] },
  js.configs.recommended,
  {
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.browser, ...globals.node } },
    rules: {
      'no-empty': ['error', { allowEmptyCatch: true }], // 保存や再生に失敗しても、ゲームは止めない
      'no-irregular-whitespace': ['error', { skipStrings: true, skipTemplates: true, skipComments: true }], // 画面の文は全角の空白も使う
      'no-var': 'error',
      'prefer-const': ['error', { destructuring: 'all' }],
      eqeqeq: ['error', 'smart'],
      'one-var': ['error', 'never'],
      curly: ['error', 'multi-line'],
      'prefer-template': 'error',
    },
  },
];
