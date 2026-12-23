// Testes do núcleo da ponte (planilha/Nucleo.gs). Rodar: node --test testes/
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { novoServidor, servidorComDono, entrarFreela, resumo } from './ajuda.mjs'
import { sha256Hex } from '../app/src/previa/banco-memoria.js'

const HORA = 3600000
const DIA = 24 * HORA

test('sha256 da prévia bate com o do Node', () => {
  for (const s of ['', 'abc', 'checklist MakubeX ✓', 'x'.repeat(1000)]) assert.equal(sha256Hex(s), resumo(s))
})

test('convite de dono vale uma vez só', () => {
  const s = novoServidor()
  const c = s.nucleo.nucleoConviteInicial(s.banco)
  assert.match(c.codigo, /^MKX-[A-Z2-9]{4}-[A-Z2-9]{4}$/)
  const r1 = s.chamar({ acao: 'entrar', codigo: c.codigo, nome: 'Jorge' })
  assert.equal(r1.ok, true)
  assert.equal(r1.papel, 'dono')
  const r2 = s.chamar({ acao: 'entrar', codigo: c.codigo, nome: 'Outro' })
  assert.equal(r2.erro, 'convite_invalido')
})

test('convite de dono vence em 24 horas', () => {
  const s = novoServidor()
  const c = s.nucleo.nucleoConviteInicial(s.banco)
  s.relogio.t += DIA + 1000
  assert.equal(s.chamar({ acao: 'entrar', codigo: c.codigo, nome: 'Jorge' }).erro, 'convite_invalido')
})

test('código aceita minúscula, espaço e sem o MKX', () => {
  const s = novoServidor()
  const c = s.nucleo.nucleoConviteInicial(s.banco)
  const solto = c.codigo.slice(4).replace('-', ' ').toLowerCase()
  assert.equal(s.chamar({ acao: 'entrar', codigo: solto, nome: 'Jorge' }).ok, true)
})

test('nome é obrigatório pra entrar', () => {
  const s = novoServidor()
  const c = s.nucleo.nucleoConviteInicial(s.banco)
  assert.equal(s.chamar({ acao: 'entrar', codigo: c.codigo, nome: '   ' }).erro, 'nome_obrigatorio')
})

test('convite de freelancer "hoje" vence no fim do dia (Brasília)', () => {
  const s = servidorComDono() // 22/12/2026 12:00 em Brasília
  const g = s.chamar({ acao: 'convite_gerar', token: s.dono.token, papel: 'freela', dias: 1 })
  const fim = new Date(g.convite.validoAte)
  // 23:59:59.999 em Brasília = 02:59:59.999 UTC do dia seguinte
  assert.equal(fim.toISOString(), '2026-12-23T02:59:59.999Z')
  const r = s.chamar({ acao: 'entrar', codigo: g.convite.codigo, nome: 'Ana Freela' })
  assert.equal(r.ok, true)
  assert.equal(r.validoAte, g.convite.validoAte)
  s.relogio.t = g.convite.validoAte + 1
  const sync = s.chamar({ acao: 'sincronizar', token: r.token, desde: 0, ops: [] })
  assert.equal(sync.erro, 'acesso_vencido')
})

test('convite de freelancer serve pra várias pessoas até vencer', () => {
  const s = servidorComDono()
  const g = s.chamar({ acao: 'convite_gerar', token: s.dono.token, papel: 'freela', dias: 7 })
  assert.equal(s.chamar({ acao: 'entrar', codigo: g.convite.codigo, nome: 'A' }).ok, true)
  assert.equal(s.chamar({ acao: 'entrar', codigo: g.convite.codigo, nome: 'B' }).ok, true)
  s.relogio.t += 7 * DIA + 1
  assert.equal(s.chamar({ acao: 'entrar', codigo: g.convite.codigo, nome: 'C' }).erro, 'convite_invalido')
})

test('convite novo derruba o QR antigo, mas quem já entrou continua', () => {
  const s = servidorComDono()
  const f = entrarFreela(s, 7)
  const novo = s.chamar({ acao: 'convite_gerar', token: s.dono.token, papel: 'freela', dias: 7 })
  assert.notEqual(novo.convite.codigo, f.convite.codigo)
  assert.equal(s.chamar({ acao: 'entrar', codigo: f.convite.codigo, nome: 'Atrasado' }).erro, 'convite_invalido')
  assert.equal(s.chamar({ acao: 'sincronizar', token: f.acesso.token, desde: 0, ops: [] }).ok, true)
})

