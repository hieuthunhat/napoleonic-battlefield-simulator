import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { battleSave } from './vite-plugin-battle-save';

export default defineConfig({
  base: './',
  // Dev only (apply: 'serve'): POST /__save/<battle>/<file> for the keyframe editor.
  plugins: [battleSave()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        editor: resolve(import.meta.dirname, 'editor.html'),
      },
    },
  },
});
