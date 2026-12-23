// Simulador da ponte pra prévia: roda o Nucleo.gs de verdade dentro do
// navegador, guardando tudo no próprio aparelho. Nenhum dado sai do celular.
import { openDB, deleteDB } from 'idb'
import codigoNucleo from '../../../planilha/Nucleo.gs?raw'
import { carregarNucleo, criarBancoMemoria, sha256Hex } from './banco-memoria.js'
import { dadosExemplo } from './exemplo.js'

const NOME = 'checklist-previa-servidor'
let pronto = null
let banco = null
let nucleo = null
let db = null
let timerSalvar = null

function aleatorioHex(n) {
  const b = new Uint8Array(Math.ceil(n / 2))
  crypto.getRandomValues(b)
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('').slice(0, n)
}

async function preparar() {
  nucleo = carregarNucleo(codigoNucleo)
  db = await openDB(NOME, 1, { upgrade: (d) => d.createObjectStore('estado') })
  const estado = (await db.get('estado', 'tudo')) || null
  banco = criarBancoMemoria({ estado, aleatorioHex, resumo: sha256Hex })
  if (!estado) {
    const dados = dadosExemplo()
    for (const t of Object.keys(dados)) banco.gravar(t, dados[t].map((l) => ({ ...l, versao: 1, apagado: false })))
    banco.definirVersao(1)
    const ano = Date.now() + 365 * 86400000
    const dono = nucleo.nucleoCriarConvite(banco, 'dono', 0, 'prévia')
    const freela = nucleo.nucleoCriarConvite(banco, 'freela', 30, 'prévia')
    const convites = banco.ler('convites').map((c) => ({ ...c, validoAte: ano, maxUsos: 0 }))
    banco.gravar('convites', convites)
    banco.estado.previa = { dono: nucleo.nucleoFormatarCodigo(dono.codigo), freela: nucleo.nucleoFormatarCodigo(freela.codigo) }
    await db.put('estado', banco.estado, 'tudo')
  }
}

function salvarDepois() {
  clearTimeout(timerSalvar)
  timerSalvar = setTimeout(() => {
    db.put('estado', banco.estado, 'tudo').catch(() => {})
  }, 400)
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms))

export async function tratar(pedido) {
  if (!pronto) pronto = preparar()
  await pronto
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('sem_internet')
  await esperar(200 + Math.random() * 300)
  const r = nucleo.nucleoTratar(JSON.parse(JSON.stringify(pedido)), banco)
  salvarDepois()
  return JSON.parse(JSON.stringify(r))
}

export async function codigosPrevia() {
  if (!pronto) pronto = preparar()
  await pronto
  // Os convites da prévia valem sempre, mesmo depois de gerar convites novos
  // na tela de convites (que desligam os anteriores).
  const ano = Date.now() + 365 * 86400000
  const brutos = [banco.estado.previa.dono, banco.estado.previa.freela].map((c) => c.replace(/^MKX-/, '').replace(/-/g, ''))
  banco.gravar(
    'convites',
    banco.ler('convites').map((c) => (brutos.includes(c.codigo) ? { ...c, ativo: true, validoAte: ano, maxUsos: 0 } : c))
  )
  salvarDepois()
  return banco.estado.previa
}

export async function recomecarPrevia() {
  if (db) db.close()
  await deleteDB(NOME)
  await deleteDB('checklist-previa')
}
