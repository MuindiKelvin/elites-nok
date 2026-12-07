import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
const m = path.resolve('.tmp-test/mockAuth.jsx');
export default defineConfig({ plugins: [react()], resolve: { alias: [
  { find: /^.*\/context\/AuthContext$/, replacement: m }, { find: /^.*\/services\/auth$/, replacement: m }]}});
