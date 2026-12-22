import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'tools'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: { ...reactHooks.configs.recommended.rules },
  },
  {
    // Scene components update three.js objects inside useFrame, outside React's data flow.
    files: ['src/scene/**/*.tsx'],
    rules: { 'react-hooks/immutability': 'off' },
  },
  {
    // The simulation core must stay free of rendering and UI dependencies so
    // it can be tested in Node and reused with any front end.
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: ['three', 'react', '@react-three/fiber', 'zustand'],
          patterns: ['@/render/*', '@/scene/*', '@/state/*', '@/ui/*'],
        },
      ],
    },
  },
);
