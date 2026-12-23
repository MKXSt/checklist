// Memória do app no celular: guarda tudo no aparelho (IndexedDB), anota cada
// mudança numa fila e conversa com a planilha quando tem internet.
import { openDB } from 'idb'
import { useEffect, useState } from 'preact/hooks'
import { chamarPonte } from './ponte.js'
import { aplicarCaminho } from './regras.js'

export const TABELAS = ['equipamentos', 'malas', 'kits', 'diarias', 'itens', 'config']
const NOME_BANCO = 'checklist-' + __MODO__

let db = null
const base = {}
const vista = {}
for (const t of TABELAS) {
  base[t] = new Map()
  vista[t] = new Map()
}
let fila = []
let seq = 0
let sessao = null
let versao = 0
const fotos = new Map()
const fotosNoAparelho = new Set()
const fotosEnviar = new Map()
const fotoCarregando = new Set()

export const estado = {
  pronto: false,
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  enviando: false,
  ultimoOk: 0,
  erro: '',
  aviso: '',
  diariaAberta: false
}

/* ---------- avisar as telas ---------- */

let geracao = 0
const ouvintes = new Set()
let avisoPendente = false
function avisar() {
  if (avisoPendente) return
  avisoPendente = true
  queueMicrotask(() => {
    avisoPendente = false
    geracao++
    for (const fn of ouvintes) fn(geracao)
  })
}
export function useLoja() {
  const [, set] = useState(0)
  useEffect(() => {
    ouvintes.add(set)
    return () => ouvintes.delete(set)
  }, [])
  return geracao
}

/* ---------- leitura ---------- */

const clonar = (x) => JSON.parse(JSON.stringify(x))

export function linhas(t) {
  const lista = []
  for (const l of vista[t].values()) if (!l.apagado) lista.push(l)
  return lista
}
export function linha(t, id) {
  const l = id ? vista[t].get(id) : null
  return l && !l.apagado ? l : null
}
export function linhaMesmoApagada(t, id) {
  return (id && vista[t].get(id)) || null
}
export function itensDa(diariaId) {
  return linhas('itens').filter((i) => i.diariaId === diariaId)
}
export const pegarSessao = () => sessao
export const ehDono = () => !!sessao && sessao.papel === 'dono'
export const qtdNaFila = () => fila.length + fotosEnviar.size

/* ---------- começo ---------- */

export async function iniciar() {
  db = await openDB(NOME_BANCO, 1, {
    upgrade(d) {
      d.createObjectStore('linhas')
      d.createObjectStore('fila')
      d.createObjectStore('meta')
      d.createObjectStore('fotos')
      d.createObjectStore('fotosEnviar')
    }
  })
  sessao = (await db.get('meta', 'sessao')) || null
  versao = (await db.get('meta', 'versao')) || 0
  let cursor = await db.transaction('linhas').store.openCursor()
  while (cursor) {
    const t = String(cursor.key).split('|')[0]
    if (base[t]) base[t].set(cursor.value.id, cursor.value)
    cursor = await cursor.continue()
  }
  const chaves = await db.getAllKeys('fila')
  const valores = await db.getAll('fila')
  fila = valores.map((op, i) => ({ seq: chaves[i], op }))
  seq = chaves.length ? Math.max(...chaves) : 0
  const chavesFoto = await db.getAllKeys('fotosEnviar')
  for (const k of chavesFoto) fotosEnviar.set(k, await db.get('fotosEnviar', k))
  for (const k of await db.getAllKeys('fotos')) fotosNoAparelho.add(k)
  recalcularVista()
  estado.pronto = true
  avisar()
  if (sessao) iniciarCiclo()
  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {})
}

function recalcularVista() {
  for (const t of TABELAS) vista[t] = new Map(base[t])
  for (const { op } of fila) aplicarNaVista(op)
}

function aplicarNaVista(op) {
  const m = vista[op.t]
  if (!m) return
  const atual = m.get(op.id)
  const nova = atual ? clonar(atual) : { id: op.id, versao: 0, apagado: false }
  for (const k of Object.keys(op.c)) aplicarCaminho(nova, k, op.c[k])
  m.set(op.id, nova)
}

/* ---------- escrita ---------- */

export function novoId(prefixo = '') {
  const letras = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const b = new Uint8Array(12)
  crypto.getRandomValues(b)
  let s = prefixo
  for (const x of b) s += letras[x % letras.length]
  return s
}

export function mudar(t, id, campos) {
  mudarVarias([{ t, id, c: campos }])
}

