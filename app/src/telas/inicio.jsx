// Tela inicial: diárias de hoje e as próximas, e as pendências em destaque.
import { ArrowLeftRight, CalendarDays, Check, ChevronRight, CloudDownload, MapPin, MemoryStick, MessageCircle, Plus, ScanLine } from 'lucide-preact'
import { ehDono, estado, linhas, mudar, pegarSessao, useLoja } from '../loja.js'
import { OCORRENCIA_POR_ID, formatarData, hojeISO, linkWhatsApp, pendenciasGerais, plural, tempoRelativo, textoSituacao } from '../regras.js'
import { Cta, SeloSync, Vazio, ir, toast } from '../ui.jsx'
import { CardDiaria, ordenarDiarias } from './diarias.jsx'

const primeiroNome = (nome) => String(nome || '').trim().split(/\s+/)[0] || ''

function corDaSituacao(sit) {
  if (sit.tipo === 'vencida') return 'vermelho'
  if (sit.tipo === 'hoje' || sit.tipo === 'logo') return 'amarelo'
  return 'cinza'
}

function mensagemBuscar(item, diaria) {
  const quando = formatarData(diaria.data)
  if (item.ocorrencia.tipo === 'ficou_cliente') {
    return `Oi! Aqui é da MakubeX Studio. Na diária de ${quando}, ficou com vocês: ${item.nome}. Quando podemos passar pra buscar?`
  }
  return `Oi! Aqui é da MakubeX Studio. Acho que na diária de ${quando} esquecemos aí: ${item.nome}. Vocês podem dar uma olhada? Quando der, passamos pra buscar.`
}

function PendenciaBuscar({ item, diaria }) {
  const oc = item.ocorrencia
  const tipo = OCORRENCIA_POR_ID[oc.tipo] || {}
  const resolver = () => {
    const antes = oc
    mudar('itens', item.id, { ocorrencia: { ...oc, resolvida: { por: pegarSessao().nome, em: Date.now() } } })
    toast(`Pronto: ${item.nome} resolvido.`, { acao: () => mudar('itens', item.id, { ocorrencia: antes }) })
  }
  return (
    <div class="pendencia">
      <span class="ladrilho pequeno vermelho">
        <MapPin size={20} />
      </span>
      <a class="cresce sem-link" href={`#/diaria/${diaria.id}/${oc.etapa || ''}`}>
        <div class="item-nome">Buscar {item.nome}</div>
        <div class="item-sub">
          <span>{(tipo.nome || '').toLowerCase()}</span>
          <span>{diaria.cliente}</span>
          <span>{tempoRelativo(oc.em)}</span>
        </div>
      </a>
      <a class="redondo" href={linkWhatsApp(mensagemBuscar(item, diaria))} target="_blank" rel="noopener" aria-label="Mandar mensagem no WhatsApp">
        <MessageCircle size={20} />
      </a>
      <button type="button" class="redondo" onClick={resolver} aria-label="Já foi buscado">
        <Check size={20} />
      </button>
    </div>
  )
}

