// "Mais": malas e bolsas, kits, devoluções e o menu com o resto.
import { useState } from 'preact/hooks'
import {
  ArrowLeftRight, Briefcase, CalendarPlus, Check, ChevronRight, History, Layers, LogOut, Plus, Printer, QrCode, Search, Settings, Trash2
} from 'lucide-preact'
import { ehDono, linha, linhas, mudar, mudarVarias, novoId, pegarSessao, sair, useLoja } from '../loja.js'
import { CATEGORIAS, CATEGORIA_POR_ID, formatarData, hojeISO, linkAgenda, pendenciasGerais, plural, porNome, textoSituacao } from '../regras.js'
import { Cabecalho, Campo, Contador, Cta, Exemplo, Folha, IconeCategoria, Miniatura, QR, Vazio, confirmar, ir, substituir, toast, urlMala, voltar } from '../ui.jsx'
import { normalizar } from './diarias.jsx'

const ORDEM_CATEGORIA = Object.fromEntries(CATEGORIAS.map((c, i) => [c.id, i]))

/* ---------- menu Mais ---------- */

export function Mais() {
  useLoja()
  const s = pegarSessao()
  const hoje = hojeISO()
  const nMalas = linhas('malas').length
  const nKits = linhas('kits').length
  const nConcluidas = linhas('diarias').filter((d) => d.status === 'concluida').length
  const p = pendenciasGerais({ diarias: linhas('diarias'), itens: linhas('itens'), equipamentos: linhas('equipamentos'), hoje })
  const pend = p.devolver.length + p.receber.length
  const vencidas = [...p.devolver, ...p.receber].filter((x) => x.situacao.tipo === 'vencida').length

  const sairDoCelular = async () => {
    const ok = await confirmar({
      titulo: 'Sair deste celular?',
      texto: 'Pra entrar de novo vai precisar de um convite. Marcações que ainda não subiram pra planilha se perdem.',
      sim: 'Sair',
      perigo: true,
      icone: <LogOut size={28} />
    })
    if (!ok) return
    await sair()
    substituir('#/')
  }

  const linhaMenu = (href, Icone, titulo, sub, destaque) => (
    <a class="lista-linha pressiona" href={href}>
      <span class="ladrilho pequeno cinza">
        <Icone size={20} />
      </span>
      <span class="cresce">
        {titulo}
        {sub && <small class={destaque ? 'texto-vermelho' : ''}>{sub}</small>}
      </span>
      <ChevronRight size={18} class="mudo" />
    </a>
  )

  return (
    <>
      <Cabecalho titulo="Mais" />
      <div class="conteudo">
        <div class="lista">
          {linhaMenu('#/malas', Briefcase, 'Malas e bolsas', plural(nMalas, 'mala', 'malas'))}
          {linhaMenu('#/kits', Layers, 'Kits', plural(nKits, 'kit', 'kits'))}
          {linhaMenu(
            '#/devolucoes',
            ArrowLeftRight,
            'Devoluções e empréstimos',
            pend ? (vencidas ? `${plural(vencidas, 'vencida', 'vencidas')}` : plural(pend, 'pendente', 'pendentes')) : 'nada pendente',
            vencidas > 0
          )}
          {linhaMenu('#/etiquetas', QrCode, 'Etiquetas QR', 'folha A4 pra imprimir')}
          {linhaMenu('#/historico', History, 'Histórico', plural(nConcluidas, 'diária concluída', 'diárias concluídas'))}
          {linhaMenu('#/ajustes', Settings, 'Ajustes', 'convites, quem tem acesso, varredura')}
        </div>

        <section class="secao">
          <div class="card linha-flex">
            <div class="cresce">
              <strong>{s.nome}</strong>
              <div class="mudo pequeno">{s.papel === 'dono' ? 'Produtor' : 'Freelancer'} · este celular</div>
            </div>
            <button type="button" class="botao pequeno" onClick={sairDoCelular}>
              <LogOut size={15} /> Sair
            </button>
          </div>
          <p class="dica centro">Checklist MakubeX Studio · versão {__VERSAO__}</p>
        </section>
      </div>
    </>
  )
}

/* ---------- malas e bolsas ---------- */

