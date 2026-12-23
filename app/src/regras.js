// Regras do checklist, sem tela nenhuma (dá pra testar no Node).

export const CATEGORIAS = [
  { id: 'cameras', nome: 'Câmeras', icone: 'Camera' },
  { id: 'lentes', nome: 'Lentes', icone: 'Aperture' },
  { id: 'drone', nome: 'Drone', icone: 'Drone' },
  { id: 'audio', nome: 'Áudio', icone: 'Mic' },
  { id: 'luz', nome: 'Luz', icone: 'Lightbulb' },
  { id: 'suportes', nome: 'Suportes e tripés', icone: 'Focus' },
  { id: 'energia', nome: 'Energia', icone: 'BatteryCharging' },
  { id: 'cartoes', nome: 'Cartões', icone: 'MemoryStick' },
  { id: 'cabos', nome: 'Cabos', icone: 'Cable' },
  { id: 'producao', nome: 'Produção e objetos de cena', icone: 'Utensils' },
  { id: 'acessorios', nome: 'Acessórios', icone: 'Wrench' },
  { id: 'outros', nome: 'Outros', icone: 'Box' }
]
export const CATEGORIA_POR_ID = Object.fromEntries(CATEGORIAS.map((c) => [c.id, c]))

export const TIPOS = [
  { id: 'normal', nome: 'Normal' },
  { id: 'bateria', nome: 'Bateria' },
  { id: 'cartao', nome: 'Cartão de memória' }
]

// "sai": o item deixa de ser esperado nas etapas seguintes
export const OCORRENCIAS = [
  { id: 'ficou_local', nome: 'Ficou no local', sai: true },
  { id: 'ficou_cliente', nome: 'Ficou com o cliente', sai: true },
  { id: 'quebrou', nome: 'Quebrou', sai: false },
  { id: 'perdeu', nome: 'Perdeu', sai: true },
  { id: 'nao_levou', nome: 'Não foi nessa diária', sai: true, soSaida: true },
  { id: 'outro', nome: 'Outro', sai: false }
]
export const OCORRENCIA_POR_ID = Object.fromEntries(OCORRENCIAS.map((o) => [o.id, o]))

export const LUGARES_PADRAO = [
  { id: 'tomadas', nome: 'Tomadas e extensões', dica: 'carregadores e fontes ficam plugados' },
  { id: 'cozinha', nome: 'Cozinha e bancadas', dica: 'pinças, borrifador, panos' },
  { id: 'salao', nome: 'Mesas do salão', dica: 'tampas de lente, cartões' },
  { id: 'chao', nome: 'Chão e cantos', dica: 'clamps, fita, cabos' },
  { id: 'banheiro', nome: 'Banheiro ou camarim' }
]

/* ---------- etapas ---------- */

export function etapasDa(diaria) {
  const locais = diaria && Array.isArray(diaria.locais) && diaria.locais.length ? diaria.locais : [{ id: 'l1', nome: '' }]
  const lista = [{ id: 'saida', nome: 'Saída', tipo: 'saida' }]
  locais.forEach((local, i) => {
    lista.push({ id: 'set_' + (i + 1), nome: locais.length > 1 ? 'Set ' + (i + 1) : 'Set', tipo: 'set', local })
  })
  lista.push({ id: 'volta', nome: 'Volta', tipo: 'volta' })
  lista.push({ id: 'pos', nome: 'Pós', tipo: 'pos' })
  return lista
}

export function etapaEncerrada(diaria, etapaId) {
  return !!(diaria && diaria.encerradas && diaria.encerradas[etapaId])
}

export function etapaAtual(diaria) {
  const etapas = etapasDa(diaria)
  for (const e of etapas) {
    if (e.tipo === 'pos') return e
    if (!etapaEncerrada(diaria, e.id)) return e
  }
  return etapas[etapas.length - 1]
}

const qtdDe = (item) => Math.max(1, Number(item && item.qtd) || 1)

export function estadoItem(item, etapaId, etapas) {
  const idx = etapas.findIndex((e) => e.id === etapaId)
  const oc = item.ocorrencia
  if (oc && oc.tipo) {
    const ocIdx = etapas.findIndex((e) => e.id === oc.etapa)
    const tipo = OCORRENCIA_POR_ID[oc.tipo]
    if (ocIdx >= 0 && ocIdx < idx && tipo && tipo.sai) return 'fora'
    if (ocIdx === idx) return 'ocorrencia'
  }
  const c = item.conf && item.conf[etapaId]
  const feito = c ? Number(c.qtd) || 0 : 0
  if (feito >= qtdDe(item)) return 'ok'
  if (feito > 0) return 'parcial'
  return 'pendente'
}

export function qtdConferida(item, etapaId) {
  const c = item.conf && item.conf[etapaId]
  return c ? Number(c.qtd) || 0 : 0
}

export function resumoEtapa(itens, etapaId, etapas) {
  const r = { total: 0, prontos: 0, ok: 0, parcial: 0, pendente: 0, ocorrencia: 0, fora: 0, faltando: [] }
  for (const it of itens) {
    const e = estadoItem(it, etapaId, etapas)
    r[e]++
    if (e === 'fora') continue
    r.total++
    if (e === 'ok' || e === 'ocorrencia') r.prontos++
    else r.faltando.push(it)
  }
  return r
}

