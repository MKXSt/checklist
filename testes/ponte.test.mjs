// Testes da ponte completa (Codigo.gs + Nucleo.gs) numa planilha de mentira.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { criarPonteFalsa } from './gas-falso.mjs'
import { textoJunto } from '../ferramentas/juntar_ponte.mjs'

const ABAS_DADOS = ['Equipamentos', 'Malas', 'Kits', 'Diárias', 'Itens das diárias', 'Ajustes do app', 'Convites', 'Acessos', 'Fotos']

function codigoPrimeiro(p) {
  return p.ss.getSheetByName('Primeiro acesso').celula(3, 2)
}

function comDono() {
  const p = criarPonteFalsa()
  const r = p.chamar({ acao: 'entrar', codigo: codigoPrimeiro(p), nome: 'Jorge' })
  assert.equal(r.ok, true, JSON.stringify(r))
  return { ...p, token: r.token }
}

function comFreela(p) {
  const g = p.chamar({ acao: 'convite_gerar', token: p.token, papel: 'freela', dias: 7 })
  assert.equal(g.ok, true)
  const r = p.chamar({ acao: 'entrar', codigo: g.convite.codigo, nome: 'Freela Teste' })
  assert.equal(r.ok, true)
  return r.token
}

const sync = (p, token, ops = [], desde = 0) => p.chamar({ acao: 'sincronizar', token, desde, ops })

function cadastroBasico(p) {
  const r = sync(p, p.token, [
    { t: 'malas', id: 'ma_1', c: { nome: 'Mala de câmera' } },
    { t: 'equipamentos', id: 'eq_1', c: { nome: 'Câmera principal', categoria: 'cameras', qtd: 1, tipo: 'normal', malaId: 'ma_1' } },
    { t: 'diarias', id: 'di_1', c: { cliente: 'Restaurante Teste', data: '2026-12-24', hora: '14:00', locais: [{ id: 'l1', nome: 'Rua Teste, 1' }], status: 'aberta' } },
    { t: 'itens', id: 'it_1', c: { diariaId: 'di_1', equipId: 'eq_1', nome: 'Câmera principal', qtd: 1, conf: {} } }
  ])
  assert.equal(r.ok, true, JSON.stringify(r))
  assert.deepEqual(r.rejeitadas, [])
  return r
}

test('configurar cria as abas protegidas, tira a Página1 e gera o 1º convite', () => {
  const p = criarPonteFalsa()
  for (const nome of ABAS_DADOS) {
    const aba = p.ss.getSheetByName(nome)
    assert.ok(aba, 'falta a aba ' + nome)
    assert.equal(aba.getProtections().length, 1)
    assert.equal(aba.getProtections()[0].soAviso, true)
    assert.equal(aba.celula(1, 1), 'id')
  }
  assert.equal(p.ss.getSheetByName('Página1'), null)
  assert.match(codigoPrimeiro(p), /^MKX-[A-Z0-9]{4}-[A-Z0-9]{4}$/)
  const link = p.ss.getSheetByName('Primeiro acesso').celula(4, 2)
  assert.equal(link, 'https://mkxst.github.io/checklist/#/convite/' + codigoPrimeiro(p))
  assert.equal(p.ss.ativa().nome, 'Primeiro acesso')
  assert.equal(p.ss.getSheetByName('Primeiro acesso').celula(1, 1), 'Primeiro acesso de produtor')
  assert.equal(typeof p.g.novoConviteDeProdutor, 'function')
})

test('rodar configurar de novo não duplica nada e troca o convite de dono', () => {
  const p = criarPonteFalsa()
  const antigo = codigoPrimeiro(p)
  p.g.configurar()
  const novo = codigoPrimeiro(p)
  assert.notEqual(novo, antigo)
  assert.equal(p.ss.getSheets().length, ABAS_DADOS.length + 1)
  assert.equal(p.ss.getSheetByName('Convites').getProtections().length, 1)
  assert.equal(p.chamar({ acao: 'entrar', codigo: antigo, nome: 'Jorge' }).erro, 'convite_invalido')
  assert.equal(p.chamar({ acao: 'entrar', codigo: novo, nome: 'Jorge' }).ok, true)
})

test('convite de dono vale uma vez só', () => {
  const p = criarPonteFalsa()
  const c = codigoPrimeiro(p)
  assert.equal(p.chamar({ acao: 'entrar', codigo: c, nome: 'Jorge' }).ok, true)
  assert.equal(p.chamar({ acao: 'entrar', codigo: c, nome: 'Outro' }).erro, 'convite_invalido')
})