export function ListaMalas() {
  useLoja()
  const malas = linhas('malas').sort(porNome)
  const equips = linhas('equipamentos')
  return (
    <>
      <Cabecalho
        titulo="Malas e bolsas"
        pai="#/mais"
        direita={
          <button type="button" class="redondo pressiona" onClick={() => ir('#/mala/nova')} aria-label="Nova mala">
            <Plus size={22} />
          </button>
        }
      />
      <div class="conteudo">
        {malas.length ? (
          <div class="lista">
            {malas.map((m) => {
              const n = equips.filter((e) => e.malaId === m.id).length
              return (
                <a class="lista-linha pressiona" key={m.id} href={'#/mala/' + m.id}>
                  <span class="ladrilho pequeno cinza">
                    <Briefcase size={20} />
                  </span>
                  <span class="cresce">
                    <span class="item-nome">
                      {m.nome}
                      <Exemplo de={m} />
                    </span>
                    <small>{[plural(n, 'equipamento', 'equipamentos'), m.descricao].filter(Boolean).join(' · ')}</small>
                  </span>
                  <ChevronRight size={18} class="mudo" />
                </a>
              )
            })}
          </div>
        ) : (
          <Vazio icone={<Briefcase size={28} />} titulo="Nenhuma mala ainda" texto="Cadastre as malas, bolsas e cases. Cada uma ganha uma etiqueta QR: escaneou, aparece o que tem nela." />
        )}
        <div class="secao">
          <Cta icone={<Plus size={22} />} onClick={() => ir('#/mala/nova')}>
            Nova mala ou bolsa
          </Cta>
        </div>
      </div>
    </>
  )
}

export function FormMala({ id }) {
  useLoja()
  if (id && !linha('malas', id)) {
    return (
      <>
        <Cabecalho titulo="Mala" pai="#/malas" />
        <div class="conteudo">
          <Vazio titulo="Mala não encontrada" texto="Pode ter sido apagada, ou os dados ainda estão chegando." />
        </div>
      </>
    )
  }
  return <CorpoFormMala id={id} />
}

function CorpoFormMala({ id }) {
  const existente = id ? linha('malas', id) : null
  const [mid] = useState(() => id || novoId('ma_'))
  const [nome, setNome] = useState(existente ? existente.nome : '')
  const [descricao, setDescricao] = useState(existente ? existente.descricao || '' : '')
  const dentro = existente
    ? linhas('equipamentos')
        .filter((e) => e.malaId === id)
        .sort((a, b) => (ORDEM_CATEGORIA[a.categoria] ?? 99) - (ORDEM_CATEGORIA[b.categoria] ?? 99) || porNome(a, b))
    : []

  const salvar = () => {
    if (!nome.trim()) return toast('Escreva o nome da mala.', { tipo: 'erro' })
    mudar('malas', mid, { nome: nome.trim(), descricao: descricao.trim() })
    toast(existente ? 'Mala salva.' : 'Mala criada.')
    if (existente) voltar('#/malas')
    else substituir('#/mala/' + mid)
  }

  const apagar = async () => {
    const ok = await confirmar({
      titulo: 'Apagar esta mala?',
      texto: dentro.length ? `Os ${dentro.length} equipamentos dela ficam "sem mala" (não são apagados).` : 'Ela está vazia.',
      sim: 'Apagar mala',
      perigo: true,
      icone: <Trash2 size={28} />
    })
    if (!ok) return
    mudarVarias([{ t: 'malas', id: mid, c: { apagado: true } }, ...dentro.map((e) => ({ t: 'equipamentos', id: e.id, c: { malaId: '' } }))])
    toast('Mala apagada.')
    voltar('#/malas')
  }

  return (
    <>
      <Cabecalho titulo={existente ? existente.nome : 'Nova mala'} pai="#/malas" />
      <div class="conteudo">
        <Campo rotulo="Nome">
          <input class="entrada" value={nome} onInput={(e) => setNome(e.currentTarget.value)} maxLength={60} placeholder="Ex.: Mala de câmera" />
        </Campo>
        <Campo rotulo="Descrição (opcional)">
          <input class="entrada" value={descricao} onInput={(e) => setDescricao(e.currentTarget.value)} maxLength={120} placeholder="Ex.: mochila preta grande" />
        </Campo>
        <div class="espaco-topo">
          <Cta icone={<Check size={22} />} onClick={salvar}>
            {existente ? 'Salvar' : 'Criar mala'}
          </Cta>
        </div>

        {existente && (
          <>
            <section class="secao">
              <div class="secao-titulo">
                O que fica nela <small>{plural(dentro.length, 'equipamento', 'equipamentos')}</small>
              </div>
              {dentro.length ? (
                <div class="lista">
                  {dentro.map((e) => (
                    <a class="lista-linha pressiona" key={e.id} href={'#/equipamento/' + e.id}>
                      <Miniatura equip={e} />
                      <span class="cresce">
                        {e.nome}
                        <small>
                          {(CATEGORIA_POR_ID[e.categoria] || {}).nome}
                          {Number(e.qtd) > 1 ? ` · ${e.qtd} unidades` : ''}
                        </small>
                      </span>
                      <ChevronRight size={18} class="mudo" />
                    </a>
                  ))}
                </div>
              ) : (
                <p class="dica">Nenhum equipamento nesta mala. No cadastro de cada equipamento, escolha "Onde fica guardado".</p>
              )}
            </section>

            <section class="secao centro">
              <div class="secao-titulo">Etiqueta</div>
              <QR texto={urlMala(mid)} />
              <p class="dica">Escaneou na diária, aparece só o que tem nesta mala.</p>
              <button type="button" class="botao" onClick={() => ir('#/etiquetas?so=' + mid)}>
                <Printer size={18} /> Imprimir etiqueta
              </button>
            </section>

            <button type="button" class="botao cheio vermelho espaco-topo" onClick={apagar}>
              <Trash2 size={18} /> Apagar mala
            </button>
          </>
        )}
      </div>
    </>
  )
}

