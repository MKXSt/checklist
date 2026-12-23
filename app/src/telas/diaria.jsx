// A diária: etapas (Saída, Set, Volta, Pós), conferência item por item,
// varredura do local, tela vermelha do que falta, ocorrências e pós-diária.
import { useEffect, useState } from 'preact/hooks'
import {
  BatteryCharging, CalendarDays, CalendarPlus, Check, CircleCheck, EllipsisVertical, MapPin, MemoryStick, PackageX, Pencil, RotateCcw,
  SearchCheck, Trash2, TriangleAlert, Undo2
} from 'lucide-preact'
import { ehDono, fotoDe, itensDa, linha, linhaMesmoApagada, marcarDiariaAberta, mudar, pegarSessao, useLoja } from '../loja.js'
import {
  CATEGORIAS, CATEGORIA_POR_ID, LUGARES_PADRAO, OCORRENCIAS, OCORRENCIA_POR_ID, estadoItem, etapaAtual, etapaEncerrada, etapasDa, formatarData,
  formatarHora, hojeISO, linkAgenda, nomeDoDia, pendenciasPos, plural, podeConcluir, porNome, qtdConferida, resumoEtapa, situacaoData,
  sumiuNoCaminho, textoSituacao
} from '../regras.js'
import { Cabecalho, Campo, Contador, Cta, Exemplo, Folha, Miniatura, Pilula, Regua, Vazio, confirmar, ir, substituir, toast, useTelaAcesa, vibrar } from '../ui.jsx'
import { ICONE_ETAPA } from './diarias.jsx'

const ORDEM_CATEGORIA = Object.fromEntries(CATEGORIAS.map((c, i) => [c.id, i]))
const qtdDe = (it) => Math.max(1, Number(it.qtd) || 1)
const carimbo = () => ({ por: (pegarSessao() || {}).nome || '', em: Date.now() })
const pronto = (est) => est === 'ok' || est === 'ocorrencia'

function nomeEtapaComArtigo(etapa) {
  if (etapa.tipo === 'saida') return 'a saída'
  if (etapa.tipo === 'volta') return 'a volta'
  return 'o ' + etapa.nome.toLowerCase()
}

function tituloRegua(etapa) {
  if (etapa.tipo === 'saida') return 'Conferidos na saída'
  if (etapa.tipo === 'volta') return 'Conferidos na volta'
  return 'Conferidos no ' + etapa.nome.toLowerCase()
}

export function Diaria({ id, etapaId, mala, item }) {
  useLoja()
  const d = linha('diarias', id)
  const [menu, setMenu] = useState(false)
  useEffect(() => {
    marcarDiariaAberta(true)
    localStorage.setItem('ultimaDiaria', id)
    return () => marcarDiariaAberta(false)
  }, [id])
  const etapas = d ? etapasDa(d) : []
  const etapa = d ? etapas.find((e) => e.id === etapaId) || etapaAtual(d) : null
  useTelaAcesa(!!etapa && etapa.tipo !== 'pos' && (!d || d.status !== 'concluida'))

  if (!d) {
    return (
      <>
        <Cabecalho titulo="Diária" pai="#/" />
        <div class="conteudo">
          <Vazio icone={<CalendarDays size={28} />} titulo="Diária não encontrada" texto="Ela pode ter sido apagada, ou os dados ainda estão chegando." />
        </div>
      </>
    )
  }

  const itens = itensDa(id)
  const dono = ehDono()
  return (
    <>
      <Cabecalho
        titulo={d.cliente}
        pai="#/"
        direita={
          dono ? (
            <button type="button" class="redondo pressiona" onClick={() => setMenu(true)} aria-label="Mais opções da diária">
              <EllipsisVertical size={22} />
            </button>
          ) : null
        }
      />
      <div class="conteudo">
        <InfoDiaria d={d} />
        <AbasEtapas d={d} etapas={etapas} ativa={etapa.id} />
        {etapa.tipo === 'pos' ? (
          <Pos d={d} itens={itens} etapas={etapas} />
        ) : (
          <Conferencia key={etapa.id} d={d} etapa={etapa} etapas={etapas} itens={itens} malaInicial={mala} itemInicial={item} />
        )}
      </div>
      <MenuDiaria d={d} aberta={menu} aoFechar={() => setMenu(false)} />
    </>
  )
}

function InfoDiaria({ d }) {
  const hoje = hojeISO()
  const dia = nomeDoDia(d.data, hoje)
  const data = ['Hoje', 'Amanhã', 'Ontem'].includes(dia) ? `${dia} · ${formatarData(d.data, { semana: true })}` : dia
  const locais = (d.locais || []).filter((l) => l.nome)
  return (
    <div class="card info-diaria">
      <div class="diaria-topo">
        <span class="ladrilho">
          <CalendarDays size={24} />
        </span>
        <div class="cresce">
          <div class="diaria-sub">
            {data}
            {d.hora ? ' · ' + d.hora : ''}
            <Exemplo de={d} />
          </div>
          {locais.length ? (
            locais.map((l) => (
              <div class="info-local" key={l.id}>
                <MapPin size={14} />
                <span>{l.nome}</span>
              </div>
            ))
          ) : (
            <div class="diaria-sub">Sem local escrito</div>
          )}
        </div>
      </div>
      {d.obs && <p class="info-obs">{d.obs}</p>}
    </div>
  )
}

