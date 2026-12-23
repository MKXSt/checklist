// Teste de ponta a ponta com a planilha DE VERDADE (Etapa 3).
// Dois "celulares" (contextos separados do Edge sem janela, porta 9333) usam o app
// compilado no modo oficial e servido no computador, falando com a ponte publicada.
// Tudo o que ele cria leva "TESTE" no nome; a limpeza da planilha é feita à parte.
//
// Uso: node teste-real.mjs <codigo-convite-dono> <foto.jpg> <pasta-de-trabalho> [pasta-dos-prints]
//  - a pasta de trabalho guarda a sessão do dono (o convite de dono vale uma vez só:
//    se o teste cair no meio, a próxima rodada reaproveita a sessão) e o resultado.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import puppeteer from 'puppeteer-core'

const [CODIGO_DONO, FOTO, TRABALHO, PRINTS = ''] = process.argv.slice(2)
if (!CODIGO_DONO || !FOTO || !TRABALHO) {
  console.log('uso: node teste-real.mjs <codigo-convite-dono> <foto.jpg> <pasta-de-trabalho> [pasta-dos-prints]')
  process.exit(2)
}
const BASE = process.env.BASE_APP || 'http://127.0.0.1:4174/checklist/'
const PONTE = readFileSync(new URL('../app/ponte-url.txt', import.meta.url), 'utf8').trim()
const ARQ_SESSAO = join(TRABALHO, 'sessao-dono.json')
const ARQ_RESULTADO = join(TRABALHO, 'resultado-teste-real.json')
mkdirSync(TRABALHO, { recursive: true })
if (PRINTS) mkdirSync(PRINTS, { recursive: true })

const esperar = (ms) => new Promise((r) => setTimeout(r, ms))
const resultado = { comecou: new Date().toISOString(), tempos: {}, ids: {}, checagens: [] }
const erros = []
let falhou = false

function ok(nome, detalhe = '') {
  resultado.checagens.push({ ok: true, nome, detalhe })
  console.log('ok    ' + nome + (detalhe ? ' — ' + detalhe : ''))
}
function ruim(nome, detalhe = '') {
  falhou = true
  resultado.checagens.push({ ok: false, nome, detalhe })
  console.log('FALHA ' + nome + (detalhe ? ' — ' + detalhe : ''))
}
const segundos = (ms) => (ms / 1000).toFixed(1) + ' s'

const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9333', defaultViewport: null })
const contextos = []