/* ---------- kits ---------- */

export function ListaKits() {
  useLoja()
  const kits = linhas('kits').sort(porNome)
  return (
    <>
      <Cabecalho
        titulo="Kits"
        pai="#/mais"
        direita={
          <button type="button" class="redondo pressiona" onClick={() => ir('#/kit/novo')} aria-label="Novo kit">
            <Plus size={22} />
          </button>
        }
      />
      <div class="conteudo">
        <p class="dica">Kit é uma lista pronta pra um tipo de trabalho. Na hora de montar a diária, é só escolher o kit.</p>
        {kits.length ? (
          <div class="lista">
            {kits.map((k) => (
              <a class="lista-linha pressiona" key={k.id} href={'#/kit/' + k.id}>
                <span class="ladrilho pequeno cinza">
                  <Layers size={20} />
                </span>
                <span class="cresce">
                  <span class="item-nome">
                    {k.nome}
                    <Exemplo de={k} />
                  </span>
                  <small>{plural((k.itens || []).length, 'item', 'itens')}</small>
                </span>
                <ChevronRight size={18} class="mudo" />
              </a>
            ))}
          </div>
        ) : (
          <Vazio icone={<Layers size={28} />} titulo="Nenhum kit ainda" texto={'Ex.: "Gastronomia – foto", "Gastronomia – vídeo".'} />
        )}
        <div class="secao">
          <Cta icone={<Plus size={22} />} onClick={() => ir('#/kit/novo')}>
            Novo kit
          </Cta>
        </div>
      </div>
    </>
  )
}

export function FormKit({ id }) {
  useLoja()
  if (id && !linha('kits', id)) {
    return (
      <>
        <Cabecalho titulo="Kit" pai="#/kits" />
        <div class="conteudo">
          <Vazio titulo="Kit não encontrado" texto="Pode ter sido apagado, ou os dados ainda estão chegando." />
        </div>
      </>
    )
  }
  return <CorpoFormKit id={id} />
}

