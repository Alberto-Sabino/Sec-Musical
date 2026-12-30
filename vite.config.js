// Configuração do Vite (dev server e build). O alias '@' aponta para src/ —
// é ele que permite os imports do tipo '@/componentes/...' em todo o projeto.
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

const BLOCO_GTAG = /[ \t]*<!-- gtag:inicio -->[\s\S]*?<!-- gtag:fim -->\n?/

function manterGtagSomenteEmProducao(modo) {
  const modoApp = loadEnv(modo, process.cwd(), 'VITE_').VITE_APP_MODE
  return {
    name: 'manter-gtag-somente-em-producao',
    transformIndexHtml: (html) => (modoApp === 'producao' ? html : html.replace(BLOCO_GTAG, '')),
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [vue(), manterGtagSomenteEmProducao(mode)],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    host: true,
    port: 5173,
  },
  build: {
    // Separa dependências grandes em chunks próprios. Como os nomes dos
    // arquivos levam hash, o navegador reaproveita o cache do vendor entre
    // deploys em que só o código de app muda.
    rollupOptions: {
      output: {
        manualChunks: {
          vue: ['vue', 'vue-router'],
          firebase: ['firebase/app', 'firebase/auth', 'firebase/firestore', 'firebase/storage'],
        },
      },
    },
  },
}))