test('freelancer não mexe no cadastro nem nos convites', () => {
  const s = servidorComDono()
  const f = entrarFreela(s)
  const r = s.chamar({
    acao: 'sincronizar',
    token: f.acesso.token,
    desde: 0,
    ops: [
      { t: 'equipamentos', id: 'eq0001', c: { nome: 'Câmera' } },
      { t: 'malas', id: 'ma0001', c: { nome: 'Mala' } },
      { t: 'kits', id: 'ki0001', c: { nome: 'Kit' } },
      { t: 'config', id: 'varredura', c: { lugares: [] } }
    ]
  })
  assert.equal(r.ok, true)
  assert.deepEqual(r.rejeitadas.map((x) => x.motivo), ['sem_permissao', 'sem_permissao', 'sem_permissao', 'sem_permissao'])
  assert.equal(s.chamar({ acao: 'convite_gerar', token: f.acesso.token, papel: 'dono' }).erro, 'so_dono')
  assert.equal(s.chamar({ acao: 'acessos_listar', token: f.acesso.token }).erro, 'so_dono')
  assert.equal(s.chamar({ acao: 'convite_atual', token: f.acesso.token }).erro, 'so_dono')
})

test('freelancer confere item, registra ocorrência e faz varredura, mas não cria nem apaga', () => {
  const s = servidorComDono()
  s.chamar({
    acao: 'sincronizar',
    token: s.dono.token,
    desde: 0,
    ops: [
      { t: 'diarias', id: 'di0001', c: { cliente: 'Restaurante', data: '2026-12-22' } },
      { t: 'itens', id: 'it0001', c: { diariaId: 'di0001', nome: 'Tripé', qtd: 1 } }
    ]
  })
  const f = entrarFreela(s)
  const r = s.chamar({
    acao: 'sincronizar',
    token: f.acesso.token,
    desde: 0,
    ops: [
      { t: 'itens', id: 'it0001', c: { 'conf.set_1': { qtd: 1, por: 'Freela', em: 1 } } },
      { t: 'itens', id: 'it0001', c: { ocorrencia: { tipo: 'quebrou', texto: 'perna solta' } } },
      { t: 'itens', id: 'it0001', c: { 'pos.backup': { por: 'Freela', em: 2 } } },
      { t: 'diarias', id: 'di0001', c: { 'varreduras.set_1.lugares.tomadas': { por: 'Freela', em: 3 } } },
      { t: 'diarias', id: 'di0001', c: { 'encerradas.set_1': { por: 'Freela', em: 4 } } },
      { t: 'itens', id: 'it9999', c: { 'conf.set_1': { qtd: 1 } } },
      { t: 'itens', id: 'it0001', c: { apagado: true } },
      { t: 'itens', id: 'it0001', c: { qtd: 99 } },
      { t: 'diarias', id: 'di0001', c: { cliente: 'Outro' } }
    ]
  })
  assert.equal(r.ok, true)
  assert.deepEqual(
    r.rejeitadas.map((x) => [x.i, x.motivo]),
    [[5, 'nao_existe'], [6, 'sem_permissao'], [7, 'sem_permissao'], [8, 'sem_permissao']]
  )
  const item = r.mudancas.itens.find((x) => x.id === 'it0001')
  assert.equal(item.conf.set_1.qtd, 1)
  assert.equal(item.ocorrencia.tipo, 'quebrou')
  assert.equal(item.qtd, 1)
  const diaria = r.mudancas.diarias.find((x) => x.id === 'di0001')
  assert.equal(diaria.varreduras.set_1.lugares.tomadas.por, 'Freela')
  assert.equal(diaria.cliente, 'Restaurante')
})