test('dono cadastra, a planilha fica legível e o freelancer recebe tudo', () => {
  const p = comDono()
  cadastroBasico(p)
  const eq = p.ss.getSheetByName('Equipamentos')
  assert.equal(eq.celula(2, 1), 'eq_1')
  assert.equal(eq.celula(2, 4), 'Câmera principal')
  assert.equal(eq.celula(2, 5), 'cameras')
  assert.ok(String(eq.celula(2, 10)).startsWith('~{'), 'dados começam com a marca')
  const di = p.ss.getSheetByName('Diárias')
  assert.equal(di.celula(2, 5), '24/12/2026')
  assert.equal(di.celula(2, 7), 'Rua Teste, 1')

  const freela = comFreela(p)
  const r = sync(p, freela)
  assert.equal(r.ok, true)
  assert.equal(r.completo, true)
  assert.equal(r.mudancas.equipamentos[0].nome, 'Câmera principal')
  assert.equal(r.mudancas.itens[0].diariaId, 'di_1')
  const acessos = p.ss.getSheetByName('Acessos')
  assert.equal(acessos.celula(3, 4), 'Freela Teste')
  assert.equal(acessos.celula(2, 5), 'produtor')
  assert.equal(acessos.celula(3, 5), 'freelancer')
  assert.ok(!JSON.stringify(acessos.dados).includes(freela), 'o token nunca vai pra planilha')
})

test('freelancer só marca o que pode', () => {
  const p = comDono()
  cadastroBasico(p)
  const freela = comFreela(p)
  const r = sync(p, freela, [
    { t: 'equipamentos', id: 'eq_1', c: { nome: 'Trocado' } },
    { t: 'itens', id: 'it_1', c: { 'conf.saida': { qtd: 1, por: 'Freela Teste', em: 1 } } }
  ])
  assert.equal(r.ok, true)
  assert.deepEqual(r.rejeitadas, [{ i: 0, motivo: 'sem_permissao' }])
  const dono = sync(p, p.token)
  assert.equal(dono.mudancas.equipamentos[0].nome, 'Câmera principal')
  assert.equal(dono.mudancas.itens[0].conf.saida.por, 'Freela Teste')
  assert.equal(p.chamar({ acao: 'convite_gerar', token: freela, papel: 'freela', dias: 7 }).erro, 'so_dono')
})

test('linha grande vai em várias células, volta igual e encolhe sem deixar sobra', () => {
  const p = comDono()
  cadastroBasico(p)
  const grande = {}
  for (const k of ['a', 'b', 'c', 'd', 'e']) grande['nota_' + k] = k.repeat(19000) + 'ção 😀'
  const r = sync(p, p.token, [{ t: 'itens', id: 'it_1', c: grande }])
  assert.equal(r.ok, true, JSON.stringify(r))
  const aba = p.ss.getSheetByName('Itens das diárias')
  const pedacosDados = () => aba.dados[1].slice(7).filter((v) => v !== '').length // dados começam na 8ª coluna
  assert.ok(pedacosDados() >= 3, 'os dados ocupam 3 ou mais células: ' + pedacosDados())
  for (const v of aba.dados[1]) assert.ok(String(v).length <= 50000)

  const volta = sync(p, comFreela(p))
  assert.equal(volta.mudancas.itens[0].nota_c, grande.nota_c)

  const nulos = Object.fromEntries(Object.keys(grande).map((k) => [k, null]))
  assert.equal(sync(p, p.token, [{ t: 'itens', id: 'it_1', c: nulos }]).ok, true)
  assert.equal(pedacosDados(), 1, 'sobrou pedaço antigo na linha')
  const depois = sync(p, p.token)
  assert.equal(depois.mudancas.itens[0].nota_a, null)
})

test('emoji na divisa entre células não quebra', () => {
  const p = criarPonteFalsa()
  const texto = 'a'.repeat(44999) + '😀' + 'b'.repeat(10)
  const pedacos = p.g.partir(texto)
  assert.equal(pedacos.length, 2)
  for (const x of pedacos) {
    const ultimo = x.charCodeAt(x.length - 1)
    assert.ok(!(ultimo >= 0xd800 && ultimo <= 0xdbff), 'pedaço terminou no meio do emoji')
  }
  assert.equal(p.g.juntar(pedacos, 0, 'teste').texto, texto)
})