function CorpoFormKit({ id }) {
  const existente = id ? linha('kits', id) : null
  const [kid] = useState(() => id || novoId('kit_'))
  const [nome, setNome] = useState(existente ? existente.nome : '')
  const [itens, setItens] = useState(() => new Map((existente ? existente.itens || [] : []).map((x) => [x.equipId, Math.max(1, Number(x.qtd) || 1)])))
  const [busca, setBusca] = useState('')
  const [soEscolhidos, setSoEscolhidos] = useState(false)
  const termo = normalizar(busca)
  const equips = linhas('equipamentos')
    .filter((e) => (!termo || normalizar(e.nome).includes(termo)) && (!soEscolhidos || itens.has(e.id)))
    .sort((a, b) => (ORDEM_CATEGORIA[a.categoria] ?? 99) - (ORDEM_CATEGORIA[b.categoria] ?? 99) || porNome(a, b))

  const alternar = (e) => {
    const m = new Map(itens)
    if (m.has(e.id)) m.delete(e.id)
    else m.set(e.id, Math.max(1, Number(e.qtd) || 1))
    setItens(m)
  }
  const definir = (eid, q) => {
    const m = new Map(itens)
    m.set(eid, q)
    setItens(m)
  }

  const salvar = () => {
    if (!nome.trim()) return toast('Escreva o nome do kit.', { tipo: 'erro' })
    if (!itens.size) return toast('Escolha pelo menos um equipamento.', { tipo: 'erro' })
    mudar('kits', kid, { nome: nome.trim(), itens: [...itens].map(([equipId, qtd]) => ({ equipId, qtd })) })
    toast(existente ? 'Kit salvo.' : 'Kit criado.')
    voltar('#/kits')
  }
  const apagar = async () => {
    const ok = await confirmar({ titulo: 'Apagar este kit?', texto: 'As diárias já montadas não mudam.', sim: 'Apagar kit', perigo: true, icone: <Trash2 size={28} /> })
    if (!ok) return
    mudar('kits', kid, { apagado: true })
    toast('Kit apagado.')
    voltar('#/kits')
  }

  let categoriaAnterior = null
  return (
    <>
      <Cabecalho titulo={existente ? existente.nome : 'Novo kit'} pai="#/kits" />
      <div class="conteudo">
        <Campo rotulo="Nome do kit">
          <input class="entrada" value={nome} onInput={(e) => setNome(e.currentTarget.value)} maxLength={60} placeholder="Ex.: Gastronomia – foto" />
        </Campo>
        <div class="secao-titulo espaco-topo">
          Equipamentos do kit <small>{plural(itens.size, 'escolhido', 'escolhidos')}</small>
        </div>
        <div class="busca">
          <Search size={18} />
          <input class="entrada" value={busca} onInput={(e) => setBusca(e.currentTarget.value)} placeholder="Buscar" />
        </div>
        <div class="botoes espaco-topo">
          <button type="button" class={'botao pequeno' + (soEscolhidos ? ' laranja' : '')} onClick={() => setSoEscolhidos(!soEscolhidos)}>
            {soEscolhidos ? 'Mostrar todos' : 'Só os escolhidos'}
          </button>
        </div>
        {!linhas('equipamentos').length && <p class="dica">Cadastre os equipamentos primeiro (aba Equipamentos).</p>}
        {equips.map((e) => {
          const titulo = e.categoria !== categoriaAnterior ? (CATEGORIA_POR_ID[e.categoria] || CATEGORIA_POR_ID.outros).nome : null
          categoriaAnterior = e.categoria
          const dentro = itens.has(e.id)
          return (
            <div key={e.id}>
              {titulo && <div class="grupo-topo espaco-topo">{<h3>{titulo}</h3>}</div>}
              <div class={'item kit-linha' + (dentro ? ' ok' : '')}>
                <button type="button" class="item-foto" onClick={() => alternar(e)} aria-label={(dentro ? 'Tirar ' : 'Colocar ') + e.nome}>
                  <span class={'caixinha' + (dentro ? ' marcada' : '')}>{dentro && <Check size={18} />}</span>
                </button>
                <button type="button" class="item-texto" onClick={() => alternar(e)}>
                  <span class="item-nome">{e.nome}</span>
                  <span class="item-sub">
                    <span>{Number(e.qtd) > 1 ? `tem ${e.qtd}` : 'tem 1'}</span>
                  </span>
                </button>
                {dentro ? <Contador valor={itens.get(e.id)} min={1} aoMudar={(q) => definir(e.id, q)} /> : <IconeCategoria categoria={e.categoria} size={20} />}
              </div>
            </div>
          )
        })}
        {existente && (
          <button type="button" class="botao cheio vermelho espaco-topo" onClick={apagar}>
            <Trash2 size={18} /> Apagar kit
          </button>
        )}
        <div class="espaco-rodape" />
      </div>
      <div class="rodape-fixo">
        <Cta icone={<Layers size={22} />} onClick={salvar}>
          {existente ? 'Salvar kit' : 'Criar kit'} · {plural(itens.size, 'item', 'itens')}
        </Cta>
      </div>
    </>
  )
}

