// Testes das regras do app (app/src/regras.js). Rodar: node --test testes/
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as R from '../app/src/regras.js'

const diaria = (extra = {}) => ({ id: 'd1', cliente: 'Restaurante', locais: [{ id: 'l1', nome: 'Rua A' }], ...extra })

test('etapas: saída, set, volta e pós; com 2 locais vira Set 1 e Set 2', () => {
  assert.deepEqual(R.etapasDa(diaria()).map((e) => e.nome), ['Saída', 'Set', 'Volta', 'Pós'])
  const d2 = diaria({ locais: [{ id: 'a', nome: 'A' }, { id: 'b', nome: 'B' }] })
  assert.deepEqual(R.etapasDa(d2).map((e) => e.id), ['saida', 'set_1', 'set_2', 'volta', 'pos'])
  assert.deepEqual(R.etapasDa({}).map((e) => e.id), ['saida', 'set_1', 'volta', 'pos'])
})

test('etapa atual anda conforme as etapas são encerradas', () => {
  assert.equal(R.etapaAtual(diaria()).id, 'saida')
  assert.equal(R.etapaAtual(diaria({ encerradas: { saida: { por: 'J' } } })).id, 'set_1')
  assert.equal(R.etapaAtual(diaria({ encerradas: { saida: 1, set_1: 1, volta: 1 } })).id, 'pos')
})

test('estado do item: ok, parcial, pendente, ocorrência e fora', () => {
  const et = R.etapasDa(diaria())
  assert.equal(R.estadoItem({ qtd: 6, conf: { saida: { qtd: 6 } } }, 'saida', et), 'ok')
  assert.equal(R.estadoItem({ qtd: 6, conf: { saida: { qtd: 4 } } }, 'saida', et), 'parcial')
  assert.equal(R.estadoItem({ qtd: 1 }, 'saida', et), 'pendente')
  const ficou = { qtd: 1, ocorrencia: { tipo: 'ficou_local', etapa: 'set_1' } }
  assert.equal(R.estadoItem(ficou, 'set_1', et), 'ocorrencia')
  assert.equal(R.estadoItem(ficou, 'volta', et), 'fora')
  const quebrou = { qtd: 1, ocorrencia: { tipo: 'quebrou', etapa: 'set_1' } }
  assert.equal(R.estadoItem(quebrou, 'volta', et), 'pendente') // quebrado ainda tem que voltar
})

test('resumo da etapa conta o que falta', () => {
  const et = R.etapasDa(diaria())
  const itens = [
    { id: 'a', qtd: 1, conf: { set_1: { qtd: 1 } } },
    { id: 'b', qtd: 2, conf: { set_1: { qtd: 1 } } },
    { id: 'c', qtd: 1 },
    { id: 'd', qtd: 1, ocorrencia: { tipo: 'nao_levou', etapa: 'saida' } }
  ]
  const r = R.resumoEtapa(itens, 'set_1', et)
  assert.equal(r.total, 3)
  assert.equal(r.prontos, 1)
  assert.deepEqual(r.faltando.map((i) => i.id), ['b', 'c'])
})

test('sumiu no caminho: conferido no último set e não na volta', () => {
  const et = R.etapasDa(diaria())
  assert.equal(R.sumiuNoCaminho({ conf: { set_1: { qtd: 1 } } }, et), true)
  assert.equal(R.sumiuNoCaminho({ conf: { saida: { qtd: 1 } } }, et), false)
})

test('pós-diária: cartões sem backup travam a conclusão', () => {
  const d = diaria({ encerradas: { saida: 1, set_1: 1, volta: 1 } })
  const itens = [
    { id: 'c1', tipo: 'cartao', qtd: 1, pos: { descarregado: {}, backup: {} } },
    { id: 'c2', tipo: 'cartao', qtd: 1 },
    { id: 'c3', tipo: 'cartao', qtd: 1, ocorrencia: { tipo: 'nao_levou', etapa: 'saida' } },
    { id: 'b1', tipo: 'bateria', qtd: 4 }
  ]
  const r = R.podeConcluir(d, itens)
  assert.equal(r.ok, false)
  assert.deepEqual(r.semBackup.map((i) => i.id), ['c2'])
  itens[1].pos = { backup: { por: 'J' } }
  assert.equal(R.podeConcluir(d, itens).ok, true)
  assert.equal(R.podeConcluir(diaria(), itens).ok, false) // etapas abertas
})

