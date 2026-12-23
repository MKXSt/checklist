// Lista de diárias, card de diária e o formulário de montar/editar diária.
import { useEffect, useState } from 'preact/hooks'
import {
  CalendarDays, Check, ChevronRight, CircleCheck, Clapperboard, HardDrive, MapPin, PackagePlus, Plus, Search, Trash2, TriangleAlert,
  Truck, Warehouse, X
} from 'lucide-preact'
import { itensDa, linha, linhaMesmoApagada, linhas, mudarVarias, novoId, pegarSessao, useLoja } from '../loja.js'
import {
  CATEGORIAS, avisosDaLista, etapaAtual, etapasDa, hojeISO, juntarKits, nomeDoDia, pendenciasPos, plural, porNome, resumoEtapa, somarDias
} from '../regras.js'
import { Cabecalho, Campo, Contador, Cta, Exemplo, Folha, IconeCategoria, Pilula, Vazio, ir, substituir, toast, voltar } from '../ui.jsx'

export const ICONE_ETAPA = { saida: Truck, set: Clapperboard, volta: Warehouse, pos: HardDrive }

export function ordenarDiarias(lista) {
  return lista.slice().sort((a, b) => String(a.data).localeCompare(String(b.data)) || String(a.hora || '').localeCompare(String(b.hora || '')))
}