/* ---------- devoluções e empréstimos ---------- */

function corSituacao(sit) {
  if (sit.tipo === 'vencida') return 'vermelho'
  if (sit.tipo === 'hoje' || sit.tipo === 'logo') return 'amarelo'
  return ''
}

export function Devolucoes() {
  useLoja()
  const s = pegarSessao()
  const hoje = hojeISO()
  const p = pendenciasGerais({ diarias: linhas('diarias'), itens: linhas('itens'), equipamentos: linhas('equipamentos'), hoje })
  const carimbo = () => ({ por: s.nome, em: Date.now() })
  return (
    <>
      <Cabecalho titulo="Devoluções" pai="#/mais" />
      <div class="conteudo">
        <section class="secao primeira">
          <div class="secao-titulo">
            Pra devolver <small>alugados e emprestados de fora</small>
          </div>
          {p.devolver.length ? (
            p.devolver.map(({ item, diaria, situacao }) => (
              <div class="card devolucao" key={item.id}>
                <strong>{item.nome}</strong>
                <div class="item-sub">
                  <span>de {item.deFora.de}</span>
                  <span>diária {diaria.cliente}</span>
                  <span class={'marca ' + corSituacao(situacao)}>{textoSituacao(situacao)}</span>
                </div>
                <div class="botoes">
                  <button
                    type="button"
                    class="botao pequeno verde"
                    onClick={() => {
                      mudar('itens', item.id, { 'deFora.devolvido': carimbo() })
                      toast(item.nome + ': devolvido.', { acao: () => mudar('itens', item.id, { 'deFora.devolvido': null }) })
                    }}
                  >
                    <Check size={15} /> Devolvido
                  </button>
                  {item.deFora.devolverAte && (
                    <a
                      class="botao pequeno"
                      href={linkAgenda({ titulo: `Devolver ${item.nome} (${item.deFora.de})`, data: item.deFora.devolverAte, detalhes: `Diária ${diaria.cliente} de ${formatarData(diaria.data)}` })}
                      target="_blank"
                      rel="noopener"
                    >
                      <CalendarPlus size={15} /> Lembrar na agenda
                    </a>
                  )}
                </div>
              </div>
            ))
          ) : (
            <div class="card mudo">Nada pra devolver.</div>
          )}
        </section>

        <section class="secao">
          <div class="secao-titulo">
            Emprestados pra alguém <small>equipamentos do estúdio</small>
          </div>
          {p.receber.length ? (
            p.receber.map(({ equip, situacao }) => (
              <div class="card devolucao" key={equip.id}>
                <strong>{equip.nome}</strong>
                <div class="item-sub">
                  <span>com {equip.emprestimo.para}</span>
                  {equip.emprestimo.desde && <span>desde {formatarData(equip.emprestimo.desde)}</span>}
                  <span class={'marca ' + corSituacao(situacao)}>{textoSituacao(situacao)}</span>
                </div>
                <div class="botoes">
                  <button
                    type="button"
                    class="botao pequeno verde"
                    onClick={() => {
                      mudar('equipamentos', equip.id, { 'emprestimo.voltou': carimbo() })
                      toast(equip.nome + ' voltou.', { acao: () => mudar('equipamentos', equip.id, { 'emprestimo.voltou': null }) })
                    }}
                  >
                    <Check size={15} /> Voltou
                  </button>
                  {equip.emprestimo.ate && (
                    <a
                      class="botao pequeno"
                      href={linkAgenda({ titulo: `${equip.nome} volta (${equip.emprestimo.para})`, data: equip.emprestimo.ate })}
                      target="_blank"
                      rel="noopener"
                    >
                      <CalendarPlus size={15} /> Lembrar na agenda
                    </a>
                  )}
                </div>
              </div>
            ))
          ) : (
            <div class="card mudo">Nenhum equipamento emprestado. Pra emprestar, abra o equipamento no cadastro.</div>
          )}
        </section>
      </div>
    </>
  )
}