// Na volta: o item foi conferido no último set e não chegou
export function sumiuNoCaminho(item, etapas) {
  const sets = etapas.filter((e) => e.tipo === 'set')
  const ultimo = sets[sets.length - 1]
  return !!(ultimo && qtdConferida(item, ultimo.id) > 0)
}

export function itemSaiu(item) {
  const oc = item.ocorrencia
  return !!(oc && oc.tipo && OCORRENCIA_POR_ID[oc.tipo] && OCORRENCIA_POR_ID[oc.tipo].sai)
}

/* ---------- pós-diária ---------- */

export function pendenciasPos(itens) {
  const usados = itens.filter((i) => !itemSaiu(i))
  const cartoes = usados.filter((i) => i.tipo === 'cartao')
  const baterias = usados.filter((i) => i.tipo === 'bateria')
  const deFora = itens.filter((i) => i.deFora)
  return {
    cartoes,
    semBackup: cartoes.filter((i) => !(i.pos && i.pos.backup)),
    baterias,
    naoCarregadas: baterias.filter((i) => !(i.pos && i.pos.carregado)),
    deFora,
    aDevolver: deFora.filter((i) => !i.deFora.devolvido)
  }
}

export function podeConcluir(diaria, itens) {
  const faltaEtapa = etapasDa(diaria).filter((e) => e.tipo !== 'pos' && !etapaEncerrada(diaria, e.id))
  const pos = pendenciasPos(itens)
  return { ok: !faltaEtapa.length && !pos.semBackup.length, faltaEtapa, semBackup: pos.semBackup }
}

export function setJaAconteceu(diaria) {
  return etapasDa(diaria).some((e) => e.tipo === 'set' && etapaEncerrada(diaria, e.id))
}

/* ---------- pendências da tela inicial ---------- */

export function situacaoData(iso, hoje) {
  if (!iso) return { tipo: 'sem', dias: null }
  const dias = diasEntre(hoje, iso)
  if (dias < 0) return { tipo: 'vencida', dias }
  if (dias === 0) return { tipo: 'hoje', dias }
  if (dias <= 2) return { tipo: 'logo', dias }
  return { tipo: 'longe', dias }
}

export function pendenciasGerais({ diarias, itens, equipamentos, hoje }) {
  const ativas = new Map(diarias.filter((d) => !d.apagado).map((d) => [d.id, d]))
  const buscar = []
  const cartoes = []
  const devolver = []
  const receber = []
  for (const it of itens) {
    const d = ativas.get(it.diariaId)
    if (!d || it.apagado) continue
    const oc = it.ocorrencia
    if (oc && (oc.tipo === 'ficou_local' || oc.tipo === 'ficou_cliente') && !oc.resolvida) buscar.push({ item: it, diaria: d })
    if (it.deFora && !it.deFora.devolvido) devolver.push({ item: it, diaria: d, ate: it.deFora.devolverAte, situacao: situacaoData(it.deFora.devolverAte, hoje) })
    if (d.status !== 'concluida' && setJaAconteceu(d) && it.tipo === 'cartao' && !itemSaiu(it) && !(it.pos && it.pos.backup)) cartoes.push({ item: it, diaria: d })
  }
  for (const e of equipamentos) {
    if (e.apagado || !e.emprestimo || e.emprestimo.voltou) continue
    receber.push({ equip: e, ate: e.emprestimo.ate, situacao: situacaoData(e.emprestimo.ate, hoje) })
  }
  const porData = (a, b) => String(a.ate || '9999').localeCompare(String(b.ate || '9999'))
  devolver.sort(porData)
  receber.sort(porData)
  return { buscar, cartoes, devolver, receber }
}

/* ---------- montar diária ---------- */

export function juntarKits(kits, equipamentosPorId) {
  const mapa = new Map()
  for (const k of kits) {
    for (const it of k.itens || []) {
      if (!equipamentosPorId.has(it.equipId)) continue
      mapa.set(it.equipId, Math.max(mapa.get(it.equipId) || 0, Math.max(1, Number(it.qtd) || 1)))
    }
  }
  return mapa
}

export function avisosDaLista(mapa, equipamentosPorId, hoje) {
  const avisos = []
  for (const [equipId, qtd] of mapa) {
    const e = equipamentosPorId.get(equipId)
    if (!e) continue
    if (e.emprestimo && !e.emprestimo.voltou) {
      avisos.push({ equipId, tipo: 'emprestado', texto: `${e.nome}: emprestado pra ${e.emprestimo.para || 'alguém'}${e.emprestimo.ate ? ' até ' + formatarData(e.emprestimo.ate) : ''}` })
    }
    if (qtd > (Number(e.qtd) || 1)) avisos.push({ equipId, tipo: 'quantidade', texto: `${e.nome}: pediu ${qtd}, o estúdio tem ${Number(e.qtd) || 1}` })
  }
  return avisos
}

/* ---------- cadastro rápido ---------- */