export function Inicio() {
  useLoja()
  const s = pegarSessao()
  const dono = ehDono()
  const hoje = hojeISO()
  const diarias = linhas('diarias')
  const equipamentos = linhas('equipamentos')
  const abertas = ordenarDiarias(diarias.filter((d) => d.status !== 'concluida'))
  // primeiro as de hoje; depois as que ficaram abertas de dias anteriores (pós-diária)
  const agora = [...abertas.filter((d) => d.data === hoje), ...abertas.filter((d) => d.data < hoje).reverse()]
  const proximas = abertas.filter((d) => d.data > hoje)
  const p = pendenciasGerais({ diarias, itens: linhas('itens'), equipamentos, hoje })
  const carregando = !estado.ultimoOk && !diarias.length && !equipamentos.length

  const cartoes = new Map()
  for (const { item, diaria } of p.cartoes) {
    if (!cartoes.has(diaria.id)) cartoes.set(diaria.id, { diaria, itens: [] })
    cartoes.get(diaria.id).itens.push(item)
  }
  const nPendencias = p.buscar.length + cartoes.size + (dono ? p.devolver.length + p.receber.length : 0)

  return (
    <>
      <header class="cabecalho-inicio">
        <div class="cresce">
          <div class="mudo pequeno">{formatarData(hoje, { semana: true })}</div>
          <h1 class="corta">Olá, {primeiroNome(s.nome)}</h1>
        </div>
        <button type="button" class="redondo grande pressiona" onClick={() => ir('#/escanear')} aria-label="Escanear etiqueta">
          <ScanLine size={24} />
        </button>
      </header>

      <div class="conteudo">
        <div class="linha-flex">
          <SeloSync />
          {!dono && <span class="selo">Freelancer</span>}
        </div>

        {carregando && (
          <Vazio
            icone={<CloudDownload size={28} />}
            titulo={estado.online ? 'Buscando os dados…' : 'Sem internet'}
            texto={estado.online ? 'Na primeira vez demora uns segundos.' : 'Os dados aparecem assim que a internet voltar.'}
          />
        )}

        {nPendencias > 0 && (
          <section class="secao">
            <div class="secao-titulo">
              Pendências <small>{nPendencias}</small>
            </div>
            {p.buscar.map(({ item, diaria }) => (
              <PendenciaBuscar key={item.id} item={item} diaria={diaria} />
            ))}
            {[...cartoes.values()].map(({ diaria, itens }) => (
              <a class="pendencia sem-link" key={'c' + diaria.id} href={`#/diaria/${diaria.id}/pos`}>
                <span class="ladrilho pequeno amarelo">
                  <MemoryStick size={20} />
                </span>
                <span class="cresce">
                  <span class="item-nome">{itens.length === 1 ? `${itens[0].nome} sem backup` : `${itens.length} cartões sem backup`}</span>
                  <span class="item-sub">
                    <span>{diaria.cliente}</span>
                    <span>{formatarData(diaria.data)}</span>
                  </span>
                </span>
                <ChevronRight size={18} class="mudo" />
              </a>
            ))}
            {dono &&
              p.devolver.map(({ item, situacao }) => (
                <a class="pendencia sem-link" key={'d' + item.id} href="#/devolucoes">
                  <span class={'ladrilho pequeno ' + corDaSituacao(situacao)}>
                    <ArrowLeftRight size={20} />
                  </span>
                  <span class="cresce">
                    <span class="item-nome">Devolver {item.nome}</span>
                    <span class="item-sub">
                      <span>{item.deFora.de}</span>
                      <span class={situacao.tipo === 'vencida' ? 'texto-vermelho' : ''}>{textoSituacao(situacao)}</span>
                    </span>
                  </span>
                  <ChevronRight size={18} class="mudo" />
                </a>
              ))}
            {dono &&
              p.receber.map(({ equip, situacao }) => (
                <a class="pendencia sem-link" key={'r' + equip.id} href="#/devolucoes">
                  <span class={'ladrilho pequeno ' + corDaSituacao(situacao)}>
                    <ArrowLeftRight size={20} />
                  </span>
                  <span class="cresce">
                    <span class="item-nome">
                      {equip.nome} está com {equip.emprestimo.para || 'alguém'}
                    </span>
                    <span class="item-sub">
                      <span class={situacao.tipo === 'vencida' ? 'texto-vermelho' : ''}>{textoSituacao(situacao)}</span>
                    </span>
                  </span>
                  <ChevronRight size={18} class="mudo" />
                </a>
              ))}
          </section>
        )}

        <section class="secao">
          <div class="secao-titulo">
            Hoje e em andamento <small>{plural(agora.length, 'diária', 'diárias')}</small>
          </div>
          {agora.length ? (
            agora.map((d) => <CardDiaria key={d.id} d={d} hoje={hoje} />)
          ) : (
            <div class="card mudo">{carregando ? '…' : 'Nenhuma diária hoje.'}</div>
          )}
        </section>

        {proximas.length > 0 && (
          <section class="secao">
            <div class="secao-titulo">
              Próximas
              {proximas.length > 5 && (
                <a class="pequeno sem-link laranja-texto" href="#/diarias">
                  ver todas
                </a>
              )}
            </div>
            {proximas.slice(0, 5).map((d) => (
              <CardDiaria key={d.id} d={d} hoje={hoje} />
            ))}
          </section>
        )}

        {dono && (
          <div class="secao">
            <Cta icone={<Plus size={22} />} onClick={() => ir('#/diaria/nova')}>
              Nova diária
            </Cta>
          </div>
        )}
        {!dono && !agora.length && !proximas.length && !carregando && (
          <Vazio icone={<CalendarDays size={28} />} titulo="Nenhuma diária por enquanto" texto="Quando os produtores montarem uma diária, ela aparece aqui." />
        )}
      </div>
    </>
  )
}
