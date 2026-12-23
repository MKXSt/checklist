// Testa a ponte publicada de verdade, sem gravar nada na planilha.
// Uso: node testar-ponte-real.mjs <endereço que termina em /exec>
//
// 1. abrir o endereço (doGet) mostra "funcionando";
// 2. ping responde;
// 3. pedidos sem acesso são recusados;
// 4. de dentro de uma página do GitHub (como o app faz), o navegador deixa
//    ler a resposta (CORS). Precisa do Edge sem janela na porta 9333.
import puppeteer from 'puppeteer-core'

const url = process.argv[2]
if (!url || !/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url)) {
  console.error('Passe o endereço da ponte (https://script.google.com/macros/s/.../exec)')
  process.exit(2)
}

let falhas = 0
const conferir = (nome, ok, detalhe = '') => {
  console.log(`${ok ? 'ok   ' : 'FALHOU'} ${nome}${detalhe ? ' — ' + detalhe : ''}`)
  if (!ok) falhas++
}
const post = async (pedido) => {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(pedido), redirect: 'follow' })
  return r.json()
}

const t0 = Date.now()
const pagina = await (await fetch(url, { redirect: 'follow' })).text()
conferir('abrir o endereço mostra que a ponte está no ar', pagina.includes('funcionando'), pagina.slice(0, 80))

const ping = await post({ acao: 'ping' })
conferir('ping responde', ping.ok === true && ping.app === 'checklist-makubex', JSON.stringify(ping))
console.log(`      (resposta em ${((Date.now() - t0) / 1000).toFixed(1)} s pros 2 primeiros pedidos)`)

conferir('sem token é recusado', (await post({ acao: 'sincronizar', token: 'x'.repeat(48), desde: 0, ops: [] })).erro === 'sem_acesso')
conferir('ação inventada é recusada', (await post({ acao: 'apagar_tudo' })).erro === 'acao_desconhecida')
conferir('pedido que não é JSON é recusado', (await (await fetch(url, { method: 'POST', body: 'oi', redirect: 'follow' })).json()).erro === 'pedido_invalido')

try {
  const navegador = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9333' })
  const ctx = await navegador.createBrowserContext()
  const page = await ctx.newPage()
  await page.goto('https://mkxst.github.io/checklist-previa/', { waitUntil: 'domcontentloaded' })
  const r = await page.evaluate(async (u) => {
    try {
      const resp = await fetch(u, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ acao: 'ping' }), redirect: 'follow', credentials: 'omit', cache: 'no-store' })
      return JSON.stringify(await resp.json())
    } catch (e) {
      return 'erro: ' + e.message
    }
  }, url)
  conferir('o navegador, numa página do GitHub, consegue falar com a ponte (CORS)', r.includes('"ok":true'), r)
  await ctx.close()
  await navegador.disconnect()
} catch (e) {
  conferir('teste no navegador', false, 'Edge sem janela não está na porta 9333: ' + e.message)
}

console.log(falhas ? `\n${falhas} problema(s)` : '\ntudo certo com a ponte')
process.exitCode = falhas ? 1 : 0
