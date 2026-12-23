import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // GitHub Pages는 https://nakwon.github.io/maple_timer/ 아래에서 서빙됨
  base: '/maple_timer/',
  plugins: [react()],
  // 해방 계산기만 따로 보는 페이지: /maple_timer/liberation/
  input: {
    main: resolve(import.meta.dirname, 'index.html'),
    liberation: resolve(import.meta.dirname, 'liberation/index.html'),
  },
})