function AbasEtapas({ d, etapas, ativa }) {
  const atual = etapaAtual(d)
  const concluida = d.status === 'concluida'
  return (
    <div class="etapas vidro" role="tablist">
      {etapas.map((e) => {
        const I = ICONE_ETAPA[e.tipo]
        const encerrada = etapaEncerrada(d, e.id) || (e.tipo === 'pos' && concluida)
        return (
          <button
            type="button"
            key={e.id}
            role="tab"
            aria-selected={e.id === ativa}
            class={'etapa pressiona' + (e.id === ativa ? ' ativa' : '')}
            onClick={() => substituir(`#/diaria/${d.id}/${e.id}`)}
          >
            <I size={22} />
            <span>{e.nome}</span>
            {encerrada ? (
              <span class="feito">
                <Check size={11} strokeWidth={3.5} />
              </span>
            ) : e.id === atual.id && !concluida ? (
              <span class="agora" />
            ) : null}
          </button>
        )
      })}
    </div>
  )
}

function agruparPorMala(itens, etapa, etapas) {
  const grupos = new Map()
  for (const it of itens) {
    const est = estadoItem(it, etapa.id, etapas)
    if (est === 'fora') continue
    const eq = it.equipId ? linhaMesmoApagada('equipamentos', it.equipId) : null
    let gid
    let nome
    if (it.deFora) {
      gid = '_fora'
      nome = 'De fora (alugados e emprestados)'
    } else {
      const mid = (eq && !eq.apagado ? eq.malaId : it.malaId) || ''
      const m = mid ? linhaMesmoApagada('malas', mid) : null
      if (m && !m.apagado) {
        gid = mid
        nome = m.nome
      } else {
        gid = '_soltos'
        nome = 'Soltos (sem mala)'
      }
    }
    if (!grupos.has(gid)) grupos.set(gid, { id: gid, nome, itens: [], prontos: 0, total: 0 })
    const g = grupos.get(gid)
    g.itens.push({ it, est })
    g.total++
    if (pronto(est)) g.prontos++
  }
  const ordem = (g) => (g.id === '_soltos' ? 1 : g.id === '_fora' ? 2 : 0)
  const lista = [...grupos.values()].sort((a, b) => ordem(a) - ordem(b) || porNome(a, b))
  for (const g of lista) {
    g.itens.sort((a, b) => (ORDEM_CATEGORIA[a.it.categoria] ?? 99) - (ORDEM_CATEGORIA[b.it.categoria] ?? 99) || porNome(a.it, b.it))
  }
  return lista
}

/* ---------- conferência (saída, set, volta) ---------- */