export function mudarVarias(lista) {
  if (!db || !lista.length) return
  const tx = db.transaction('fila', 'readwrite')
  for (const { t, id, c } of lista) {
    const op = { t, id, c: clonar(c) }
    seq++
    fila.push({ seq, op })
    aplicarNaVista(op)
    tx.store.put(op, seq)
  }
  tx.done.catch(() => {})
  avisar()
  agendarEnvio()
}

/* ---------- conversa com a planilha ---------- */

let timerEnvio = null
let timerCiclo = null
let emAndamento = null
let deNovo = false

function agendarEnvio(ms = 900) {
  if (!sessao) return
  clearTimeout(timerEnvio)
  timerEnvio = setTimeout(() => sincronizar(), ms)
}

export function sincronizar() {
  if (!sessao || !db) return Promise.resolve()
  if (emAndamento) {
    deNovo = true
    return emAndamento
  }
  emAndamento = rodarSincronizacao().finally(() => {
    emAndamento = null
  })
  return emAndamento
}

async function rodarSincronizacao() {
  const minhaSessao = sessao
  try {
    let voltas = 0
    do {
      deNovo = false
      const lote = fila.slice(0, 200)
      estado.enviando = lote.length > 0
      avisar()
      const r = await chamarPonte('sincronizar', { token: minhaSessao.token, desde: versao, ops: lote.map((x) => x.op) })
      // trocou de acesso enquanto esperava: a resposta é da sessão antiga
      if (sessao !== minhaSessao) return
      if (!r || !r.ok) {
        await tratarErro(r)
        return
      }
      const enviados = new Set(lote.map((x) => x.seq))
      fila = fila.filter((x) => !enviados.has(x.seq))
      const tx = db.transaction(['fila', 'linhas', 'meta'], 'readwrite')
      for (const s of enviados) tx.objectStore('fila').delete(s)
      if (r.completo) {
        for (const t of TABELAS) base[t].clear()
        tx.objectStore('linhas').clear()
      }
      for (const t of Object.keys(r.mudancas || {})) {
        if (!base[t]) continue
        for (const l of r.mudancas[t]) {
          if (l.apagado) {
            base[t].delete(l.id)
            tx.objectStore('linhas').delete(t + '|' + l.id)
          } else {
            base[t].set(l.id, l)
            tx.objectStore('linhas').put(l, t + '|' + l.id)
          }
        }
      }
      versao = r.versao
      tx.objectStore('meta').put(versao, 'versao')
      await tx.done
      if (r.rejeitadas && r.rejeitadas.length) {
        estado.aviso = r.rejeitadas.length === 1 ? 'Uma mudança foi recusada pela planilha.' : `${r.rejeitadas.length} mudanças foram recusadas pela planilha.`
      }
      recalcularVista()
      estado.online = true
      estado.erro = ''
      estado.ultimoOk = Date.now()
      estado.enviando = false
      avisar()
      voltas++
    } while ((deNovo || fila.length) && voltas < 10)
    await enviarFotos(minhaSessao)
    await baixarFotos(minhaSessao)
  } catch (e) {
    if (sessao !== minhaSessao) return
    estado.online = false
    estado.enviando = false
    estado.erro = 'sem_internet'
    avisar()
  }
}

async function tratarErro(r) {
  estado.enviando = false
  const erro = (r && r.erro) || 'falha'
  if (erro === 'sem_acesso' || erro === 'acesso_vencido') {
    await limparTudo()
    estado.aviso = erro === 'acesso_vencido' ? 'Seu acesso venceu. Peça um convite novo.' : 'Seu acesso foi tirado. Peça um convite novo.'
  } else {
    estado.erro = erro
  }
  avisar()
}

function iniciarCiclo() {
  clearTimeout(timerCiclo)
  const proximo = async () => {
    await sincronizar()
    if (!sessao) return
    const intervalo = estado.diariaAberta ? 5000 : 60000
    timerCiclo = setTimeout(proximo, typeof document !== 'undefined' && document.hidden ? Math.max(intervalo, 60000) : intervalo)
  }
  proximo()
}

export function marcarDiariaAberta(aberta) {
  if (estado.diariaAberta === aberta) return
  estado.diariaAberta = aberta
  if (aberta && sessao) iniciarCiclo()
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    estado.online = true
    avisar()
    sincronizar()
  })
  window.addEventListener('offline', () => {
    estado.online = false
    avisar()
  })
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) sincronizar()
  })
}

/* ---------- fotos ---------- */

export function fotoDe(equip) {
  if (!equip) return null
  const local = fotosEnviar.get(equip.id)
  if (local) return local
  if (!equip.fotoId) return null
  const f = fotos.get(equip.fotoId)
  if (f) return f
  if (db && fotosNoAparelho.has(equip.fotoId) && !fotoCarregando.has(equip.fotoId)) {
    fotoCarregando.add(equip.fotoId)
    db.get('fotos', equip.fotoId).then((d) => {
      fotoCarregando.delete(equip.fotoId)
      if (d) {
        fotos.set(equip.fotoId, d)
        avisar()
      }
    })
  }
  return null
}