async function novoCelular(rotulo) {
  const ctx = await browser.createBrowserContext()
  contextos.push(ctx)
  const page = await ctx.newPage()
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  page.on('pageerror', (e) => erros.push(`${rotulo} pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource|ERR_INTERNET_DISCONNECTED|net::ERR/.test(m.text())) erros.push(`${rotulo} console: ${m.text()}`)
  })
  page.rotulo = rotulo
  return page
}

let nPrint = 0
async function print(page, nome) {
  if (!PRINTS) return
  await esperar(400)
  nPrint++
  await page.screenshot({ path: join(PRINTS, `${String(nPrint).padStart(2, '0')}-${page.rotulo}-${nome}.png`) })
}

async function irPara(page, hash) {
  await page.evaluate((h) => {
    location.hash = h
  }, hash)
  await esperar(250)
}

async function clicarBotao(page, texto, { dentro = '', timeout = 15000 } = {}) {
  const sel = `${dentro ? dentro + ' ' : ''}button::-p-text(${texto})`
  await page.waitForSelector(sel, { visible: true, timeout })
  await page.click(sel)
}

async function escreverNoCampo(page, seletor, texto) {
  await page.waitForSelector(seletor, { visible: true, timeout: 15000 })
  await page.click(seletor, { clickCount: 3 })
  await page.type(seletor, texto)
}

// Põe um valor num <input>/<select> do jeito que o Preact enxerga (evento input/change).
async function definirValor(page, seletor, valor, evento = 'input') {
  await page.$eval(
    seletor,
    (el, v, ev) => {
      const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v)
      el.dispatchEvent(new Event(ev, { bubbles: true }))
    },
    valor,
    evento
  )
}

async function escolherMala(page, nomeMala) {
  const feito = await page.evaluate((nome) => {
    for (const s of document.querySelectorAll('select')) {
      const op = [...s.options].find((o) => o.textContent.trim() === nome)
      if (op) {
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, op.value)
        s.dispatchEvent(new Event('change', { bubbles: true }))
        return true
      }
    }
    return false
  }, nomeMala)
  if (!feito) throw new Error('não achei a mala ' + nomeMala + ' na lista')
}

// Lê do banco do próprio app (IndexedDB) quanto falta enviar e a sessão.
async function lerAparelho(page) {
  return page.evaluate(
    () =>
      new Promise((res, rej) => {
        const r = indexedDB.open('checklist-oficial')
        r.onerror = () => rej(r.error)
        r.onsuccess = () => {
          const db = r.result
          if (!db.objectStoreNames.contains('meta')) {
            db.close()
            return res({ fila: 0, fotos: 0, sessao: null })
          }
          const tx = db.transaction(['fila', 'fotosEnviar', 'meta'])
          const out = {}
          tx.objectStore('fila').count().onsuccess = (e) => (out.fila = e.target.result)
          tx.objectStore('fotosEnviar').count().onsuccess = (e) => (out.fotos = e.target.result)
          tx.objectStore('meta').get('sessao').onsuccess = (e) => (out.sessao = e.target.result || null)
          tx.oncomplete = () => {
            db.close()
            res(out)
          }
          tx.onerror = () => rej(tx.error)
        }
      })
  )
}

async function esperarTudoEnviado(page, timeout = 120000) {
  const t0 = Date.now()
  while (Date.now() - t0 < timeout) {
    const a = await lerAparelho(page)
    if (!a.fila && !a.fotos) return Date.now() - t0
    await esperar(700)
  }
  throw new Error(page.rotulo + ': ainda tem coisa esperando pra enviar depois de ' + segundos(timeout))
}

async function injetarSessao(page, sessao) {
  await page.goto(BASE, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.entrar, .cabecalho-inicio', { timeout: 30000 })
  await page.evaluate(
    (s) =>
      new Promise((res, rej) => {
        const r = indexedDB.open('checklist-oficial')
        r.onsuccess = () => {
          const tx = r.result.transaction('meta', 'readwrite')
          tx.objectStore('meta').put(s, 'sessao')
          tx.oncomplete = () => {
            r.result.close()
            res()
          }
          tx.onerror = () => rej(tx.error)
        }
        r.onerror = () => rej(r.error)
      }),
    sessao
  )
  await page.reload({ waitUntil: 'domcontentloaded' })
}

// Acha a linha de um item na conferência e devolve o estado do botão de marcar.
async function estadoDoItem(page, nome) {
  return page.evaluate((n) => {
    for (const el of document.querySelectorAll('.item')) {
      const nomeEl = el.querySelector('.item-nome')
      if (nomeEl && nomeEl.textContent.trim() === n) {
        const b = el.querySelector('.marcar')
        const sub = el.querySelector('.item-sub')
        return { classe: b ? b.className : '', texto: b ? b.textContent.trim() : '', sub: sub ? sub.textContent : '', foto: !!el.querySelector('.item-foto img') }
      }
    }
    return null
  }, nome)
}

async function marcarItem(page, nome) {
  const feito = await page.evaluate((n) => {
    for (const el of document.querySelectorAll('.item')) {
      const nomeEl = el.querySelector('.item-nome')
      if (nomeEl && nomeEl.textContent.trim() === n) {
        el.querySelector('.marcar').click()
        return true
      }
    }
    return false
  }, nome)
  if (!feito) throw new Error(page.rotulo + ': não achei o item ' + nome)
}

async function esperarCondicao(page, fn, timeout, descricao) {
  const t0 = Date.now()
  while (Date.now() - t0 < timeout) {
    if (await fn()) return Date.now() - t0
    await esperar(400)
  }
  throw new Error(page.rotulo + ': ' + descricao + ' não aconteceu em ' + segundos(timeout))
}

async function ponte(pedido) {
  const r = await fetch(PONTE, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(pedido), redirect: 'follow' })
  return r.json()
}

const salvarResultado = () => writeFileSync(ARQ_RESULTADO, JSON.stringify(resultado, null, 2))

try {
  /* ---------- 1. o dono entra ---------- */
  const A = await novoCelular('dono')
  let t0 = Date.now()
  if (existsSync(ARQ_SESSAO)) {
    await injetarSessao(A, JSON.parse(readFileSync(ARQ_SESSAO, 'utf8')))
    await A.waitForSelector('.cabecalho-inicio', { timeout: 30000 })
    ok('dono: sessão anterior reaproveitada (o convite de dono já tinha sido usado)')
  } else {
    await A.goto(BASE + '#/convite/' + CODIGO_DONO, { waitUntil: 'domcontentloaded' })
    await A.waitForSelector('.entrar input')
    await print(A, 'entrar')
    const campos = await A.$$('.entrar input.entrada')
    await campos[0].type('TESTE Dono')
    t0 = Date.now()
    await clicarBotao(A, 'Entrar', { dentro: '.entrar' })
    await A.waitForSelector('.cabecalho-inicio', { timeout: 60000 })
    resultado.tempos.entrarDono = Date.now() - t0
    const s = (await lerAparelho(A)).sessao
    if (!s || s.papel !== 'dono') throw new Error('entrou, mas não como dono: ' + JSON.stringify(s && s.papel))
    writeFileSync(ARQ_SESSAO, JSON.stringify(s))
    ok('dono entrou com o convite da aba Primeiro acesso', segundos(resultado.tempos.entrarDono))
  }
  await A.waitForFunction(() => /Sincronizado/.test((document.querySelector('.selo') || {}).textContent || ''), { timeout: 60000 })
  await print(A, 'inicio-vazio')

  /* ---------- 2. cadastro ---------- */
  await irPara(A, '#/mala/nova')
  await escreverNoCampo(A, '.conteudo input.entrada', 'TESTE Mala')
  await clicarBotao(A, 'Criar mala')
  await A.waitForFunction(() => location.hash.startsWith('#/mala/ma_'), { timeout: 10000 })
  resultado.ids.mala = (await A.evaluate(() => location.hash)).split('/')[2]

  await irPara(A, '#/equipamentos/varios')
  await A.waitForSelector('textarea.entrada')
  await escolherMala(A, 'TESTE Mala')
  await A.type('textarea.entrada', 'TESTE Lente 50mm\nTESTE Bateria x4\nTESTE Tripé')
  await clicarBotao(A, 'Cadastrar 3 itens')
  await esperar(500)

  await irPara(A, '#/equipamento/novo')
  await A.waitForSelector('.foto-grande input[type=file]')
  const arquivo = await A.$('.foto-grande input[type=file]')
  await arquivo.uploadFile(FOTO)
  await A.waitForSelector('.foto-grande img', { timeout: 20000 })
  await escreverNoCampo(A, '.conteudo input.entrada', 'TESTE Câmera')
  await escolherMala(A, 'TESTE Mala')
  await print(A, 'cadastro-com-foto')
  await clicarBotao(A, 'Cadastrar')
  await A.waitForFunction(() => location.hash === '#/equipamentos', { timeout: 10000 })
  await A.waitForFunction(() => document.querySelectorAll('.lista-linha').length >= 4, { timeout: 10000 })
  await print(A, 'equipamentos')
  ok('cadastro: 1 mala e 4 equipamentos (um com foto, um "Bateria x4")')

  await irPara(A, '#/kit/novo')
  await escreverNoCampo(A, '.conteudo input.entrada', 'TESTE Kit')
  await A.waitForFunction(() => document.querySelectorAll('.kit-linha .item-texto').length >= 4, { timeout: 10000 })
  for (const b of await A.$$('.kit-linha .item-texto')) {
    await b.click()
    await esperar(120)
  }
  await clicarBotao(A, 'Criar kit')
  await A.waitForFunction(() => location.hash === '#/kits', { timeout: 10000 })

  await irPara(A, '#/diaria/nova')
  await escreverNoCampo(A, '.conteudo input.entrada', 'TESTE Diária')
  const hoje = await A.evaluate(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  })
  await definirValor(A, 'input[type=date]', hoje)
  await escreverNoCampo(A, 'input[placeholder="Endereço ou nome do lugar"]', 'TESTE Local')
  await clicarBotao(A, 'TESTE Kit', { dentro: '.chips' })
  await clicarBotao(A, 'Item de fora')
  await A.waitForSelector('.folha input.entrada')
  const camposFora = await A.$$('.folha input.entrada')
  await camposFora[0].type('TESTE Luz alugada')
  await camposFora[1].type('TESTE Locadora')
  await clicarBotao(A, 'Adicionar', { dentro: '.folha' })
  await esperar(400)
  await A.waitForSelector('::-p-text(Criar diária · 5 itens)', { timeout: 10000 })
  await print(A, 'nova-diaria')
  await clicarBotao(A, 'Criar diária')
  await A.waitForFunction(() => location.hash.startsWith('#/diaria/di_'), { timeout: 10000 })
  resultado.ids.diaria = (await A.evaluate(() => location.hash)).split('/')[2]
  ok('kit com os 4 equipamentos e diária de hoje com o kit e 1 item alugado (5 itens)')

  t0 = Date.now()
  resultado.tempos.enviarCadastro = await esperarTudoEnviado(A)
  ok('tudo do dono chegou na planilha, inclusive a foto', segundos(resultado.tempos.enviarCadastro) + ' depois do último toque')
  salvarResultado()

  /* ---------- 3. convite de freelancer ---------- */
  await irPara(A, '#/ajustes/convites')
  await A.waitForSelector('button::-p-text(Gerar convite de freelancer)', { visible: true, timeout: 30000 })
  await esperar(1500) // deixa a lista de convites ativos carregar
  await clicarBotao(A, 'Gerar convite de freelancer')
  const confirma = await A.waitForSelector('button::-p-text(Gerar convite novo)', { visible: true, timeout: 2500 }).catch(() => null)
  if (confirma) await confirma.click()
  await A.waitForSelector('.codigo-grande', { timeout: 60000 })
  const codigoFreela = await A.$eval('.codigo-grande', (el) => el.textContent.trim())
  await print(A, 'convite-freela')
  ok('dono gerou convite de freelancer', codigoFreela.replace(/[A-Z0-9]{4}$/, '····'))

  /* ---------- 4. o freelancer entra ---------- */
  const B = await novoCelular('freela')
  await B.goto(BASE, { waitUntil: 'domcontentloaded' })
  await B.waitForSelector('.entrar input')
  const camposB = await B.$$('.entrar input.entrada')
  await camposB[0].type('TESTE Freela')
  await camposB[1].type(codigoFreela)
  t0 = Date.now()
  await clicarBotao(B, 'Entrar', { dentro: '.entrar' })
  await B.waitForSelector('.cabecalho-inicio', { timeout: 60000 })
  resultado.tempos.entrarFreela = Date.now() - t0
  await B.waitForFunction(() => document.body.innerText.includes('TESTE Diária'), { timeout: 60000 })
  resultado.tempos.freelaVeDiaria = Date.now() - t0
  ok('freelancer entrou e já vê a diária de hoje', `entrou em ${segundos(resultado.tempos.entrarFreela)}, diária em ${segundos(resultado.tempos.freelaVeDiaria)}`)
  await print(B, 'inicio')
  const s2 = (await lerAparelho(B)).sessao
  if (!s2 || s2.papel !== 'freela') ruim('freelancer entrou com o papel certo', JSON.stringify(s2 && s2.papel))
  resultado.ids.acessoFreela = s2 && s2.acessoId

  /* ---------- 5. os dois abrem a diária ---------- */
  await irPara(B, '#/diaria/' + resultado.ids.diaria)
  await B.waitForFunction(() => document.querySelectorAll('.item').length >= 5, { timeout: 30000 })
  await irPara(A, '#/diaria/' + resultado.ids.diaria)
  await A.waitForFunction(() => document.querySelectorAll('.item').length >= 5, { timeout: 30000 })
  const fotoMs = await esperarCondicao(B, async () => (await estadoDoItem(B, 'TESTE Câmera') || {}).foto, 90000, 'a foto da câmera aparecer no celular do freela')
  ok('a foto da câmera baixou no celular do freelancer', segundos(fotoMs))
  await print(B, 'diaria-saida')

  /* ---------- 6. marca num, aparece no outro ---------- */
  await marcarItem(B, 'TESTE Lente 50mm')
  t0 = Date.now()
  resultado.tempos.freelaParaDono = await esperarCondicao(A, async () => /\bok\b/.test((await estadoDoItem(A, 'TESTE Lente 50mm') || {}).classe), 60000, 'a marcação do freela aparecer no dono')
  const subA = (await estadoDoItem(A, 'TESTE Lente 50mm')).sub
  if (subA.includes('TESTE Freela')) ok('freela marcou a lente e o dono viu, com o nome de quem marcou', segundos(resultado.tempos.freelaParaDono))
  else ruim('o dono vê quem marcou', subA)

  await marcarItem(A, 'TESTE Tripé')
  resultado.tempos.donoParaFreela = await esperarCondicao(B, async () => /\bok\b/.test((await estadoDoItem(B, 'TESTE Tripé') || {}).classe), 60000, 'a marcação do dono aparecer no freela')
  ok('dono marcou o tripé e o freela viu', segundos(resultado.tempos.donoParaFreela))

  await marcarItem(B, 'TESTE Bateria')
  await esperar(300)
  await marcarItem(B, 'TESTE Bateria')
  const bateriaMs = await esperarCondicao(A, async () => ((await estadoDoItem(A, 'TESTE Bateria')) || {}).texto === '2/4', 60000, 'o dono ver 2 de 4 baterias')
  ok('freela contou 2 de 4 baterias e o dono viu "2/4"', segundos(bateriaMs))
  await print(A, 'diaria-depois-das-marcacoes')

  /* ---------- 7. sem internet ---------- */
  await B.setOfflineMode(true)
  await esperar(500)
  await marcarItem(B, 'TESTE Câmera')
  await B.waitForFunction(() => /Sem internet/.test((document.querySelector('.selo') || {}).textContent || ''), { timeout: 30000 })
  const seloOff = await B.$eval('.selo', (el) => el.textContent.trim())
  await print(B, 'sem-internet')
  ok('sem internet, o freela marca e o selo avisa', seloOff)
  await esperar(12000)
  const aindaNao = await estadoDoItem(A, 'TESTE Câmera')
  if (/\bok\b/.test(aindaNao.classe)) ruim('enquanto o freela está sem internet, o dono não vê a marcação')
  else ok('enquanto o freela está sem internet, o dono ainda não vê a câmera marcada')
  await B.setOfflineMode(false)
  t0 = Date.now()
  resultado.tempos.voltouInternet = await esperarCondicao(A, async () => /\bok\b/.test((await estadoDoItem(A, 'TESTE Câmera') || {}).classe), 90000, 'a marcação feita sem internet chegar no dono')
  ok('a internet voltou e a marcação feita sem internet chegou no dono', segundos(resultado.tempos.voltouInternet))

  /* ---------- 8. o que o freela não pode ---------- */
  const fichas = await ponte({
    acao: 'sincronizar',
    token: s2.token,
    desde: 0,
    ops: [{ t: 'equipamentos', id: 'eq_teste_invasao', c: { nome: 'TESTE invasão' } }]
  })
  if (fichas.ok && fichas.rejeitadas && fichas.rejeitadas.length === 1) ok('a ponte recusa o freela mexendo no cadastro', 'motivo: ' + fichas.rejeitadas[0].motivo)
  else ruim('a ponte recusa o freela mexendo no cadastro', JSON.stringify(fichas).slice(0, 200))
  const conviteDono = await ponte({ acao: 'convite_gerar', token: s2.token, papel: 'dono' })
  if (!conviteDono.ok) ok('a ponte recusa o freela gerando convite de dono', 'erro: ' + conviteDono.erro)
  else ruim('a ponte recusa o freela gerando convite de dono', 'GEROU!')
  await irPara(B, '#/equipamentos')
  await B.waitForSelector('::-p-text(Essa parte é só pros donos)', { timeout: 10000 })
  ok('no app, o freela não entra no cadastro')

  /* ---------- 9. um token inventado não entra ---------- */
  const falso = await ponte({ acao: 'sincronizar', token: 'x'.repeat(40), desde: 0, ops: [] })
  if (!falso.ok && falso.erro === 'sem_acesso') ok('token inventado é recusado')
  else ruim('token inventado é recusado', JSON.stringify(falso).slice(0, 120))

  // ids dos equipamentos, pra conferir na planilha
  const d = await A.evaluate(
    () =>
      new Promise((res) => {
        const r = indexedDB.open('checklist-oficial')
        r.onsuccess = () => {
          const tx = r.result.transaction('linhas')
          const out = {}
          const c = tx.objectStore('linhas').openCursor()
          c.onsuccess = (e) => {
            const cur = e.target.result
            if (!cur) return
            const [t] = String(cur.key).split('|')
            ;(out[t] = out[t] || []).push({ id: cur.value.id, nome: cur.value.nome || cur.value.cliente || '', fotoId: cur.value.fotoId || undefined, versao: cur.value.versao })
            cur.continue()
          }
          tx.oncomplete = () => {
            r.result.close()
            res(out)
          }
        }
      })
  )
  resultado.ids.linhas = d
  await esperarTudoEnviado(B, 60000)
  await esperarTudoEnviado(A, 60000)
} catch (e) {
  ruim('o teste parou no meio', e.message)
  for (const ctx of contextos) {
    for (const p of await ctx.pages()) {
      try {
        await p.screenshot({ path: join(PRINTS || TRABALHO, `falha-${p.rotulo || 'pagina'}.png`) })
        console.log('  print da falha:', p.rotulo, p.url())
      } catch (_) {}
    }
  }
}

resultado.errosNaPagina = erros
resultado.terminou = new Date().toISOString()
salvarResultado()
for (const ctx of contextos) await ctx.close().catch(() => {})
await browser.disconnect()

if (erros.length) {
  console.log('\nERROS NA PÁGINA:')
  for (const e of erros) console.log(' -', e)
}
console.log(falhou || erros.length ? '\nO TESTE ENCONTROU PROBLEMA' : '\ntudo certo no teste com a planilha de verdade')
process.exitCode = falhou || erros.length ? 1 : 0