function Conferencia({ d, etapa, etapas, itens, malaInicial, itemInicial }) {
  const [filtro, setFiltro] = useState('tudo')
  const [mala, setMala] = useState(malaInicial || 'todas')
  const [aberto, setAberto] = useState(itemInicial || null)
  const [ocorrenciaDe, setOcorrenciaDe] = useState(null)
  const [folha, setFolha] = useState(null)
  const [mostrarFalta, setMostrarFalta] = useState(false)
  useEffect(() => {
    if (malaInicial) setMala(malaInicial)
  }, [malaInicial])
  useEffect(() => {
    if (itemInicial) setAberto(itemInicial)
  }, [itemInicial])

  const encerrada = etapaEncerrada(d, etapa.id)
  const infoEnc = encerrada ? d.encerradas[etapa.id] : null
  const r = resumoEtapa(itens, etapa.id, etapas)
  const indice = etapas.findIndex((e) => e.id === etapa.id)
  const proxima = etapas[indice + 1]
  const grupos = agruparPorMala(itens, etapa, etapas)
  const gruposVisiveis = mala === 'todas' ? grupos : grupos.filter((g) => g.id === mala)
  const passa = (est) => filtro === 'tudo' || (filtro === 'falta' ? !pronto(est) : pronto(est))
  const IconeEtapa = ICONE_ETAPA[etapa.tipo]
  const vermelhoNaLista = mostrarFalta || encerrada

  const marcar = (it) => {
    const est = estadoItem(it, etapa.id, etapas)
    if (est === 'ocorrencia') {
      setAberto(it.id)
      return
    }
    const chave = 'conf.' + etapa.id
    if (est === 'ok') {
      const antes = it.conf && it.conf[etapa.id]
      mudar('itens', it.id, { [chave]: null })
      toast('Desmarcado: ' + it.nome, { acao: () => mudar('itens', it.id, { [chave]: antes }), rotulo: 'Desfazer' })
      return
    }
    mudar('itens', it.id, { [chave]: { qtd: qtdConferida(it, etapa.id) + 1, ...carimbo() } })
    vibrar()
  }

  const fechar = () => {
    mudar('diarias', d.id, { ['encerradas.' + etapa.id]: carimbo() })
    setFolha(null)
    vibrar(30)
    const enc = etapa.tipo === 'set' ? 'encerrado' : 'encerrada'
    if (proxima) {
      toast(`${etapa.nome} ${enc}. Agora: ${proxima.tipo === 'pos' ? 'pós-diária' : proxima.nome.toLowerCase()}.`)
      substituir(`#/diaria/${d.id}/${proxima.id}`)
    } else {
      toast(`${etapa.nome} ${enc}.`)
    }
  }

  const encerrar = (pularVarredura) => {
    if (etapa.tipo === 'set' && !pularVarredura) {
      const v = d.varreduras && d.varreduras[etapa.id]
      if (!(v && v.concluida)) {
        setFolha('varredura')
        return
      }
    }
    const atual = resumoEtapa(itensDa(d.id), etapa.id, etapas)
    if (atual.faltando.length) {
      setMostrarFalta(true)
      setFolha('faltando')
      return
    }
    fechar()
  }

  const reabrir = () => mudar('diarias', d.id, { ['encerradas.' + etapa.id]: null })

  if (!itens.length) {
    return (
      <Vazio icone={<PackageX size={28} />} titulo="Nenhum item nesta diária" texto={ehDono() ? 'Edite a diária pra escolher os kits e equipamentos.' : 'Um dos produtores precisa montar a lista.'}>
        {ehDono() && (
          <button type="button" class="botao" onClick={() => ir(`#/diaria/${d.id}/editar`)}>
            <Pencil size={16} /> Editar diária
          </button>
        )}
      </Vazio>
    )
  }

  const nadaVisivel = gruposVisiveis.every((g) => !g.itens.some((x) => passa(x.est)))
  const malaSemItens = mala !== 'todas' && !grupos.some((g) => g.id === mala)
  const nomeMalaEscaneada = malaSemItens ? (linhaMesmoApagada('malas', mala) || {}).nome : ''

  return (
    <>
      {etapa.tipo === 'set' && etapa.local && etapa.local.nome && etapas.filter((e) => e.tipo === 'set').length > 1 && (
        <p class="dica">
          <MapPin size={14} /> {etapa.local.nome}
        </p>
      )}

      {encerrada && (
        <div class="card faixa-encerrada">
          <CircleCheck size={20} />
          <span class="cresce">
            {etapa.nome} {etapa.tipo === 'set' ? 'encerrado' : 'encerrada'} {infoEnc.por ? 'por ' + infoEnc.por : ''} às {formatarHora(infoEnc.em)}
          </span>
          <button type="button" class="botao pequeno" onClick={reabrir}>
            <RotateCcw size={14} /> Reabrir
          </button>
        </div>
      )}

      <Regua feitos={r.prontos} total={r.total} titulo={tituloRegua(etapa)} />

      {grupos.length > 1 && (
        <div class="chips espaco-topo">
          <button type="button" class={'chip' + (mala === 'todas' ? ' ativo' : '')} onClick={() => setMala('todas')}>
            Todas <span class="conta">{r.prontos}/{r.total}</span>
          </button>
          {grupos.map((g) => (
            <button type="button" key={g.id} class={'chip' + (mala === g.id ? ' ativo' : '')} onClick={() => setMala(g.id)}>
              {g.prontos === g.total && <Check size={15} />}
              {g.nome} <span class="conta">{g.prontos}/{g.total}</span>
            </button>
          ))}
        </div>
      )}

      <Pilula
        classe="espaco-topo"
        opcoes={[
          { id: 'tudo', nome: 'Tudo' },
          { id: 'falta', nome: 'Falta', conta: r.total - r.prontos },
          { id: 'ok', nome: 'Conferido', conta: r.prontos }
        ]}
        valor={filtro}
        aoMudar={setFiltro}
      />

      {malaSemItens && (
        <div class="card aviso-amarelo espaco-topo">
          <span>{nomeMalaEscaneada ? `Nada da ${nomeMalaEscaneada} nesta diária.` : 'Essa mala não está nesta diária.'}</span>
          <button type="button" class="botao pequeno" onClick={() => setMala('todas')}>
            Ver tudo
          </button>
        </div>
      )}

      {gruposVisiveis.map((g) => {
        const lista = g.itens.filter((x) => passa(x.est))
        if (!lista.length) return null
        return (
          <div class="grupo" key={g.id}>
            <div class="grupo-topo">
              <h3 class="corta">{g.nome}</h3>
              <span class={'marca' + (g.prontos === g.total ? ' verde' : '')}>
                {g.prontos}/{g.total}
              </span>
            </div>
            {lista.map(({ it, est }) => (
              <LinhaItem key={it.id} it={it} est={est} etapa={etapa} vermelho={vermelhoNaLista} aoAbrir={() => setAberto(it.id)} aoMarcar={() => marcar(it)} />
            ))}
          </div>
        )
      })}

      {!malaSemItens && nadaVisivel && (
        <div class="card mudo centro espaco-topo">{filtro === 'falta' ? 'Nada faltando aqui.' : 'Nada conferido ainda aqui.'}</div>
      )}

      {r.fora > 0 && (
        <p class="dica centro">
          {r.fora === 1 ? '1 item não entra nesta etapa' : `${r.fora} itens não entram nesta etapa`} por causa de ocorrência.
        </p>
      )}

      <div class="espaco-rodape" />
      <div class="rodape-fixo">
        {!encerrada ? (
          <Cta icone={<IconeEtapa size={22} />} onClick={() => encerrar(false)}>
            Encerrar {nomeEtapaComArtigo(etapa)}
          </Cta>
        ) : proxima ? (
          <Cta variante="secundario" icone={<Check size={22} />} onClick={() => substituir(`#/diaria/${d.id}/${proxima.id}`)}>
            Ir pra {proxima.tipo === 'pos' ? 'pós-diária' : proxima.nome.toLowerCase()}
          </Cta>
        ) : null}
      </div>

      {aberto && (
        <FolhaItem
          key={aberto}
          itemId={aberto}
          etapa={etapa}
          etapas={etapas}
          aoFechar={() => setAberto(null)}
          aoOcorrencia={(iid) => {
            setAberto(null)
            setOcorrenciaDe(iid)
          }}
        />
      )}
      {ocorrenciaDe && <FolhaOcorrencia key={ocorrenciaDe} itemId={ocorrenciaDe} etapa={etapa} aoFechar={() => setOcorrenciaDe(null)} />}
      <FolhaVarredura
        d={d}
        etapa={etapa}
        aberta={folha === 'varredura'}
        aoFechar={() => setFolha(null)}
        aoConcluir={() => {
          setFolha(null)
          encerrar(true)
        }}
      />
      <FolhaFaltando
        d={d}
        etapa={etapa}
        etapas={etapas}
        itens={itens}
        aberta={folha === 'faltando' && !ocorrenciaDe}
        aoFechar={() => {
          setFolha(null)
          setFiltro('falta')
        }}
        aoEncerrar={fechar}
        aoOcorrencia={(iid) => setOcorrenciaDe(iid)}
      />
    </>
  )
}

