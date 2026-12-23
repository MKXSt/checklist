// Dados de EXEMPLO da prévia. Nada aqui é o equipamento real do estúdio:
// é só pra dar pra ver as telas funcionando.
import { LUGARES_PADRAO, hojeISO, somarDias, juntarKits } from '../regras.js'

const E = (id, nome, categoria, malaId, qtd = 1, tipo = 'normal') => ({ id, nome, categoria, malaId, qtd, tipo, exemplo: true })

export function dadosExemplo(agora = Date.now()) {
  const hoje = hojeISO(agora)
  const min = 60000
  const malas = [
    { id: 'ma_camera', nome: 'Mala de câmera', descricao: 'Mochila preta', exemplo: true },
    { id: 'ma_luz', nome: 'Bolsa de luz', descricao: 'Bolsa grande de lona', exemplo: true },
    { id: 'ma_audio', nome: 'Case de áudio', descricao: 'Case pequeno rígido', exemplo: true },
    { id: 'ma_producao', nome: 'Sacola de produção', descricao: 'Objetos de cena e food styling', exemplo: true }
  ]
  const equipamentos = [
    E('eq_cam1', 'Câmera principal', 'cameras', 'ma_camera'),
    E('eq_cam2', 'Câmera reserva', 'cameras', 'ma_camera'),
    E('eq_l2470', 'Lente 24-70mm', 'lentes', 'ma_camera'),
    E('eq_l50', 'Lente 50mm', 'lentes', 'ma_camera'),
    E('eq_lmacro', 'Lente macro 100mm', 'lentes', 'ma_camera'),
    E('eq_tampa', 'Tampa de lente', 'acessorios', 'ma_camera', 3),
    E('eq_bat', 'Bateria', 'energia', 'ma_camera', 6, 'bateria'),
    E('eq_carreg', 'Carregador de bateria', 'energia', 'ma_camera', 2),
    E('eq_sd1', 'Cartão SD 1', 'cartoes', 'ma_camera', 1, 'cartao'),
    E('eq_sd2', 'Cartão SD 2', 'cartoes', 'ma_camera', 1, 'cartao'),
    E('eq_sd3', 'Cartão SD 3', 'cartoes', 'ma_camera', 1, 'cartao'),
    E('eq_sd4', 'Cartão SD 4', 'cartoes', 'ma_camera', 1, 'cartao'),
    E('eq_tripe', 'Tripé de câmera', 'suportes', ''),
    E('eq_tripeluz', 'Tripé de luz', 'suportes', '', 2),
    E('eq_led', 'Luz LED de painel', 'luz', 'ma_luz', 2),
    E('eq_softbox', 'Softbox', 'luz', 'ma_luz'),
    E('eq_rebatedor', 'Rebatedor 5 em 1', 'luz', 'ma_luz'),
    E('eq_ext', 'Extensão elétrica', 'energia', 'ma_luz', 2),
    E('eq_lapela', 'Microfone de lapela', 'audio', 'ma_audio'),
    E('eq_gravador', 'Gravador de áudio', 'audio', 'ma_audio'),
    E('eq_fundo', 'Fundo de madeira', 'producao', 'ma_producao'),
    E('eq_borrifador', 'Borrifador', 'producao', 'ma_producao'),
    E('eq_pincas', 'Pinças de food styling', 'producao', 'ma_producao'),
    E('eq_gaffer', 'Fita gaffer', 'acessorios', 'ma_producao')
  ]
  equipamentos.find((e) => e.id === 'eq_rebatedor').emprestimo = { para: 'Estúdio vizinho (exemplo)', ate: somarDias(hoje, -1), desde: somarDias(hoje, -5) }

  const k = (equipId, qtd = 1) => ({ equipId, qtd })
  const kits = [
    {
      id: 'kit_foto',
      nome: 'Gastronomia – foto',
      exemplo: true,
      itens: [k('eq_cam1'), k('eq_l2470'), k('eq_l50'), k('eq_lmacro'), k('eq_tampa', 3), k('eq_bat', 4), k('eq_carreg'), k('eq_sd1'), k('eq_sd2'),
        k('eq_tripe'), k('eq_tripeluz', 2), k('eq_led', 2), k('eq_softbox'), k('eq_ext', 2), k('eq_fundo'), k('eq_borrifador'), k('eq_pincas'), k('eq_gaffer')]
    },
    {
      id: 'kit_video',
      nome: 'Gastronomia – vídeo',
      exemplo: true,
      itens: [k('eq_cam1'), k('eq_cam2'), k('eq_l2470'), k('eq_bat', 6), k('eq_carreg', 2), k('eq_sd1'), k('eq_sd2'), k('eq_sd3'), k('eq_sd4'),
        k('eq_tripe'), k('eq_tripeluz', 2), k('eq_led', 2), k('eq_lapela'), k('eq_gravador'), k('eq_ext', 2), k('eq_gaffer')]
    }
  ]
  const porId = new Map(equipamentos.map((e) => [e.id, e]))

  const itens = []
  const montar = (diariaId, kitIds, extra = []) => {
    const mapa = juntarKits(kits.filter((x) => kitIds.includes(x.id)), porId)
    for (const [equipId, qtd] of mapa) {
      const e = porId.get(equipId)
      itens.push({ id: `${diariaId}_${equipId}`, diariaId, equipId, nome: e.nome, categoria: e.categoria, malaId: e.malaId, tipo: e.tipo, qtd, conf: {}, exemplo: true })
    }
    for (const x of extra) itens.push({ ...x, diariaId, conf: {}, exemplo: true })
  }
  const conferir = (diariaId, etapa, por, em, filtro = () => true, qtdFn = (it) => it.qtd) => {
    for (const it of itens) if (it.diariaId === diariaId && filtro(it)) it.conf[etapa] = { qtd: qtdFn(it), por, em }
  }

  // 1. hoje: saída feita, set no meio
  const d1 = 'di_hoje'
  montar(d1, ['kit_foto'], [
    { id: 'di_hoje_hmi', equipId: null, nome: 'Luz HMI alugada', categoria: 'luz', malaId: '', tipo: 'normal', qtd: 1, deFora: { de: 'Locadora Exemplo', devolverAte: somarDias(hoje, 2), devolvido: null } }
  ])
  conferir(d1, 'saida', 'Gabriel', agora - 150 * min)
  let n = 0
  conferir(d1, 'set_1', 'Gabriel', agora - 6 * min, (it) => !['eq_tampa', 'eq_ext', 'eq_pincas', 'eq_tripeluz'].includes(it.equipId) && n++ < 12)
  conferir(d1, 'set_1', 'Gabriel', agora - 4 * min, (it) => it.equipId === 'eq_tampa', () => 2)

  // 2. amanhã: nada conferido ainda
  const d2 = 'di_amanha'
  montar(d2, ['kit_video'])

  // 3. três dias atrás: volta feita, pós pendente, um tripé de luz ficou no local
  const d3 = 'di_passada'
  montar(d3, ['kit_foto'])
  conferir(d3, 'saida', 'Jorge', agora - 3 * 1440 * min)
  conferir(d3, 'set_1', 'Jorge', agora - 3 * 1440 * min + 300 * min, (it) => it.equipId !== 'eq_tripeluz')
  conferir(d3, 'volta', 'Jorge', agora - 3 * 1440 * min + 360 * min, (it) => it.equipId !== 'eq_tripeluz')
  const tripe = itens.find((it) => it.id === 'di_passada_eq_tripeluz')
  tripe.conf.set_1 = { qtd: 1, por: 'Jorge', em: agora - 3 * 1440 * min + 300 * min }
  tripe.ocorrencia = { tipo: 'ficou_local', texto: '1 dos 2 tripés ficou atrás do balcão', etapa: 'set_1', por: 'Jorge', em: agora - 3 * 1440 * min + 305 * min, resolvida: null }
  for (const it of itens) if (it.diariaId === d3 && it.tipo === 'bateria') it.pos = { carregado: { por: 'Jorge', em: agora - 2 * 1440 * min } }
  itens.find((it) => it.id === 'di_passada_eq_sd1').pos = { descarregado: { por: 'Jorge', em: agora - 2 * 1440 * min } }

  // 4. dez dias atrás: concluída sem problema (pro histórico)
  const d4 = 'di_antiga'
  montar(d4, ['kit_foto'])
  for (const e of ['saida', 'set_1', 'volta']) conferir(d4, e, 'Gabriel', agora - 10 * 1440 * min)
  for (const it of itens) if (it.diariaId === d4 && (it.tipo === 'cartao' || it.tipo === 'bateria')) it.pos = { carregado: { por: 'Gabriel', em: 1 }, descarregado: { por: 'Gabriel', em: 1 }, backup: { por: 'Gabriel', em: 1 } }

  const ag = (dias, minutos = 0) => agora + dias * 1440 * min + minutos * min
  const diarias = [
    { id: d1, cliente: 'Restaurante Exemplo', data: hoje, hora: '14:00', locais: [{ id: 'l1', nome: 'Rua Exemplo, 123 – Centro' }], kits: ['kit_foto'], status: 'aberta', encerradas: { saida: { por: 'Gabriel', em: agora - 140 * min } }, varreduras: {}, criadaPor: 'Jorge', criadaEm: ag(-1), exemplo: true },
    { id: d2, cliente: 'Café Exemplo', data: somarDias(hoje, 1), hora: '09:00', locais: [{ id: 'l1', nome: 'Av. Exemplo, 500' }], kits: ['kit_video'], status: 'aberta', encerradas: {}, varreduras: {}, criadaPor: 'Jorge', criadaEm: ag(-1), exemplo: true },
    { id: d3, cliente: 'Bistrô Exemplo', data: somarDias(hoje, -3), hora: '10:00', locais: [{ id: 'l1', nome: 'Rua das Flores, 45 (exemplo)' }], kits: ['kit_foto'], status: 'aberta', encerradas: { saida: { por: 'Jorge', em: ag(-3) }, set_1: { por: 'Jorge', em: ag(-3, 310) }, volta: { por: 'Jorge', em: ag(-3, 365) } }, varreduras: { set_1: { lugares: Object.fromEntries(LUGARES_PADRAO.map((l) => [l.id, { por: 'Jorge', em: ag(-3, 308) }])), concluida: { por: 'Jorge', em: ag(-3, 309) } } }, criadaPor: 'Jorge', criadaEm: ag(-4), exemplo: true },
    { id: d4, cliente: 'Padaria Exemplo', data: somarDias(hoje, -10), hora: '08:00', locais: [{ id: 'l1', nome: 'Praça Exemplo, 10' }], kits: ['kit_foto'], status: 'concluida', concluida: { por: 'Gabriel', em: ag(-9) }, encerradas: { saida: { por: 'Gabriel', em: ag(-10) }, set_1: { por: 'Gabriel', em: ag(-10, 200) }, volta: { por: 'Gabriel', em: ag(-10, 260) }, pos: { por: 'Gabriel', em: ag(-9) } }, varreduras: {}, criadaPor: 'Gabriel', criadaEm: ag(-11), exemplo: true }
  ]

  const config = [{ id: 'varredura', lugares: LUGARES_PADRAO }]
  return { equipamentos, malas, kits, diarias, itens, config }
}