test('token errado, tirado da lista ou depois de "sair" é bloqueado', () => {
  const s = servidorComDono()
  assert.equal(s.chamar({ acao: 'sincronizar', token: 'x'.repeat(48), desde: 0 }).erro, 'sem_acesso')
  assert.equal(s.chamar({ acao: 'sincronizar', desde: 0 }).erro, 'sem_acesso')
  const f = entrarFreela(s)
  assert.equal(s.chamar({ acao: 'sincronizar', token: f.acesso.token, desde: 0 }).ok, true) // guarda no cache
  const t = s.chamar({ acao: 'acesso_tirar', token: s.dono.token, acessoId: f.acesso.acessoId })
  assert.equal(t.tirados, 1)
  assert.equal(s.chamar({ acao: 'sincronizar', token: f.acesso.token, desde: 0 }).erro, 'sem_acesso')
  const f2 = entrarFreela(s)
  assert.equal(s.chamar({ acao: 'sair', token: f2.acesso.token }).ok, true)
  assert.equal(s.chamar({ acao: 'sincronizar', token: f2.acesso.token, desde: 0 }).erro, 'sem_acesso')
})

test('"tirar todos os freelancers" não tira os donos', () => {
  const s = servidorComDono()
  const conviteGabriel = s.chamar({ acao: 'convite_gerar', token: s.dono.token, papel: 'dono' })
  const gabriel = s.chamar({ acao: 'entrar', codigo: conviteGabriel.convite.codigo, nome: 'Gabriel' })
  const a = entrarFreela(s, 7, 'A')
  const b = entrarFreela(s, 7, 'B')
  const r = s.chamar({ acao: 'acesso_tirar', token: s.dono.token, todosFreelas: true })
  assert.equal(r.tirados, 2)
  assert.equal(s.chamar({ acao: 'sincronizar', token: a.acesso.token, desde: 0 }).erro, 'sem_acesso')
  assert.equal(s.chamar({ acao: 'sincronizar', token: b.acesso.token, desde: 0 }).erro, 'sem_acesso')
  assert.equal(s.chamar({ acao: 'sincronizar', token: gabriel.token, desde: 0 }).ok, true)
  const lista = s.chamar({ acao: 'acessos_listar', token: s.dono.token })
  assert.deepEqual(lista.acessos.map((x) => x.nome).sort(), ['Gabriel', 'Jorge'])
  assert.equal(lista.acessos.find((x) => x.nome === 'Jorge').eu, true)
  assert.equal(JSON.stringify(lista).includes('tokenHash'), false)
})

test('dono não consegue tirar o próprio acesso pelo "tirar"', () => {
  const s = servidorComDono()
  const r = s.chamar({ acao: 'acesso_tirar', token: s.dono.token, acessoId: s.dono.acessoId })
  assert.equal(r.tirados, 0)
})

test('10 convites errados bloqueiam por 10 minutos', () => {
  const s = servidorComDono()
  const g = s.chamar({ acao: 'convite_gerar', token: s.dono.token, papel: 'freela', dias: 7 })
  for (let i = 0; i < 10; i++) assert.equal(s.chamar({ acao: 'entrar', codigo: 'MKX-AAAA-AAAA', nome: 'X' }).erro, 'convite_invalido')
  assert.equal(s.chamar({ acao: 'entrar', codigo: g.convite.codigo, nome: 'Certo' }).erro, 'bloqueado')
  s.relogio.t += 10 * 60 * 1000 + 1
  assert.equal(s.chamar({ acao: 'entrar', codigo: g.convite.codigo, nome: 'Certo' }).ok, true)
})

test('mescla: cada campo vale o último que chegou, sem apagar os outros', () => {
  const s = servidorComDono()
  const tk = s.dono.token
  s.chamar({ acao: 'sincronizar', token: tk, desde: 0, ops: [{ t: 'itens', id: 'it0001', c: { diariaId: 'd1', nome: 'Bateria', qtd: 6 } }] })
  s.chamar({ acao: 'sincronizar', token: tk, desde: 0, ops: [{ t: 'itens', id: 'it0001', c: { 'conf.saida': { qtd: 6, por: 'Jorge' } } }] })
  s.chamar({ acao: 'sincronizar', token: tk, desde: 0, ops: [{ t: 'itens', id: 'it0001', c: { 'conf.set_1': { qtd: 5, por: 'Gabriel' } } }] })
  const r = s.chamar({ acao: 'sincronizar', token: tk, desde: 0, ops: [{ t: 'itens', id: 'it0001', c: { 'conf.set_1': { qtd: 6, por: 'Jorge' } } }] })
  const it = r.mudancas.itens[0]
  assert.equal(it.conf.saida.qtd, 6)
  assert.equal(it.conf.set_1.qtd, 6)
  assert.equal(it.conf.set_1.por, 'Jorge')
  assert.equal(it.nome, 'Bateria')
})