function LinhaItem({ it, est, etapa, vermelho, aoAbrir, aoMarcar }) {
  const qtd = qtdDe(it)
  const feito = qtdConferida(it, etapa.id)
  const c = it.conf && it.conf[etapa.id]
  const equip = it.equipId ? linhaMesmoApagada('equipamentos', it.equipId) : null
  const falta = vermelho && !pronto(est)
  let classe = 'marcar'
  let conteudo = null
  let rotulo = 'Marcar ' + it.nome
  if (est === 'ok') {
    classe += ' ok'
    conteudo = <Check size={26} strokeWidth={3} />
    rotulo = it.nome + ': conferido. Toque pra desmarcar'
  } else if (est === 'ocorrencia') {
    classe += ' ocorrencia'
    conteudo = <TriangleAlert size={22} />
    rotulo = it.nome + ': com ocorrência'
  } else if (falta) {
    classe += ' falta'
    conteudo = qtd > 1 ? `${feito}/${qtd}` : '!'
  } else if (est === 'parcial') {
    classe += ' parcial'
    conteudo = `${feito}/${qtd}`
  } else if (qtd > 1) {
    conteudo = `0/${qtd}`
  }
  const partes = []
  if (qtd > 1) partes.push(`${feito} de ${qtd}`)
  if (est === 'ocorrencia') partes.push(<span class="marca amarelo">{(OCORRENCIA_POR_ID[it.ocorrencia.tipo] || {}).nome}</span>)
  if (c && c.por && feito > 0) partes.push(`${c.por} · ${formatarHora(c.em)}`)
  if (it.deFora) partes.push('de ' + it.deFora.de)
  return (
    <div class={'item' + (est === 'ok' ? ' ok' : '') + (falta ? ' faltou' : '')}>
      <button type="button" class="item-foto" onClick={aoAbrir} aria-label={'Detalhes: ' + it.nome}>
        <Miniatura equip={equip} categoria={it.categoria} />
      </button>
      <button type="button" class="item-texto" onClick={aoAbrir}>
        <span class="item-nome">{it.nome}</span>
        {partes.length > 0 && (
          <span class="item-sub">
            {partes.map((p, i) => (
              <span key={i}>{p}</span>
            ))}
          </span>
        )}
      </button>
      <button type="button" class={classe + ' pressiona'} onClick={aoMarcar} aria-label={rotulo}>
        {conteudo}
      </button>
    </div>
  )
}

/* ---------- detalhes de um item ---------- */