test('pendências gerais: buscar, cartões, devolver e receber', () => {
  const hoje = '2026-12-22'
  const diarias = [diaria({ id: 'd1', encerradas: { saida: 1, set_1: 1 } }), diaria({ id: 'd2', status: 'concluida' })]
  const itens = [
    { id: 'i1', diariaId: 'd1', nome: 'Tripé', ocorrencia: { tipo: 'ficou_local', etapa: 'set_1' } },
    { id: 'i2', diariaId: 'd1', nome: 'Cartão 1', tipo: 'cartao' },
    { id: 'i3', diariaId: 'd1', nome: 'HMI', deFora: { de: 'Locadora', devolverAte: '2026-12-24' } },
    { id: 'i4', diariaId: 'd2', nome: 'Cartão 2', tipo: 'cartao' },
    { id: 'i5', diariaId: 'd1', nome: 'Tripé 2', ocorrencia: { tipo: 'ficou_local', etapa: 'set_1', resolvida: { por: 'J' } } }
  ]
  const equipamentos = [{ id: 'e1', nome: 'Rebatedor', emprestimo: { para: 'Fulano', ate: '2026-12-21' } }]
  const p = R.pendenciasGerais({ diarias, itens, equipamentos, hoje })
  assert.deepEqual(p.buscar.map((x) => x.item.id), ['i1'])
  assert.deepEqual(p.cartoes.map((x) => x.item.id), ['i2'])
  assert.equal(p.devolver[0].situacao.tipo, 'logo')
  assert.equal(p.receber[0].situacao.tipo, 'vencida')
  assert.equal(R.textoSituacao(p.receber[0].situacao), 'venceu ontem')
})

test('juntar kits: item repetido fica com a maior quantidade', () => {
  const equips = new Map([['a', { id: 'a', nome: 'Bateria', qtd: 4 }], ['b', { id: 'b', nome: 'Tripé', qtd: 1 }]])
  const m = R.juntarKits([{ itens: [{ equipId: 'a', qtd: 2 }, { equipId: 'b', qtd: 1 }] }, { itens: [{ equipId: 'a', qtd: 3 }, { equipId: 'x', qtd: 1 }] }], equips)
  assert.deepEqual([...m.entries()], [['a', 3], ['b', 1]])
  m.set('b', 2)
  equips.get('a').emprestimo = { para: 'Fulano', ate: '2026-12-30' }
  const avisos = R.avisosDaLista(m, equips, '2026-12-22')
  assert.deepEqual(avisos.map((a) => a.tipo).sort(), ['emprestado', 'quantidade'])
})

test('adicionar vários: entende x4, 4x, (4) e não confunde nome com número', () => {
  const r = R.interpretarLista('Bateria x4\nCabo HDMI 2x\n3x Tampa de lente\nExtensão (2)\nLuz LED 1x1\nLente 24-70mm\n\n   \nTripé - x2\nCartão SD × 3')
  assert.deepEqual(r, [
    { nome: 'Bateria', qtd: 4 },
    { nome: 'Cabo HDMI', qtd: 2 },
    { nome: 'Tampa de lente', qtd: 3 },
    { nome: 'Extensão', qtd: 2 },
    { nome: 'Luz LED 1x1', qtd: 1 },
    { nome: 'Lente 24-70mm', qtd: 1 },
    { nome: 'Tripé', qtd: 2 },
    { nome: 'Cartão SD', qtd: 3 }
  ])
})

test('cartões viram itens numerados', () => {
  assert.deepEqual(R.expandirCartoes([{ nome: 'Cartão SD', qtd: 3 }], 'cartao').map((x) => x.nome), ['Cartão SD 1', 'Cartão SD 2', 'Cartão SD 3'])
  assert.deepEqual(R.expandirCartoes([{ nome: 'Bateria', qtd: 3 }], 'bateria'), [{ nome: 'Bateria', qtd: 3 }])
})

test('datas', () => {
  assert.equal(R.somarDias('2026-12-31', 1), '2027-01-01')
  assert.equal(R.diasEntre('2026-12-22', '2026-12-25'), 3)
  assert.equal(R.formatarData('2026-12-22'), '22/12')
  assert.equal(R.formatarData('2026-12-22', { semana: true }), 'ter, 22/12')
  assert.equal(R.nomeDoDia('2026-12-23', '2026-12-22'), 'Amanhã')
  assert.equal(R.tempoRelativo(1000, 1000 + 5 * 60000), 'há 5 min')
})

test('links da agenda e do WhatsApp', () => {
  const a = R.linkAgenda({ titulo: 'Devolver HMI', data: '2026-12-24', detalhes: 'Locadora' })
  assert.match(a, /dates=20261224%2F20261225/)
  assert.match(a, /text=Devolver\+HMI/)
  assert.equal(R.linkWhatsApp('Oi! Tripé?'), 'https://wa.me/?text=Oi!%20Trip%C3%A9%3F')
})
