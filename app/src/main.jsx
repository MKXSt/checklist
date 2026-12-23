import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-700.css'
import '@fontsource/outfit/latin-600.css'
import './estilo.css'
import { render } from 'preact'
import { LucideProvider } from 'lucide-preact'
import { App } from './app.jsx'
import { iniciar } from './loja.js'

async function comecar() {
  if (__MODO__ === 'previa') {
    localStorage.removeItem('tema') // sobra da chave grafite/roxo, que saiu
    if (localStorage.getItem('recomecar')) {
      localStorage.removeItem('recomecar')
      const { recomecarPrevia } = await import('./previa/simulador.js')
      await recomecarPrevia()
    }
  }
  render(
    <LucideProvider strokeWidth={1.75}>
      <App />
    </LucideProvider>,
    document.getElementById('app')
  )
  await iniciar()
}

comecar()
