// Ajudantes dos testes: carregam o Nucleo.gs de verdade com um banco em memória.
import { readFileSync } from 'node:fs'
import { randomBytes, createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { carregarNucleo, criarBancoMemoria } from '../app/src/previa/banco-memoria.js'

const aqui = dirname(fileURLToPath(import.meta.url))
export const CODIGO_NUCLEO = readFileSync(join(aqui, '..', 'planilha', 'Nucleo.gs'), 'utf8')

export const aleatorioHex = (n) => randomBytes(Math.ceil(n / 2)).toString('hex').slice(0, n)
export const resumo = (s) => createHash('sha256').update(String(s)).digest('hex')

// Cria um "servidor" novo, com relógio controlável.
export function novoServidor(inicio = Date.UTC(2026, 11, 22, 15, 0, 0)) {
  const relogio = { t: inicio }
  const nucleo = carregarNucleo(CODIGO_NUCLEO)
  const banco = criarBancoMemoria({ agora: () => relogio.t, aleatorioHex, resumo })
  const chamar = (pedido) => JSON.parse(JSON.stringify(nucleo.nucleoTratar(JSON.parse(JSON.stringify(pedido)), banco)))
  return { nucleo, banco, relogio, chamar }
}

// Servidor já com um dono dentro (o "Jorge").
export function servidorComDono(nome = 'Jorge') {
  const s = novoServidor()
  const convite = s.nucleo.nucleoConviteInicial(s.banco)
  const r = s.chamar({ acao: 'entrar', codigo: convite.codigo, nome })
  if (!r.ok) throw new Error('não entrou: ' + JSON.stringify(r))
  return { ...s, dono: r }
}

export function entrarFreela(s, dias = 7, nome = 'Freela Teste') {
  const g = s.chamar({ acao: 'convite_gerar', token: s.dono.token, papel: 'freela', dias })
  const r = s.chamar({ acao: 'entrar', codigo: g.convite.codigo, nome })
  if (!r.ok) throw new Error('freela não entrou: ' + JSON.stringify(r))
  return { convite: g.convite, acesso: r }
}