function FolhaItem({ itemId, etapa, etapas, aoFechar, aoOcorrencia }) {
  useLoja()
  const it = linha('itens', itemId)
  if (!it) return null
  const dono = ehDono()
  const qtd = qtdDe(it)
  const feito = qtdConferida(it, etapa.id)
  const equip = it.equipId ? linhaMesmoApagada('equipamentos', it.equipId) : null
  const foto = fotoDe(equip)
  const malaId = (equip && !equip.apagado ? equip.malaId : it.malaId) || ''
  const malaNome = malaId ? (linhaMesmoApagada('malas', malaId) || {}).nome : 'sem mala'
  const oc = it.ocorrencia && it.ocorrencia.tipo ? it.ocorrencia : null
  const tipoOc = oc ? OCORRENCIA_POR_ID[oc.tipo] : null
  const etapaOc = oc ? etapas.find((e) => e.id === oc.etapa) : null

  const definir = (n) => {
    mudar('itens', it.id, { ['conf.' + etapa.id]: n > 0 ? { qtd: n, ...carimbo() } : null })
    if (n > feito) vibrar()
  }
  const tirarOcorrencia = () => {
    const antes = it.ocorrencia
    mudar('itens', it.id, { ocorrencia: null })
    toast('Ocorrência tirada.', { acao: () => mudar('itens', it.id, { ocorrencia: antes }) })
  }
  const tirarDaDiaria = async () => {
    const ok = await confirmar({ titulo: 'Tirar da diária?', texto: `${it.nome} sai da lista desta diária.`, sim: 'Tirar', perigo: true, icone: <Trash2 size={28} /> })
    if (!ok) return
    mudar('itens', it.id, { apagado: true })
    aoFechar()
    toast(it.nome + ' saiu da diária.')
  }

  const info = [(CATEGORIA_POR_ID[it.categoria] || {}).nome, malaNome, equip && equip.serie ? 'nº ' + equip.serie : ''].filter(Boolean).join(' · ')
  return (
    <Folha aberta aoFechar={aoFechar} classe="folha-item">
      {foto && (
        <div class="foto-grande">
          <img src={foto} alt="" />
        </div>
      )}
      <h2>{it.nome}</h2>
      <p class="folha-texto">{info}</p>
      {equip && equip.obs && <p class="dica centro">{equip.obs}</p>}
      {it.deFora && (
        <p class="dica centro">
          De {it.deFora.de}
          {it.deFora.devolverAte ? ', devolver até ' + formatarData(it.deFora.devolverAte, { semana: true }) : ''}
        </p>
      )}

      <div class="card centro conferir-item">
        <div class="mudo pequeno">{tituloRegua(etapa)}</div>
        {qtd > 1 ? (
          <Contador grande valor={feito} max={qtd} aoMudar={definir} rotulo={`${feito} de ${qtd}`} />
        ) : (
          <button type="button" class={'marcar grande pressiona' + (feito ? ' ok' : '')} onClick={() => definir(feito ? 0 : 1)} aria-label={feito ? 'Desmarcar' : 'Marcar'}>
            {feito ? <Check size={34} strokeWidth={3} /> : null}
          </button>
        )}
        <div class="botoes">
          {qtd > 1 && feito < qtd && (
            <button type="button" class="botao verde" onClick={() => definir(qtd)}>
              <Check size={16} /> Conferi os {qtd}
            </button>
          )}
          {feito > 0 && (
            <button type="button" class="botao" onClick={() => definir(0)}>
              Desmarcar
            </button>
          )}
        </div>
      </div>

      <div class="secao-titulo espaco-topo">Quem conferiu</div>
      <div class="lista">
        {etapas
          .filter((e) => e.tipo !== 'pos')
          .map((e) => {
            const c = it.conf && it.conf[e.id]
            return (
              <div class="lista-linha curta" key={e.id}>
                <span class="cresce">{e.nome}</span>
                <span class="mudo pequeno">{c && c.qtd ? `${qtd > 1 ? c.qtd + '/' + qtd + ' · ' : ''}${c.por || '?'} · ${formatarHora(c.em)}` : '—'}</span>
              </div>
            )
          })}
      </div>

      {oc ? (
        <div class="card ocorrencia-card espaco-topo">
          <div class="linha-flex">
            <TriangleAlert size={18} />
            <strong class="cresce">{tipoOc ? tipoOc.nome : 'Ocorrência'}</strong>
            {oc.resolvida && <span class="marca verde">resolvida</span>}
          </div>
          {oc.texto && <p class="pequeno">{oc.texto}</p>}
          <p class="mudo pequeno">
            {oc.por} · {etapaOc ? etapaOc.nome : ''} · {formatarData(hojeISO(oc.em))} {formatarHora(oc.em)}
          </p>
          <button type="button" class="botao pequeno" onClick={tirarOcorrencia}>
            Tirar ocorrência
          </button>
        </div>
      ) : (
        <button type="button" class="botao cheio espaco-topo" onClick={() => aoOcorrencia(it.id)}>
          <TriangleAlert size={18} /> Registrar ocorrência
        </button>
      )}
      {dono && (
        <button type="button" class="botao cheio vermelho espaco-topo" onClick={tirarDaDiaria}>
          <Trash2 size={18} /> Tirar da diária
        </button>
      )}
    </Folha>
  )
}

/* ---------- ocorrência ---------- */

function FolhaOcorrencia({ itemId, etapa, aoFechar }) {
  const it = linha('itens', itemId)
  const [tipo, setTipo] = useState(() => (it && it.ocorrencia && it.ocorrencia.tipo) || '')
  const [texto, setTexto] = useState(() => (it && it.ocorrencia && it.ocorrencia.texto) || '')
  const [erro, setErro] = useState('')
  if (!it) return null
  const opcoes = OCORRENCIAS.filter((o) => !o.soSaida || etapa.tipo === 'saida')
  const salvar = () => {
    if (!tipo) return setErro('Escolha o que aconteceu.')
    if (tipo === 'outro' && !texto.trim()) return setErro('Conte em poucas palavras o que aconteceu.')
    mudar('itens', it.id, { ocorrencia: { tipo, texto: texto.trim().slice(0, 300), etapa: etapa.id, ...carimbo(), resolvida: null } })
    vibrar(20)
    aoFechar()
    toast('Ocorrência registrada: ' + it.nome)
  }
  return (
    <Folha aberta aoFechar={aoFechar} titulo={'Ocorrência: ' + it.nome} texto="O que aconteceu com este item?">
      <div class="folha-lista">
        {opcoes.map((o) => (
          <button type="button" key={o.id} class={'folha-linha' + (tipo === o.id ? ' feita' : '')} onClick={() => setTipo(o.id)}>
            <span class={'caixinha redonda' + (tipo === o.id ? ' marcada' : '')}>{tipo === o.id && <Check size={16} />}</span>
            <span class="cresce">
              {o.nome}
              {o.id === 'ficou_local' && <small>Vira pendência no início: "buscar no local"</small>}
              {o.id === 'nao_levou' && <small>Não vai ser cobrado no set nem na volta</small>}
            </span>
          </button>
        ))}
      </div>
      <Campo rotulo={tipo === 'outro' ? 'O que aconteceu' : 'Detalhe (opcional)'}>
        <input class="entrada" value={texto} onInput={(e) => setTexto(e.currentTarget.value)} maxLength={300} placeholder="Ex.: ficou atrás do balcão" />
      </Campo>
      {erro && <p class="texto-erro">{erro}</p>}
      <div class="espaco-topo">
        <Cta icone={<TriangleAlert size={22} />} onClick={salvar}>
          Registrar ocorrência
        </Cta>
      </div>
    </Folha>
  )
}