test('foto grande vai em pedaços, volta igual e a troca apaga a antiga', () => {
  const p = comDono()
  cadastroBasico(p)
  const base64 = createHash('sha512').update('x').digest('base64').replace(/=+$/, '').repeat(2400).slice(0, 200000)
  const r1 = p.chamar({ acao: 'foto_enviar', token: p.token, equipId: 'eq_1', base64, mime: 'image/jpeg' })
  assert.equal(r1.ok, true, JSON.stringify(r1))
  const fotos = p.ss.getSheetByName('Fotos')
  assert.equal(fotos.getLastRow(), 2)
  assert.ok(fotos.dados[1].filter((v) => v !== '').length >= 4 + 5)

  const freela = comFreela(p)
  const b1 = p.chamar({ acao: 'foto_baixar', token: freela, fotoId: r1.fotoId })
  assert.equal(b1.ok, true)
  assert.equal(b1.base64, base64)

  const r2 = p.chamar({ acao: 'foto_enviar', token: p.token, equipId: 'eq_1', base64: 'QUJD', mime: 'image/jpeg' })
  assert.equal(r2.ok, true)
  assert.equal(fotos.getLastRow(), 2, 'a foto antiga tinha que sair')
  assert.equal(p.chamar({ acao: 'foto_baixar', token: freela, fotoId: r1.fotoId }).erro, 'nao_existe')
  assert.equal(p.chamar({ acao: 'foto_baixar', token: freela, fotoId: r2.fotoId }).base64, 'QUJD')
  assert.equal(p.chamar({ acao: 'foto_enviar', token: freela, equipId: 'eq_1', base64: 'QUJD' }).erro, 'so_dono')
})

test('texto que começa com = nunca vira fórmula', () => {
  const p = comDono()
  const r = sync(p, p.token, [
    { t: 'diarias', id: 'di_x', c: { cliente: '=IMPORTXML("http://exemplo.com";"//a")', data: '2026-12-24', locais: [{ id: 'l1', nome: '+55 11 0000' }] } },
    { t: 'malas', id: 'ma_x', c: { nome: '-mala', descricao: '@alguem' } }
  ])
  assert.equal(r.ok, true, JSON.stringify(r))
  const di = p.ss.getSheetByName('Diárias')
  assert.equal(di.celula(2, 4), '\'=IMPORTXML("http://exemplo.com";"//a")')
  assert.equal(di.celula(2, 7), "'+55 11 0000")
  assert.equal(sync(p, p.token).mudancas.diarias[0].cliente, '=IMPORTXML("http://exemplo.com";"//a")')
})

test('linha estragada à mão: avisa planilha_com_erro e não grava nada', () => {
  const p = comDono()
  cadastroBasico(p)
  const eq = p.ss.getSheetByName('Equipamentos')
  eq.dados[1][9] = '~{"id":"eq_1","nome":"quebr'
  const antes = JSON.stringify(p.abas.map((a) => a.dados))
  const r = sync(p, p.token, [{ t: 'equipamentos', id: 'eq_2', c: { nome: 'Outro' } }])
  assert.equal(r.ok, false)
  assert.equal(r.erro, 'planilha_com_erro')
  assert.equal(r.detalhe, undefined, 'o detalhe não vai pro celular')
  assert.equal(JSON.stringify(p.abas.map((a) => a.dados)), antes)
})

test('sem novidade: responde sem abrir as abas', () => {
  const p = comDono()
  const r = cadastroBasico(p)
  sync(p, p.token, [], r.versao)
  const antes = p.leituras()
  const r2 = sync(p, p.token, [], r.versao)
  assert.equal(r2.ok, true)
  assert.deepEqual(r2.mudancas, {})
  assert.equal(p.leituras(), antes)
})

test('planilha sem configurar e pedidos estranhos', () => {
  const crua = criarPonteFalsa({ semConfigurar: true })
  assert.equal(crua.chamar({ acao: 'entrar', codigo: 'MKX-AAAA-BBBB', nome: 'X' }).erro, 'planilha_sem_configurar')
  const p = criarPonteFalsa()
  assert.equal(p.chamar('isso não é json').erro, 'pedido_invalido')
  assert.equal(p.chamar({ acao: 'apagar_tudo' }).erro, 'acao_desconhecida')
  assert.equal(p.chamar({ acao: 'sincronizar', token: 'x'.repeat(40) }).erro, 'sem_acesso')
  assert.equal(p.chamar({ acao: 'ping' }).ok, true)
  assert.match(p.g.doGet().getContent(), /funcionando/)
})

test('resumo e números aleatórios batem com o padrão', () => {
  const p = criarPonteFalsa()
  assert.equal(p.g.resumoSha256('abc'), createHash('sha256').update('abc').digest('hex'))
  const h = p.g.aleatorioHex(48)
  assert.match(h, /^[0-9a-f]{48}$/)
  assert.notEqual(p.g.aleatorioHex(48), h)
})

test('o arquivo pra colar na planilha está em dia', () => {
  const colar = readFileSync(new URL('../planilha/colar-na-planilha.gs', import.meta.url), 'utf8')
  assert.equal(colar, textoJunto(), 'rode: node ferramentas/juntar_ponte.mjs')
  assert.ok(colar.startsWith('/**\n * @OnlyCurrentDoc'))
})
