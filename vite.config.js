import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' + HashRouter => the same build works on Firebase Hosting
// and on GitHub Pages (any sub-path) without extra configuration.
export default defineConfig({
  base: './',
  plugins: [react()],
});
