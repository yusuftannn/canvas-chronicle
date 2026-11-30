import eslint from 'typescript-eslint';
export default eslint.config(
  { ignores: ['**/dist/**', '.qa/**', '.npm-cache/**', '.pnpm-store/**'] },
  ...eslint.configs.recommended,
);
