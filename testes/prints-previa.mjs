// Abre a prévia num Edge sem janela (já aberto na porta 9333), percorre as telas
// principais como dono e como freelancer e tira prints em tamanho de celular.
// Uso: node prints-previa.mjs <pasta-dos-prints> [endereço]
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import puppeteer from 'puppeteer-core'

const pasta = process.argv[2] || 'prints'
const BASE = process.argv[3] || 'http://127.0.0.1:4173/checklist-previa/'
mkdirSync(pasta, { recursive: true })

const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9333', defaultViewport: null })
const ctx = await browser.createBrowserContext()
const page = await ctx.newPage()
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true })

const erros = []
page.on('pageerror', (e) => erros.push('pageerror: ' + e.message))
page.on('console', (m) => {
  if (m.type() === 'error') erros.push('console: ' + m.text())
})

const esperar = (ms) => new Promise((r) => setTimeout(r, ms))
let n = 0
async function print(nome, { inteira = false } = {}) {
  await esperar(450)
  n++
  const arquivo = join(pasta, `${String(n).padStart(2, '0')}-${nome}.png`)
  await page.screenshot({ path: arquivo, fullPage: inteira })
  console.log('print', arquivo)
}
async function clicar(seletor) {
  await page.waitForSelector(seletor, { visible: true, timeout: 8000 })
  await page.click(seletor)
}
const texto = (tag, t) => `${tag}::-p-text(${t})`

process.on('unhandledRejection', async (e) => {
  console.log('FALHOU:', e && e.message)
  for (const x of erros) console.log(' -', x)
  try {
    await page.screenshot({ path: join(pasta, 'falha.png') })
    console.log('url:', page.url())
  } catch (_) {}
  process.exit(1)
})

// 1. entrar como dono
await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.entrar')
await print('entrar')
await page.type('.entrar input', 'Jorge')
await clicar(texto('button', 'Entrar como produtor'))
await page.waitForSelector('.cabecalho-inicio', { timeout: 15000 })
await page.waitForFunction(() => document.querySelectorAll('.diaria-card').length >= 2, { timeout: 15000 })
await print('inicio')
await print('inicio-inteira', { inteira: true })

// 2. diária de hoje (set no meio)
async function abrirDiaria(nome) {
  await page.waitForSelector('a.diaria-card')
  for (const c of await page.$$('a.diaria-card')) {
    if ((await c.evaluate((el) => el.textContent)).includes(nome)) {
      await c.click()
      await page.waitForSelector('.etapas')
      return
    }
  }
  throw new Error('não achei a diária ' + nome)
}
await esperar(3000) // deixa o aviso de boas-vindas sumir
await abrirDiaria('Restaurante')
await print('diaria-set')
await print('diaria-set-inteira', { inteira: true })

// marca dois itens
const botoes = await page.$$('.item .marcar:not(.ok)')
for (const b of botoes.slice(0, 2)) {
  await b.click()
  await esperar(150)
}
await print('diaria-marcou')

// abre os detalhes de um item
await clicar('.item .item-texto')
await page.waitForSelector('.folha-item')
await print('item-detalhes')
await clicar('.folha-fechar')
await esperar(300)

// encerrar o set: varredura
await clicar(texto('button', 'Encerrar o set'))
await page.waitForSelector('.folha')
await print('varredura')
const lugares = await page.$$('.folha .folha-linha')
for (const l of lugares) {
  await l.click()
  await esperar(120)
}
await print('varredura-feita')
await clicar(texto('button', 'Tudo olhado'))
await page.waitForSelector('.folha.perigo')
await print('tela-vermelha')
await clicar(texto('button', 'Voltar e procurar'))
await esperar(300)
await print('lista-falta')

// 3. pós-diária da diária passada
await page.goto(BASE + '#/', { waitUntil: 'networkidle2' })
await page.waitForSelector('.cabecalho-inicio')
await abrirDiaria('Bistrô')
await print('pos-diaria', { inteira: true })

// 4. equipamentos, nova diária, mais, etiquetas, devoluções
await page.goto(BASE + '#/equipamentos', { waitUntil: 'networkidle2' })
await page.waitForSelector('.lista')
await print('equipamentos')
await page.goto(BASE + '#/equipamento/eq_bat', { waitUntil: 'networkidle2' })
await page.waitForSelector('.foto-grande')
await print('equipamento-form', { inteira: true })
await page.goto(BASE + '#/diaria/nova', { waitUntil: 'networkidle2' })
await page.waitForSelector('.chips')
await clicar('.chips .chip')
await print('nova-diaria', { inteira: true })
await page.goto(BASE + '#/mais', { waitUntil: 'networkidle2' })
await page.waitForSelector('.lista')
await print('mais')
await page.goto(BASE + '#/etiquetas', { waitUntil: 'networkidle2' })
await page.waitForSelector('.previa-etiquetas svg', { timeout: 8000 })
await print('etiquetas', { inteira: true })
await page.goto(BASE + '#/devolucoes', { waitUntil: 'networkidle2' })
await page.waitForSelector('.devolucao')
await print('devolucoes')
await page.goto(BASE + '#/ajustes/convites', { waitUntil: 'networkidle2' })
await page.waitForSelector('.pilula')
await clicar(texto('button', 'Gerar convite de freelancer'))
await page.waitForSelector('.convite-gerado svg', { timeout: 8000 }).catch(async () => {
  // já existe convite de freela: confirma a troca
  await clicar(texto('button', 'Gerar convite novo'))
  await page.waitForSelector('.convite-gerado svg', { timeout: 8000 })
})
await print('convite')

// 5. o tema é um só (roxo): confere que nenhuma chave de tema sobrou na faixa
await page.goto(BASE + '#/', { waitUntil: 'networkidle2' })
await page.waitForSelector('.faixa-previa')
const sobrouTema = await page.evaluate(() => /Grafite|Roxo/.test(document.querySelector('.faixa-previa').textContent))
if (sobrouTema) erros.push('a faixa da prévia ainda mostra a chave de tema')
const sobrouDono = await page.evaluate(() => /\bDonos?\b|\bdonos?\b/.test(document.body.innerText))
if (sobrouDono) erros.push('ainda aparece "dono" na tela')

// 6. como freelancer
await clicar(texto('.faixa-previa button', 'Freelancer'))
await page.waitForFunction(() => document.querySelector('.selo') && document.body.textContent.includes('Freelancer'), { timeout: 15000 })
await page.waitForFunction(() => document.querySelectorAll('.diaria-card').length >= 1, { timeout: 15000 })
await print('freela-inicio')
await page.goto(BASE + '#/equipamentos', { waitUntil: 'networkidle2' })
await print('freela-bloqueado')

await ctx.close()
await browser.disconnect()
if (erros.length) {
  console.log('\nERROS NA PÁGINA:')
  for (const e of erros) console.log(' -', e)
  process.exitCode = 1
} else {
  console.log('\nsem erros na página')
}