test('busca "só o que mudou desde a versão N" e resposta rápida quando nada mudou', () => {
  const s = servidorComDono()
  const tk = s.dono.token
  const r1 = s.chamar({ acao: 'sincronizar', token: tk, desde: 0, ops: [
    { t: 'malas', id: 'ma0001', c: { nome: 'Mala 1' } },
    { t: 'malas', id: 'ma0002', c: { nome: 'Mala 2' } }
  ] })
  assert.equal(r1.versao, 1)
  assert.equal(r1.completo, true)
  const r2 = s.chamar({ acao: 'sincronizar', token: tk, desde: 1, ops: [{ t: 'malas', id: 'ma0002', c: { nome: 'Bolsa de luz' } }] })
  assert.equal(r2.versao, 2)
  assert.deepEqual(r2.mudancas.malas.map((m) => m.nome), ['Bolsa de luz'])
  // nada mudou: sem abrir as abas
  let leituras = 0
  const lerOriginal = s.banco.ler
  s.banco.ler = (t) => { leituras++; return lerOriginal(t) }
  const r3 = s.chamar({ acao: 'sincronizar', token: tk, desde: 2, ops: [] })
  assert.deepEqual(r3.mudancas, {})
  assert.equal(r3.versao, 2)
  assert.equal(leituras, 0)
  s.banco.ler = lerOriginal
})

test('apagados somem da carga completa e chegam como aviso na carga parcial', () => {
  const s = servidorComDono()
  const tk = s.dono.token
  s.chamar({ acao: 'sincronizar', token: tk, desde: 0, ops: [{ t: 'malas', id: 'ma0001', c: { nome: 'Mala 1' } }] })
  const r = s.chamar({ acao: 'sincronizar', token: tk, desde: 1, ops: [{ t: 'malas', id: 'ma0001', c: { apagado: true } }] })
  assert.equal(r.mudancas.malas[0].apagado, true)
  const completo = s.chamar({ acao: 'sincronizar', token: tk, desde: 0, ops: [] })
  assert.equal(completo.mudancas.malas, undefined)
})

test('versão do celular maior que a do servidor = carga completa (planilha recomeçada)', () => {
  const s = servidorComDono()
  const tk = s.dono.token
  s.chamar({ acao: 'sincronizar', token: tk, desde: 0, ops: [{ t: 'malas', id: 'ma0001', c: { nome: 'Mala 1' } }] })
  const r = s.chamar({ acao: 'sincronizar', token: tk, desde: 50, ops: [] })
  assert.equal(r.completo, true)
  assert.equal(r.mudancas.malas.length, 1)
})

test('campos proibidos, reservados e grandes são recusados', () => {
  const s = servidorComDono()
  const tk = s.dono.token
  const r = s.chamar({ acao: 'sincronizar', token: tk, desde: 0, ops: [
    { t: 'malas', id: 'ma0001', c: { '__proto__.x': 1 } },
    { t: 'malas', id: 'ma0001', c: { 'a.constructor.b': 1 } },
    { t: 'malas', id: 'ma0001', c: { id: 'outro' } },
    { t: 'malas', id: 'ma0001', c: { versao: 99 } },
    { t: 'equipamentos', id: 'eq0001', c: { fotoId: 'falso' } },
    { t: 'malas', id: 'ma0001', c: { nome: 'x'.repeat(30000) } },
    { t: 'acessos', id: 'ac0001', c: { papel: 'dono' } },
    { t: 'malas', id: 'a b', c: { nome: 'x' } },
    { t: 'malas', id: 'ma0001', c: { apagado: 'sim' } },
    { t: 'malas', id: 'ma0001', c: { 'a.b.c.d.e': 1 } }
  ] })
  assert.deepEqual(r.rejeitadas.map((x) => x.motivo), [
    'campo_invalido', 'campo_invalido', 'campo_reservado', 'campo_reservado', 'campo_reservado',
    'valor_grande', 'tabela_invalida', 'id_invalido', 'valor_invalido', 'campo_invalido'
  ])
  assert.equal(({}).x, undefined)
  assert.equal(r.versao, 0)
})