export async function salvarFoto(equipId, dataUrl) {
  fotosEnviar.set(equipId, dataUrl)
  await db.put('fotosEnviar', dataUrl, equipId)
  avisar()
  agendarEnvio(300)
}

async function enviarFotos(minhaSessao) {
  if (minhaSessao.papel !== 'dono') return
  for (const [equipId, dataUrl] of [...fotosEnviar]) {
    if (fila.some((x) => x.op.t === 'equipamentos' && x.op.id === equipId)) continue
    const virgula = dataUrl.indexOf(',')
    const mime = dataUrl.slice(5, dataUrl.indexOf(';'))
    const r = await chamarPonte('foto_enviar', { token: minhaSessao.token, equipId, base64: dataUrl.slice(virgula + 1), mime })
    if (sessao !== minhaSessao) return
    if (r && r.ok) {
      fotos.set(r.fotoId, dataUrl)
      fotosNoAparelho.add(r.fotoId)
      await db.put('fotos', dataUrl, r.fotoId)
      fotosEnviar.delete(equipId)
      await db.delete('fotosEnviar', equipId)
      const b = base.equipamentos.get(equipId)
      if (b) b.fotoId = r.fotoId
      recalcularVista()
      avisar()
    } else if (r && (r.erro === 'nao_existe' || r.erro === 'foto_invalida')) {
      fotosEnviar.delete(equipId)
      await db.delete('fotosEnviar', equipId)
    } else {
      break
    }
  }
}

async function baixarFotos(minhaSessao) {
  let n = 0
  for (const e of linhas('equipamentos')) {
    if (!e.fotoId || fotosNoAparelho.has(e.fotoId) || fotosEnviar.has(e.id)) continue
    const r = await chamarPonte('foto_baixar', { token: minhaSessao.token, fotoId: e.fotoId })
    if (sessao !== minhaSessao) return
    if (r && r.ok) {
      const d = `data:${r.mime};base64,${r.base64}`
      fotos.set(e.fotoId, d)
      fotosNoAparelho.add(e.fotoId)
      await db.put('fotos', d, e.fotoId)
      avisar()
    }
    if (++n >= 8) break
  }
}

/* ---------- entrar e sair ---------- */

export async function entrar(codigo, nome) {
  let r
  try {
    r = await chamarPonte('entrar', { codigo, nome })
  } catch (e) {
    return { ok: false, erro: 'sem_internet' }
  }
  if (!r || !r.ok) return r || { ok: false, erro: 'falha' }
  if (emAndamento) await emAndamento.catch(() => {})
  await limparTudo()
  sessao = { token: r.token, papel: r.papel, nome: r.nome, acessoId: r.acessoId, validoAte: r.validoAte }
  await db.put('meta', sessao, 'sessao')
  estado.aviso = ''
  avisar()
  iniciarCiclo()
  return r
}

export async function sair() {
  const s = sessao
  if (s) {
    try {
      await chamarPonte('sair', { token: s.token })
    } catch (e) {
      /* sem internet: sai só deste celular */
    }
  }
  await limparTudo()
}

async function limparTudo() {
  clearTimeout(timerCiclo)
  clearTimeout(timerEnvio)
  sessao = null
  versao = 0
  fila = []
  for (const t of TABELAS) {
    base[t].clear()
    vista[t].clear()
  }
  fotos.clear()
  fotosNoAparelho.clear()
  fotosEnviar.clear()
  if (db) {
    const tx = db.transaction(['linhas', 'fila', 'meta', 'fotos', 'fotosEnviar'], 'readwrite')
    for (const s of ['linhas', 'fila', 'meta', 'fotos', 'fotosEnviar']) tx.objectStore(s).clear()
    await tx.done
  }
  avisar()
}

/* ---------- pedidos diretos (só com internet) ---------- */

export async function pedir(acao, dados = {}) {
  if (!sessao) return { ok: false, erro: 'sem_acesso' }
  try {
    const r = await chamarPonte(acao, { token: sessao.token, ...dados })
    if (r && (r.erro === 'sem_acesso' || r.erro === 'acesso_vencido')) await tratarErro(r)
    return r
  } catch (e) {
    return { ok: false, erro: 'sem_internet' }
  }
}

export function limparAviso() {
  estado.aviso = ''
  avisar()
}

export function mostrarAviso(texto) {
  estado.aviso = texto
  avisar()
}