export const normalizar = (t) =>
  String(t || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

function progressoPos(itens) {
  const p = pendenciasPos(itens)
  let total = 0
  let feitos = 0
  for (const c of p.cartoes) {
    total += 2
    if (c.pos && c.pos.descarregado) feitos++
    if (c.pos && c.pos.backup) feitos++
  }
  for (const b of p.baterias) {
    total++
    if (b.pos && b.pos.carregado) feitos++
  }
  for (const f of p.deFora) {
    total++
    if (f.deFora.devolvido) feitos++
  }
  return { feitos, total }
}

export function CardDiaria({ d, hoje }) {
  const itens = itensDa(d.id)
  const locais = (d.locais || []).map((l) => l.nome).filter(Boolean).join(' · ')
  let Icone
  let ladrilho = ''
  let rotulo
  let feitos
  let total
  if (d.status === 'concluida') {
    Icone = CircleCheck
    ladrilho = 'verde'
    const nOc = itens.filter((i) => i.ocorrencia && i.ocorrencia.tipo).length
    rotulo = `Concluída · ${plural(itens.length, 'item', 'itens')}${nOc ? ' · ' + plural(nOc, 'ocorrência', 'ocorrências') : ''}`
    feitos = total = 1
  } else {
    const e = etapaAtual(d)
    Icone = ICONE_ETAPA[e.tipo]
    if (d.data > hoje) ladrilho = 'cinza'
    if (e.tipo === 'pos') {
      ;({ feitos, total } = progressoPos(itens))
      rotulo = 'Pós-diária'
    } else {
      const r = resumoEtapa(itens, e.id, etapasDa(d))
      feitos = r.prontos
      total = r.total
      rotulo = e.nome
    }
  }
  const pct = total ? Math.round((feitos / total) * 100) : 100
  return (
    <a class="diaria-card pressiona" href={'#/diaria/' + d.id}>
      <div class="diaria-topo">
        <span class={'ladrilho ' + ladrilho}>
          <Icone size={24} />
        </span>
        <div class="cresce">
          <div class="diaria-sub">
            {nomeDoDia(d.data, hoje)}
            {d.hora ? ' · ' + d.hora : ''}
          </div>
          <div class="diaria-nome corta">
            {d.cliente}
            <Exemplo de={d} />
          </div>
          {locais && <div class="diaria-sub corta">{locais}</div>}
        </div>
        <ChevronRight size={20} class="mudo" />
      </div>
      <div class="diaria-progresso">
        <span>{rotulo}</span>
        {d.status !== 'concluida' && (
          <>
            <div class="barra">
              <div class={pct >= 100 ? 'completa' : ''} style={{ width: pct + '%' }} />
            </div>
            <span>
              {feitos}/{total}
            </span>
          </>
        )}
      </div>
    </a>
  )
}

export function ListaDiarias({ aba: abaInicial }) {
  useLoja()
  const [aba, setAba] = useState(abaInicial)
  useEffect(() => setAba(abaInicial), [abaInicial])
  const hoje = hojeISO()
  const todas = linhas('diarias')
  const abertas = ordenarDiarias(todas.filter((d) => d.status !== 'concluida'))
  const concluidas = ordenarDiarias(todas.filter((d) => d.status === 'concluida')).reverse()
  const lista = aba === 'abertas' ? abertas : concluidas
  return (
    <>
      <Cabecalho
        titulo={abaInicial === 'concluidas' ? 'Histórico' : 'Diárias'}
        pai={abaInicial === 'concluidas' ? '#/mais' : null}
        direita={
          <button type="button" class="redondo pressiona" onClick={() => ir('#/diaria/nova')} aria-label="Nova diária">
            <Plus size={22} />
          </button>
        }
      />
      <div class="conteudo">
        <Pilula
          opcoes={[
            { id: 'abertas', nome: 'Abertas', conta: abertas.length },
            { id: 'concluidas', nome: 'Concluídas', conta: concluidas.length }
          ]}
          valor={aba}
          aoMudar={setAba}
        />
        <div class="secao">
          {lista.length ? (
            lista.map((d) => <CardDiaria key={d.id} d={d} hoje={hoje} />)
          ) : (
            <Vazio
              icone={<CalendarDays size={28} />}
              titulo={aba === 'abertas' ? 'Nenhuma diária aberta' : 'Nenhuma diária concluída ainda'}
              texto={aba === 'abertas' ? 'Monte a próxima diária, de preferência na véspera.' : 'As diárias concluídas ficam guardadas aqui.'}
            />
          )}
        </div>
        {aba === 'abertas' && (
          <div class="secao">
            <Cta icone={<Plus size={22} />} onClick={() => ir('#/diaria/nova')}>
              Nova diária
            </Cta>
          </div>
        )}
      </div>
    </>
  )
}

/* ---------- montar ou editar diária ---------- */

// Na edição, reconstrói o que foi ajustado à mão em cima dos kits
function ajustesIniciais(existente, itensExist, kits, porId) {
  const extras = new Map()
  const removidos = new Set()
  if (!existente) return { extras, removidos }
  const base = juntarKits(
    kits.filter((k) => (existente.kits || []).includes(k.id)),
    porId
  )
  const atuais = new Map()
  for (const it of itensExist) if (it.equipId && !it.deFora) atuais.set(it.equipId, Math.max(1, Number(it.qtd) || 1))
  for (const [eid, q] of atuais) if (base.get(eid) !== q) extras.set(eid, q)
  for (const eid of base.keys()) if (!atuais.has(eid)) removidos.add(eid)
  return { extras, removidos }
}

export function FormDiaria({ id }) {
  useLoja()
  if (id && !linha('diarias', id)) {
    return (
      <>
        <Cabecalho titulo="Editar diária" pai="#/diarias" />
        <div class="conteudo">
          <Vazio titulo="Diária não encontrada" texto="Ela pode ter sido apagada, ou os dados ainda estão chegando." />
        </div>
      </>
    )
  }
  return <CorpoFormDiaria id={id} />
}

function CorpoFormDiaria({ id }) {
  const s = pegarSessao()
  const existente = id ? linha('diarias', id) : null
  const hoje = hojeISO()
  const itensExist = id ? itensDa(id) : []

  // equipamentos do cadastro + os que já estão na diária (mesmo se apagados do cadastro)
  const porId = new Map(linhas('equipamentos').map((e) => [e.id, e]))
  for (const it of itensExist) {
    if (it.equipId && !it.deFora && !porId.has(it.equipId)) {
      porId.set(it.equipId, { id: it.equipId, nome: it.nome, categoria: it.categoria, malaId: it.malaId, tipo: it.tipo, qtd: it.qtd, foraDoCadastro: true })
    }
  }
  const kits = linhas('kits').sort(porNome)

  const [f, setF] = useState(() =>
    existente
      ? {
          cliente: existente.cliente || '',
          data: existente.data || hoje,
          hora: existente.hora || '',
          obs: existente.obs || '',
          locais: (existente.locais && existente.locais.length ? existente.locais : [{ id: 'l1', nome: '' }]).map((l) => ({ ...l }))
        }
      : { cliente: '', data: somarDias(hoje, 1), hora: '', obs: '', locais: [{ id: 'l1', nome: '' }] }
  )
  const [kitsSel, setKitsSel] = useState(() => (existente ? (existente.kits || []).slice() : []))
  const [aj, setAj] = useState(() => ajustesIniciais(existente, itensExist, kits, porId))
  const [fora, setFora] = useState(() =>
    itensExist.filter((i) => i.deFora).map((i) => ({ id: i.id, nome: i.nome, qtd: i.qtd || 1, de: i.deFora.de || '', devolverAte: i.deFora.devolverAte || '' }))
  )
  const [escolher, setEscolher] = useState(false)
  const [busca, setBusca] = useState('')
  const [novoFora, setNovoFora] = useState(null)
  const [erro, setErro] = useState('')

  const mapaKits = juntarKits(
    kits.filter((k) => kitsSel.includes(k.id)),
    porId
  )
  const final = new Map()
  for (const [eid, q] of mapaKits) if (!aj.removidos.has(eid)) final.set(eid, aj.extras.has(eid) ? aj.extras.get(eid) : q)
  for (const [eid, q] of aj.extras) if (!aj.removidos.has(eid) && porId.has(eid)) final.set(eid, q)
  const avisos = avisosDaLista(final, porId, hoje)
  const totalItens = final.size + fora.length

  const campo = (nome) => (e) => setF({ ...f, [nome]: e.currentTarget.value })

  const alternarKit = (k) => {
    if (kitsSel.includes(k.id)) {
      setKitsSel(kitsSel.filter((x) => x !== k.id))
    } else {
      setKitsSel([...kitsSel, k.id])
      const removidos = new Set(aj.removidos)
      for (const it of k.itens || []) removidos.delete(it.equipId)
      setAj({ ...aj, removidos })
    }
  }
  const definirQtd = (eid, q) => {
    const extras = new Map(aj.extras)
    extras.set(eid, q)
    setAj({ ...aj, extras })
  }
  const tirar = (eid) => {
    const extras = new Map(aj.extras)
    extras.delete(eid)
    const removidos = new Set(aj.removidos)
    removidos.add(eid)
    setAj({ extras, removidos })
  }
  const colocar = (eid) => {
    const extras = new Map(aj.extras)
    if (!mapaKits.has(eid)) extras.set(eid, extras.get(eid) || 1)
    const removidos = new Set(aj.removidos)
    removidos.delete(eid)
    setAj({ extras, removidos })
  }

  const salvar = () => {
    setErro('')
    if (!f.cliente.trim()) return setErro('Escreva o cliente (ou um nome pra diária).')
    if (!f.data) return setErro('Escolha a data.')
    if (!totalItens) return setErro('A diária precisa de pelo menos um item: escolha um kit ou adicione equipamentos.')
    const did = id || novoId('di_')
    const locais = f.locais.map((l, i) => ({ id: l.id || 'l' + (i + 1), nome: l.nome.trim() })).filter((l, i) => l.nome || i === 0)
    const campos = { cliente: f.cliente.trim(), data: f.data, hora: f.hora || '', obs: f.obs.trim(), locais, kits: kitsSel }
    if (!existente) Object.assign(campos, { status: 'aberta', encerradas: {}, varreduras: {}, criadaPor: s.nome, criadaEm: Date.now() })
    const ops = [{ t: 'diarias', id: did, c: campos }]

    const atuais = new Map(itensExist.filter((i) => i.equipId && !i.deFora).map((i) => [i.equipId, i]))
    for (const [eid, q] of final) {
      const ex = atuais.get(eid)
      if (ex) {
        if ((Number(ex.qtd) || 1) !== q) ops.push({ t: 'itens', id: ex.id, c: { qtd: q } })
        atuais.delete(eid)
      } else {
        const e = porId.get(eid)
        ops.push({
          t: 'itens',
          id: novoId('it_'),
          c: { diariaId: did, equipId: eid, nome: e.nome, categoria: e.categoria || 'outros', malaId: e.malaId || '', tipo: e.tipo || 'normal', qtd: q, conf: {} }
        })
      }
    }
    for (const ex of atuais.values()) ops.push({ t: 'itens', id: ex.id, c: { apagado: true } })

    const foraExist = new Map(itensExist.filter((i) => i.deFora).map((i) => [i.id, i]))
    for (const x of fora) {
      const ex = x.id && foraExist.get(x.id)
      if (ex) {
        ops.push({ t: 'itens', id: ex.id, c: { nome: x.nome, qtd: x.qtd, 'deFora.de': x.de, 'deFora.devolverAte': x.devolverAte } })
        foraExist.delete(x.id)
      } else {
        ops.push({
          t: 'itens',
          id: novoId('it_'),
          c: { diariaId: did, equipId: null, nome: x.nome, categoria: 'outros', malaId: '', tipo: 'normal', qtd: x.qtd, conf: {}, deFora: { de: x.de, devolverAte: x.devolverAte, devolvido: null } }
        })
      }
    }
    for (const ex of foraExist.values()) ops.push({ t: 'itens', id: ex.id, c: { apagado: true } })

    mudarVarias(ops)
    toast(existente ? 'Diária atualizada.' : 'Diária criada.')
    if (existente) voltar('#/diaria/' + did)
    else substituir('#/diaria/' + did)
  }

  // lista final agrupada por mala
  const grupos = new Map()
  for (const [eid, q] of final) {
    const e = porId.get(eid)
    const m = e.malaId ? linhaMesmoApagada('malas', e.malaId) : null
    const gid = m && !m.apagado ? m.id : '_soltos'
    if (!grupos.has(gid)) grupos.set(gid, { nome: m && !m.apagado ? m.nome : 'Soltos (sem mala)', itens: [] })
    grupos.get(gid).itens.push({ e, q })
  }
  const listaGrupos = [...grupos.entries()].sort((a, b) => (a[0] === '_soltos') - (b[0] === '_soltos') || a[1].nome.localeCompare(b[1].nome, 'pt-BR'))

  // escolher equipamentos
  const termo = normalizar(busca)
  const cadastro = linhas('equipamentos')
    .filter((e) => !termo || normalizar(e.nome).includes(termo))
    .sort(porNome)

  return (
    <>
      <Cabecalho titulo={existente ? 'Editar diária' : 'Nova diária'} pai={existente ? '#/diaria/' + id : '#/diarias'} />
      <div class="conteudo">
        <Campo rotulo="Cliente">
          <input class="entrada" value={f.cliente} onInput={campo('cliente')} placeholder="Ex.: nome do restaurante" maxLength={80} />
        </Campo>
        <div class="duas-colunas">
          <Campo rotulo={'Data · ' + (f.data ? nomeDoDia(f.data, hoje) : '')}>
            <input class="entrada" type="date" value={f.data} onInput={campo('data')} />
          </Campo>
          <Campo rotulo="Hora (opcional)">
            <input class="entrada" type="time" value={f.hora} onInput={campo('hora')} />
          </Campo>
        </div>

        {f.locais.map((l, i) => (
          <Campo key={l.id || i} rotulo={f.locais.length > 1 ? `Local ${i + 1} (set ${i + 1})` : 'Local'}>
            <div class="linha-flex">
              <input
                class="entrada"
                value={l.nome}
                placeholder="Endereço ou nome do lugar"
                maxLength={120}
                onInput={(e) => {
                  const locais = f.locais.slice()
                  locais[i] = { ...locais[i], nome: e.currentTarget.value }
                  setF({ ...f, locais })
                }}
              />
              {i > 0 && (
                <button type="button" class="redondo" aria-label="Tirar este local" onClick={() => setF({ ...f, locais: f.locais.filter((_, j) => j !== i) })}>
                  <X size={18} />
                </button>
              )}
            </div>
          </Campo>
        ))}
        {f.locais.length < 4 && (
          <button
            type="button"
            class="botao pequeno espaco-topo"
            onClick={() => setF({ ...f, locais: [...f.locais, { id: 'l' + Date.now().toString(36), nome: '' }] })}
          >
            <MapPin size={16} /> Outro local no mesmo dia
          </button>
        )}

        <div class="secao">
          <div class="secao-titulo">
            Kits <small>toque pra colocar ou tirar</small>
          </div>
          {kits.length ? (
            <div class="chips">
              {kits.map((k) => (
                <button type="button" key={k.id} class={'chip' + (kitsSel.includes(k.id) ? ' ativo' : '')} onClick={() => alternarKit(k)}>
                  {kitsSel.includes(k.id) && <Check size={16} />}
                  {k.nome}
                  <span class="conta">{(k.itens || []).length}</span>
                </button>
              ))}
            </div>
          ) : (
            <p class="dica">Nenhum kit ainda. Dá pra criar em Mais → Kits, ou adicionar os equipamentos um por um aqui embaixo.</p>
          )}
        </div>

        {avisos.length > 0 && (
          <div class="card aviso-amarelo">
            {avisos.map((a) => (
              <div class="linha-flex pequeno" key={a.equipId + a.tipo}>
                <TriangleAlert size={16} />
                <span>{a.texto}</span>
              </div>
            ))}
          </div>
        )}

        <div class="secao">
          <div class="secao-titulo">
            Vai levar <small>{plural(totalItens, 'item', 'itens')}</small>
          </div>
          {listaGrupos.map(([gid, g]) => (
            <div class="grupo" key={gid}>
              <div class="grupo-topo">
                <h3>{g.nome}</h3>
              </div>
              <div class="lista">
                {g.itens
                  .sort((a, b) => porNome(a.e, b.e))
                  .map(({ e, q }) => (
                    <div class="lista-linha" key={e.id}>
                      <span class="cresce">
                        {e.nome}
                        {e.emprestimo && !e.emprestimo.voltou && <span class="marca amarelo espaco-esq">emprestado</span>}
                        {e.foraDoCadastro && <small>apagado do cadastro</small>}
                      </span>
                      <Contador valor={q} min={1} aoMudar={(n) => definirQtd(e.id, n)} />
                      <button type="button" class="redondo" aria-label={'Tirar ' + e.nome} onClick={() => tirar(e.id)}>
                        <Trash2 size={17} />
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          ))}

          {fora.length > 0 && (
            <div class="grupo">
              <div class="grupo-topo">
                <h3>De fora (alugados e emprestados)</h3>
              </div>
              <div class="lista">
                {fora.map((x, i) => (
                  <div class="lista-linha" key={x.id || i}>
                    <button type="button" class="cresce texto-esq" onClick={() => setNovoFora({ ...x, indice: i })}>
                      {x.nome}
                      {x.qtd > 1 ? ` (${x.qtd})` : ''}
                      <small>
                        de {x.de || '?'}
                        {x.devolverAte ? ' · devolver até ' + nomeDoDia(x.devolverAte, hoje).toLowerCase() : ''}
                      </small>
                    </button>
                    <button type="button" class="redondo" aria-label={'Tirar ' + x.nome} onClick={() => setFora(fora.filter((_, j) => j !== i))}>
                      <Trash2 size={17} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div class="botoes espaco-topo">
            <button type="button" class="botao" onClick={() => setEscolher(true)}>
              <Plus size={18} /> Equipamento
            </button>
            <button type="button" class="botao" onClick={() => setNovoFora({ nome: '', qtd: 1, de: '', devolverAte: somarDias(f.data || hoje, 1) })}>
              <PackagePlus size={18} /> Item de fora
            </button>
          </div>
        </div>

        <Campo rotulo="Observação (opcional)">
          <textarea class="entrada baixa" value={f.obs} onInput={campo('obs')} maxLength={500} placeholder="Ex.: chegar 30 min antes, estacionar nos fundos" />
        </Campo>

        {erro && <p class="texto-erro">{erro}</p>}
        <div class="espaco-rodape" />
      </div>

      <div class="rodape-fixo">
        <Cta icone={<Check size={22} />} onClick={salvar}>
          {existente ? 'Salvar mudanças' : `Criar diária · ${plural(totalItens, 'item', 'itens')}`}
        </Cta>
      </div>

      <Folha aberta={escolher} aoFechar={() => setEscolher(false)} titulo="Adicionar equipamento">
        <div class="busca">
          <Search size={18} />
          <input class="entrada" value={busca} onInput={(e) => setBusca(e.currentTarget.value)} placeholder="Buscar no cadastro" />
        </div>
        <div class="lista espaco-topo">
          {cadastro.length ? (
            cadastro.map((e) => {
              const dentro = final.has(e.id)
              return (
                <button type="button" key={e.id} class="lista-linha" onClick={() => (dentro ? tirar(e.id) : colocar(e.id))}>
                  <span class="miniatura pequena">
                    <IconeCategoria categoria={e.categoria} size={18} />
                  </span>
                  <span class="cresce">
                    {e.nome}
                    <small>{(CATEGORIAS.find((c) => c.id === e.categoria) || {}).nome}</small>
                  </span>
                  <span class={'caixinha' + (dentro ? ' marcada' : '')}>{dentro && <Check size={18} />}</span>
                </button>
              )
            })
          ) : (
            <p class="dica centro">Nada no cadastro com esse nome.</p>
          )}
        </div>
        <div class="espaco-topo">
          <button type="button" class="botao cheio laranja" onClick={() => setEscolher(false)}>
            Pronto
          </button>
        </div>
      </Folha>

      {novoFora && (
        <FolhaDeFora
          valor={novoFora}
          aoFechar={() => setNovoFora(null)}
          aoSalvar={(x) => {
            if (x.indice !== undefined) {
              const lista = fora.slice()
              const { indice, ...resto } = x
              lista[indice] = resto
              setFora(lista)
            } else {
              setFora([...fora, x])
            }
            setNovoFora(null)
          }}
        />
      )}
    </>
  )
}

function FolhaDeFora({ valor, aoFechar, aoSalvar }) {
  const [x, setX] = useState(valor)
  const [erro, setErro] = useState('')
  const salvar = () => {
    if (!x.nome.trim()) return setErro('Escreva o nome do item.')
    if (!x.de.trim()) return setErro('Escreva de quem é (locadora ou pessoa).')
    aoSalvar({ ...x, nome: x.nome.trim(), de: x.de.trim() })
  }
  return (
    <Folha aberta aoFechar={aoFechar} titulo="Alugado ou emprestado de fora" texto="Entra na conferência como os outros e aparece nas devoluções.">
      <Campo rotulo="Item">
        <input class="entrada" value={x.nome} onInput={(e) => setX({ ...x, nome: e.currentTarget.value })} maxLength={80} placeholder="Ex.: luz alugada" />
      </Campo>
      <Campo rotulo="Quantidade">
        <Contador valor={x.qtd} min={1} aoMudar={(n) => setX({ ...x, qtd: n })} />
      </Campo>
      <Campo rotulo="De quem">
        <input class="entrada" value={x.de} onInput={(e) => setX({ ...x, de: e.currentTarget.value })} maxLength={80} placeholder="Locadora ou pessoa" />
      </Campo>
      <Campo rotulo="Devolver até">
        <input class="entrada" type="date" value={x.devolverAte} onInput={(e) => setX({ ...x, devolverAte: e.currentTarget.value })} />
      </Campo>
      {erro && <p class="texto-erro">{erro}</p>}
      <div class="espaco-topo">
        <Cta onClick={salvar} setas={false} variante="centro">
          {valor.indice !== undefined ? 'Salvar' : 'Adicionar'}
        </Cta>
      </div>
    </Folha>
  )
}