/* ---------- varredura do local ---------- */

function FolhaVarredura({ d, etapa, aberta, aoFechar, aoConcluir }) {
  if (!aberta) return null
  const cfg = linha('config', 'varredura')
  const lugares = cfg && Array.isArray(cfg.lugares) && cfg.lugares.length ? cfg.lugares : LUGARES_PADRAO
  const v = (d.varreduras && d.varreduras[etapa.id]) || {}
  const marcados = v.lugares || {}
  const faltam = lugares.filter((l) => !marcados[l.id]).length
  const alternar = (l) => {
    mudar('diarias', d.id, { [`varreduras.${etapa.id}.lugares.${l.id}`]: marcados[l.id] ? null : carimbo() })
    if (!marcados[l.id]) vibrar()
  }
  const concluir = () => {
    mudar('diarias', d.id, { [`varreduras.${etapa.id}.concluida`]: carimbo() })
    aoConcluir()
  }
  return (
    <Folha aberta aoFechar={aoFechar} titulo="Varredura do local" texto="Antes de ir embora, olhe cada lugar. Toque depois de olhar." icone={<SearchCheck size={28} />}>
      <div class="folha-lista">
        {lugares.map((l) => {
          const m = marcados[l.id]
          return (
            <button type="button" key={l.id} class={'folha-linha' + (m ? ' feita' : '')} onClick={() => alternar(l)}>
              <span class={'caixinha' + (m ? ' marcada' : '')}>{m && <Check size={18} />}</span>
              <span class="cresce">
                {l.nome}
                {l.dica && <small>{l.dica}</small>}
              </span>
              {m && m.por && <small class="mudo">{m.por}</small>}
            </button>
          )
        })}
      </div>
      <div class="folha-rodape">
        <Cta icone={<SearchCheck size={22} />} disabled={faltam > 0} onClick={concluir}>
          {faltam > 0 ? `Falta olhar ${faltam === 1 ? '1 lugar' : faltam + ' lugares'}` : 'Tudo olhado, continuar'}
        </Cta>
      </div>
    </Folha>
  )
}

/* ---------- a tela vermelha: o que falta ---------- */

function FolhaFaltando({ d, etapa, etapas, itens, aberta, aoFechar, aoEncerrar, aoOcorrencia }) {
  if (!aberta) return null
  const r = resumoEtapa(itens, etapa.id, etapas)
  const falta = r.faltando
  if (!falta.length) {
    return (
      <Folha aberta aoFechar={aoFechar} titulo="Tudo certo!" texto="Nada faltando agora." icone={<CircleCheck size={30} />}>
        <Cta icone={<Check size={22} />} onClick={aoEncerrar}>
          Encerrar {nomeEtapaComArtigo(etapa)}
        </Cta>
      </Folha>
    )
  }
  const textos = {
    saida: 'Esses itens ainda não foram pra mala. Procure, ou marque o que não vai nessa diária.',
    set: 'Antes de ir embora, procure esses itens no local.',
    volta: 'Esses itens não chegaram no estúdio.'
  }
  const titulo = falta.length === 1 ? 'Falta 1 item' : `Faltam ${falta.length} itens`
  const achei = (it) => {
    mudar('itens', it.id, { ['conf.' + etapa.id]: { qtd: qtdDe(it), ...carimbo() } })
    vibrar()
  }
  const naoVai = (it) => {
    mudar('itens', it.id, { ocorrencia: { tipo: 'nao_levou', texto: '', etapa: etapa.id, ...carimbo(), resolvida: null } })
  }
  return (
    <Folha aberta aoFechar={aoFechar} perigo titulo={titulo} texto={textos[etapa.tipo]} icone={<TriangleAlert size={30} />} classe="folha-falta">
      <div class="folha-lista">
        {falta.map((it) => {
          const qtd = qtdDe(it)
          const feito = qtdConferida(it, etapa.id)
          const equip = it.equipId ? linhaMesmoApagada('equipamentos', it.equipId) : null
          const sumiu = etapa.tipo === 'volta' && sumiuNoCaminho(it, etapas)
          return (
            <div class="falta-linha" key={it.id}>
              <div class="linha-flex">
                <Miniatura equip={equip} categoria={it.categoria} />
                <div class="cresce">
                  <div class="item-nome">{it.nome}</div>
                  <div class="item-sub">
                    {qtd > 1 && <span>{feito ? `só ${feito} de ${qtd}` : `nenhum dos ${qtd}`}</span>}
                    {sumiu && <span class="texto-vermelho">Estava no set e sumiu no caminho. Olha no carro!</span>}
                  </div>
                </div>
              </div>
              <div class="botoes">
                <button type="button" class="botao pequeno verde" onClick={() => achei(it)}>
                  <Check size={15} /> Achei
                </button>
                {etapa.tipo === 'saida' && (
                  <button type="button" class="botao pequeno" onClick={() => naoVai(it)}>
                    Não vai
                  </button>
                )}
                <button type="button" class="botao pequeno" onClick={() => aoOcorrencia(it.id)}>
                  Ocorrência
                </button>
              </div>
            </div>
          )
        })}
      </div>
      <div class="folha-rodape">
        <Cta variante="perigo" icone={<Undo2 size={22} />} onClick={aoFechar}>
          Voltar e procurar
        </Cta>
      </div>
    </Folha>
  )
}