test('ação desconhecida e pedido vazio', () => {
  const s = novoServidor()
  assert.equal(s.chamar({ acao: 'apagar_tudo' }).erro, 'acao_desconhecida')
  assert.equal(s.chamar({ acao: 'constructor', token: 'x' }).erro, 'acao_desconhecida')
  assert.equal(s.nucleo.nucleoTratar(null, s.banco).erro, 'pedido_invalido')
  assert.equal(s.chamar({ acao: 'ping' }).ok, true)
})

test('fotos: dono envia, equipe baixa, nada fora da lista', () => {
  const s = servidorComDono()
  const tk = s.dono.token
  s.chamar({ acao: 'sincronizar', token: tk, desde: 0, ops: [{ t: 'equipamentos', id: 'eq0001', c: { nome: 'Câmera' } }] })
  const b64 = Buffer.from('foto de teste').toString('base64')
  const e = s.chamar({ acao: 'foto_enviar', token: tk, equipId: 'eq0001', base64: b64, mime: 'image/jpeg' })
  assert.equal(e.ok, true)
  const f = entrarFreela(s)
  const sync = s.chamar({ acao: 'sincronizar', token: f.acesso.token, desde: 0 })
  assert.equal(sync.mudancas.equipamentos[0].fotoId, e.fotoId)
  const b = s.chamar({ acao: 'foto_baixar', token: f.acesso.token, fotoId: e.fotoId })
  assert.equal(b.base64, b64)
  assert.equal(s.chamar({ acao: 'foto_enviar', token: f.acesso.token, equipId: 'eq0001', base64: b64 }).erro, 'so_dono')
  assert.equal(s.chamar({ acao: 'foto_baixar', token: tk, fotoId: 'naoexiste123' }).erro, 'nao_existe')
  assert.equal(s.chamar({ acao: 'foto_enviar', token: tk, equipId: 'eq9999', base64: b64 }).erro, 'nao_existe')
  assert.equal(s.chamar({ acao: 'foto_enviar', token: tk, equipId: 'eq0001', base64: 'não é base64!' }).erro, 'foto_invalida')
  // foto nova apaga a antiga
  const e2 = s.chamar({ acao: 'foto_enviar', token: tk, equipId: 'eq0001', base64: b64 })
  assert.equal(s.chamar({ acao: 'foto_baixar', token: tk, fotoId: e.fotoId }).erro, 'nao_existe')
  assert.equal(Object.keys(s.banco.estado.fotos).length, 1)
  assert.ok(s.banco.estado.fotos[e2.fotoId])
})

test('convite_atual mostra o convite vigente pro dono reexibir o QR', () => {
  const s = servidorComDono()
  const g = s.chamar({ acao: 'convite_gerar', token: s.dono.token, papel: 'freela', dias: 30 })
  const a = s.chamar({ acao: 'convite_atual', token: s.dono.token })
  assert.equal(a.convites.length, 1)
  assert.equal(a.convites[0].codigo, g.convite.codigo)
})

test('a planilha nunca guarda o token, só o resumo', () => {
  const s = servidorComDono()
  const tudo = JSON.stringify(s.banco.estado)
  assert.equal(tudo.includes(s.dono.token), false)
  assert.equal(tudo.includes(resumo(s.dono.token)), true)
})

test('pedido malicioso com "__proto__" de verdade (vindo de JSON) é recusado', () => {
  const s = servidorComDono()
  const bruto = '{"acao":"sincronizar","token":"' + s.dono.token + '","desde":0,"ops":[{"t":"malas","id":"ma0001","c":{"__proto__":{"poluido":1}}},{"t":"malas","id":"ma0002","c":{"nome":{"__proto__":{"poluido":1}}}}]}'
  const r = s.nucleo.nucleoTratar(JSON.parse(bruto), s.banco)
  assert.equal(r.rejeitadas[0].motivo, 'campo_invalido')
  assert.equal(({}).poluido, undefined)
  assert.equal(Object.prototype.poluido, undefined)
})
