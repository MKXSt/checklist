import { existsSync, readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import preact from '@preact/preset-vite'
import { VitePWA } from 'vite-plugin-pwa'

// MODO: 'oficial' (o app de verdade), 'previa' (dados de exemplo, sem planilha)
// ou 'teste' (testes no computador, falando com o simulador local).
const MODO = process.env.MODO || 'oficial'
const lerArquivo = (nome) => (existsSync(nome) ? readFileSync(nome, 'utf8').trim() : '')

// Endereço da ponte (Apps Script) e da planilha: ficam em arquivos ao lado deste,
// preenchidos depois que o Jorge publicar a ponte.
const PONTE = process.env.PONTE || (MODO === 'oficial' ? lerArquivo('ponte-url.txt') : '')
const PLANILHA = process.env.PLANILHA || (MODO === 'oficial' ? lerArquivo('planilha-url.txt') : '')
const BASE = process.env.BASE || (MODO === 'previa' ? '/checklist-previa/' : '/checklist/')
const pacote = JSON.parse(readFileSync('package.json', 'utf8'))
const agora = new Date()
const VERSAO = `${pacote.version} (${agora.toISOString().slice(0, 10)})`

const previa = MODO === 'previa'
const FUNDO = '#120c1d' // roxo escuro, o tema escolhido pelo Jorge

export default defineConfig({
  base: BASE,
  define: {
    __MODO__: JSON.stringify(MODO),
    __PONTE__: JSON.stringify(PONTE),
    __PLANILHA__: JSON.stringify(PLANILHA),
    __VERSAO__: JSON.stringify(VERSAO)
  },
  server: {
    fs: { allow: ['..'] }
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 900
  },
  plugins: [
    preact(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon-48.png', 'apple-touch-icon.png'],
      manifest: {
        id: BASE,
        name: previa ? 'Checklist MakubeX Studio (prévia)' : 'Checklist MakubeX Studio',
        short_name: previa ? 'Checklist prévia' : 'Checklist',
        description: 'Checklist de equipamentos da MakubeX Studio',
        lang: 'pt-BR',
        start_url: BASE,
        scope: BASE,
        display: 'standalone',
        orientation: 'portrait',
        background_color: FUNDO,
        theme_color: FUNDO,
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff2,webmanifest}'],
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html'
      }
    })
  ]
})