/* ---------- pós-diária ---------- */

function Passo({ feito, rotulo, aoTocar, desligado }) {
  return (
    <button type="button" class={'passo' + (feito ? ' feito' : '')} onClick={aoTocar} disabled={desligado}>
      <span class={'caixinha' + (feito ? ' marcada' : '')}>{feito && <Check size={16} />}</span>
      <span class="cresce">
        {rotulo}
        {feito && feito.por && (
          <small>
            {feito.por} · {formatarHora(feito.em)}
          </small>
        )}
      </span>
    </button>
  )
}

function Pos({ d, itens, etapas }) {
  const dono = ehDono()
  const hoje = hojeISO()
  const p = pendenciasPos(itens)
  const pc = podeConcluir(d, itens)
  const concluida = d.status === 'concluida'
  const ocorrencias = itens.filter((i) => i.ocorrencia && i.ocorrencia.tipo)
  const alternar = (it, campo) => mudar('itens', it.id, { ['pos.' + campo]: it.pos && it.pos[campo] ? null : carimbo() })

  const concluir = () => {
    mudar('diarias', d.id, { status: 'concluida', concluida: carimbo(), 'encerradas.pos': carimbo() })
    vibrar(40)
    toast('Diária concluída. Bom trabalho!')
  }
  const reabrir = () => mudar('diarias', d.id, { status: 'aberta', concluida: null, 'encerradas.pos': null })
  const devolvido = (it) => mudar('itens', it.id, { 'deFora.devolvido': it.deFora.devolvido ? null : carimbo() })

  let motivo = ''
  if (!pc.ok) {
    const partes = []
    if (pc.faltaEtapa.length) partes.push('encerrar ' + pc.faltaEtapa.map((e) => e.nome.toLowerCase()).join(', '))
    if (pc.semBackup.length) partes.push('o backup de ' + plural(pc.semBackup.length, 'cartão', 'cartões'))
    motivo = 'Falta ' + partes.join(' e ') + '.'
  }

  return (
    <>
      {concluida && (
        <div class="card faixa-encerrada">
          <CircleCheck size={20} />
          <span class="cresce">
            Concluída {d.concluida && d.concluida.por ? 'por ' + d.concluida.por : ''}
            {d.concluida && d.concluida.em ? ' em ' + formatarData(hojeISO(d.concluida.em)) : ''}
          </span>
          {dono && (
            <button type="button" class="botao pequeno" onClick={reabrir}>
              <RotateCcw size={14} /> Reabrir
            </button>
          )}
        </div>
      )}

      {!concluida && pc.faltaEtapa.length > 0 && (
        <div class="card aviso-amarelo">
          <span class="cresce">Ainda falta encerrar: {pc.faltaEtapa.map((e) => e.nome).join(', ')}.</span>
          <button type="button" class="botao pequeno" onClick={() => substituir(`#/diaria/${d.id}/${pc.faltaEtapa[0].id}`)}>
            Ir
          </button>
        </div>
      )}

      <section class="secao">
        <div class="secao-titulo">
          <span>
            <MemoryStick size={16} /> Cartões de memória
          </span>
          <small>
            {p.cartoes.length - p.semBackup.length}/{p.cartoes.length} com backup
          </small>
        </div>
        {p.cartoes.length ? (
          <>
            <p class="dica">Só formate o cartão depois do "backup feito".</p>
            {p.cartoes.map((it) => (
              <div class="card pos-cartao" key={it.id}>
                <div class="linha-flex">
                  <Miniatura equip={it.equipId ? linhaMesmoApagada('equipamentos', it.equipId) : null} categoria={it.categoria} />
                  <strong class="cresce">{it.nome}</strong>
                  {it.pos && it.pos.backup ? <span class="marca verde">pode formatar</span> : <span class="marca vermelho">não formatar</span>}
                </div>
                <div class="passos">
                  <Passo feito={it.pos && it.pos.descarregado} rotulo="Descarregado" aoTocar={() => alternar(it, 'descarregado')} />
                  <Passo feito={it.pos && it.pos.backup} rotulo="Backup feito" aoTocar={() => alternar(it, 'backup')} />
                </div>
              </div>
            ))}
          </>
        ) : (
          <div class="card mudo">Nenhum cartão de memória nesta diária.</div>
        )}
      </section>

      <section class="secao">
        <div class="secao-titulo">
          <span>
            <BatteryCharging size={16} /> Baterias pra carregar
          </span>
          <small>
            {p.baterias.length - p.naoCarregadas.length}/{p.baterias.length}
          </small>
        </div>
        {p.baterias.length ? (
          <div class="lista">
            {p.baterias.map((it) => (
              <Passo
                key={it.id}
                feito={it.pos && it.pos.carregado}
                rotulo={`${it.nome}${qtdDe(it) > 1 ? ' (' + qtdDe(it) + ')' : ''}: carregada${qtdDe(it) > 1 ? 's' : ''}`}
                aoTocar={() => alternar(it, 'carregado')}
              />
            ))}
          </div>
        ) : (
          <div class="card mudo">Nenhuma bateria marcada como bateria no cadastro.</div>
        )}
      </section>

      {p.deFora.length > 0 && (
        <section class="secao">
          <div class="secao-titulo">Alugados e emprestados de fora</div>
          {p.deFora.map((it) => {
            const sit = situacaoData(it.deFora.devolverAte, hoje)
            return (
              <div class="card devolucao" key={it.id}>
                <div class="linha-flex">
                  <div class="cresce">
                    <strong>{it.nome}</strong>
                    <div class="item-sub">
                      <span>de {it.deFora.de}</span>
                      {it.deFora.devolvido ? (
                        <span class="marca verde">devolvido</span>
                      ) : (
                        <span class={'marca ' + (sit.tipo === 'vencida' ? 'vermelho' : sit.tipo === 'hoje' || sit.tipo === 'logo' ? 'amarelo' : '')}>{textoSituacao(sit)}</span>
                      )}
                    </div>
                  </div>
                </div>
                <div class="botoes">
                  {dono && (
                    <button type="button" class={'botao pequeno' + (it.deFora.devolvido ? '' : ' verde')} onClick={() => devolvido(it)}>
                      {it.deFora.devolvido ? 'Desfazer' : 'Devolvido'}
                    </button>
                  )}
                  {!it.deFora.devolvido && it.deFora.devolverAte && (
                    <a
                      class="botao pequeno"
                      href={linkAgenda({ titulo: `Devolver ${it.nome} (${it.deFora.de})`, data: it.deFora.devolverAte, detalhes: `Diária ${d.cliente} de ${formatarData(d.data)}` })}
                      target="_blank"
                      rel="noopener"
                    >
                      <CalendarPlus size={15} /> Lembrar na agenda
                    </a>
                  )}
                </div>
              </div>
            )
          })}
        </section>
      )}

      {ocorrencias.length > 0 && (
        <section class="secao">
          <div class="secao-titulo">Ocorrências desta diária</div>
          <div class="lista">
            {ocorrencias.map((it) => {
              const oc = it.ocorrencia
              const e = etapas.find((x) => x.id === oc.etapa)
              return (
                <div class="lista-linha" key={it.id}>
                  <span class="ladrilho pequeno amarelo">
                    <TriangleAlert size={18} />
                  </span>
                  <span class="cresce">
                    {it.nome}: {((OCORRENCIA_POR_ID[oc.tipo] || {}).nome || '').toLowerCase()}
                    <small>
                      {[oc.texto, e ? e.nome : '', oc.por].filter(Boolean).join(' · ')}
                      {oc.resolvida ? ' · resolvida' : ''}
                    </small>
                  </span>
                </div>
              )
            })}
          </div>
        </section>
      )}

      <div class="secao">
        {!concluida && dono && (
          <>
            <Cta icone={<CircleCheck size={22} />} disabled={!pc.ok} onClick={concluir}>
              Concluir diária
            </Cta>
            {motivo && <p class="dica centro">{motivo}</p>}
          </>
        )}
        {!concluida && !dono && <p class="dica centro">Quando tudo estiver pronto, um dos produtores conclui a diária.</p>}
      </div>
    </>
  )
}

/* ---------- menu da diária (só dono) ---------- */

function MenuDiaria({ d, aberta, aoFechar }) {
  const apagar = async () => {
    aoFechar()
    const ok = await confirmar({
      titulo: 'Apagar esta diária?',
      texto: `${d.cliente} (${formatarData(d.data)}) some da lista e das pendências. A planilha guarda o histórico de versões.`,
      sim: 'Apagar diária',
      perigo: true,
      icone: <Trash2 size={28} />
    })
    if (!ok) return
    mudar('diarias', d.id, { apagado: true })
    substituir('#/')
    toast('Diária apagada.')
  }
  return (
    <Folha aberta={aberta} aoFechar={aoFechar} titulo={d.cliente}>
      <div class="lista">
        <button
          type="button"
          class="lista-linha"
          onClick={() => {
            aoFechar()
            ir(`#/diaria/${d.id}/editar`)
          }}
        >
          <Pencil size={20} />
          <span class="cresce">
            Editar diária
            <small>cliente, data, locais, kits e itens</small>
          </span>
        </button>
        <button type="button" class="lista-linha texto-vermelho" onClick={apagar}>
          <Trash2 size={20} />
          <span class="cresce">Apagar diária</span>
        </button>
      </div>
    </Folha>
  )
}