export function interpretarLista(texto) {
  const saida = []
  for (const bruta of String(texto || '').split(/\r?\n/)) {
    const linha = bruta.replace(/\s+/g, ' ').trim()
    if (!linha) continue
    let nome = linha
    let qtd = 1
    let m
    if ((m = linha.match(/^(.*\S)\s+[x×]\s*(\d{1,3})$/i))) {
      nome = m[1]
      qtd = Number(m[2])
    } else if ((m = linha.match(/^(.*\S)\s+(\d{1,3})\s*[x×]$/i))) {
      nome = m[1]
      qtd = Number(m[2])
    } else if ((m = linha.match(/^(\d{1,3})\s*[x×]\s+(.+)$/i))) {
      nome = m[2]
      qtd = Number(m[1])
    } else if ((m = linha.match(/^(.*\S)\s*\((\d{1,3})\)$/))) {
      nome = m[1]
      qtd = Number(m[2])
    }
    nome = nome.replace(/[\s,;:–-]+$/, '').trim().slice(0, 80)
    if (!nome) continue
    saida.push({ nome, qtd: Math.min(Math.max(qtd, 1), 999) })
  }
  return saida
}

// Cartões de memória viram itens numerados: "Cartão SD x3" -> Cartão SD 1, 2 e 3
export function expandirCartoes(lista, tipo) {
  if (tipo !== 'cartao') return lista
  const saida = []
  for (const it of lista) {
    if (it.qtd <= 1) saida.push({ nome: it.nome, qtd: 1 })
    else for (let i = 1; i <= it.qtd; i++) saida.push({ nome: `${it.nome} ${i}`, qtd: 1 })
  }
  return saida
}

/* ---------- datas e textos ---------- */

const doisDigitos = (n) => String(n).padStart(2, '0')

export function hojeISO(agora = Date.now()) {
  const d = new Date(agora)
  return `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`
}

export function somarDias(iso, dias) {
  const [a, m, d] = iso.split('-').map(Number)
  const dt = new Date(a, m - 1, d + dias, 12)
  return hojeISO(dt.getTime())
}

export function diasEntre(deISO, ateISO) {
  const [a1, m1, d1] = deISO.split('-').map(Number)
  const [a2, m2, d2] = ateISO.split('-').map(Number)
  return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86400000)
}

const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

export function formatarData(iso, { semana = false } = {}) {
  if (!iso) return ''
  const [a, m, d] = iso.split('-').map(Number)
  const base = `${doisDigitos(d)}/${doisDigitos(m)}`
  if (!semana) return base
  return `${SEMANA[new Date(a, m - 1, d, 12).getDay()]}, ${base}`
}

export function nomeDoDia(iso, hoje) {
  const dias = diasEntre(hoje, iso)
  if (dias === 0) return 'Hoje'
  if (dias === 1) return 'Amanhã'
  if (dias === -1) return 'Ontem'
  return formatarData(iso, { semana: true })
}

export function formatarHora(ms) {
  if (!ms) return ''
  const d = new Date(ms)
  return `${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())}`
}

export function tempoRelativo(ms, agora = Date.now()) {
  if (!ms) return ''
  const s = Math.round((agora - ms) / 1000)
  if (s < 60) return 'agora'
  const min = Math.round(s / 60)
  if (min < 60) return `há ${min} min`
  const h = Math.round(min / 60)
  if (h < 24) return `há ${h} h`
  const dias = Math.round(h / 24)
  return dias === 1 ? 'ontem' : `há ${dias} dias`
}

export function textoSituacao(sit) {
  if (!sit || sit.tipo === 'sem') return 'sem data'
  if (sit.tipo === 'vencida') return sit.dias === -1 ? 'venceu ontem' : `venceu há ${-sit.dias} dias`
  if (sit.tipo === 'hoje') return 'vence hoje'
  if (sit.dias === 1) return 'vence amanhã'
  return `vence em ${sit.dias} dias`
}

export function linkAgenda({ titulo, data, detalhes }) {
  const ini = data.replace(/-/g, '')
  const fim = somarDias(data, 1).replace(/-/g, '')
  const p = new URLSearchParams({ action: 'TEMPLATE', text: titulo, dates: `${ini}/${fim}`, details: detalhes || '' })
  return 'https://calendar.google.com/calendar/render?' + p.toString()
}

export function linkWhatsApp(texto) {
  return 'https://wa.me/?text=' + encodeURIComponent(texto)
}

export function porNome(a, b) {
  return String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR', { numeric: true, sensitivity: 'base' })
}

export function plural(n, um, varios) {
  return `${n} ${n === 1 ? um : varios}`
}

export function aplicarCaminho(obj, caminho, valor) {
  const partes = caminho.split('.')
  let alvo = obj
  for (let i = 0; i < partes.length - 1; i++) {
    const p = partes[i]
    if (!Object.prototype.hasOwnProperty.call(alvo, p) || !alvo[p] || typeof alvo[p] !== 'object' || Array.isArray(alvo[p])) alvo[p] = {}
    alvo = alvo[p]
  }
  alvo[partes[partes.length - 1]] = valor === undefined ? null : valor
}
