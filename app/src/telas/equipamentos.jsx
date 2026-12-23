// Cadastro de equipamentos: lista com busca, formulário com foto,
// empréstimo e o "adicionar vários de uma vez".
import { useState } from 'preact/hooks'
import { ArrowLeftRight, Camera, ChevronRight, ListPlus, Package, Plus, QrCode, Search, Trash2 } from 'lucide-preact'
import { fotoDe, linha, linhaMesmoApagada, linhas, mudar, mudarVarias, novoId, pegarSessao, salvarFoto, useLoja } from '../loja.js'
import { CATEGORIAS, CATEGORIA_POR_ID, TIPOS, expandirCartoes, formatarData, hojeISO, interpretarLista, plural, porNome, somarDias } from '../regras.js'
import { Cabecalho, Campo, Contador, Cta, Exemplo, Folha, IconeCategoria, Miniatura, Pilula, Vazio, comprimirFoto, confirmar, ir, toast, voltar } from '../ui.jsx'
import { normalizar } from './diarias.jsx'

const ORDEM_CATEGORIA = Object.fromEntries(CATEGORIAS.map((c, i) => [c.id, i]))

function opcoesMala() {
  return linhas('malas').sort(porNome)
}

export function ListaEquipamentos() {
  useLoja()
  const [busca, setBusca] = useState('')
  const [modo, setModo] = useState(() => sessionStorage.getItem('modoEquip') || 'categoria')
  const [menu, setMenu] = useState(false)
  const todos = linhas('equipamentos')
  const termo = normalizar(busca)
  const lista = todos.filter((e) => !termo || normalizar(`${e.nome} ${e.serie || ''} ${e.obs || ''}`).includes(termo)).sort(porNome)

  const grupos = new Map()
  for (const e of lista) {
    let gid
    let nome
    if (modo === 'categoria') {
      gid = CATEGORIA_POR_ID[e.categoria] ? e.categoria : 'outros'
      nome = CATEGORIA_POR_ID[gid].nome
    } else {
      const m = e.malaId ? linha('malas', e.malaId) : null
      gid = m ? m.id : '_sem'
      nome = m ? m.nome : 'Sem mala (vai solto)'
    }
    if (!grupos.has(gid)) grupos.set(gid, { id: gid, nome, itens: [] })
    grupos.get(gid).itens.push(e)
  }
  const ordenados = [...grupos.values()].sort((a, b) =>
    modo === 'categoria' ? ORDEM_CATEGORIA[a.id] - ORDEM_CATEGORIA[b.id] : (a.id === '_sem') - (b.id === '_sem') || a.nome.localeCompare(b.nome, 'pt-BR')
  )

  const mudarModo = (m) => {
    setModo(m)
    sessionStorage.setItem('modoEquip', m)
  }

  return (
    <>
      <Cabecalho
        titulo="Equipamentos"
        direita={
          <button type="button" class="redondo pressiona" onClick={() => setMenu(true)} aria-label="Adicionar equipamento">
            <Plus size={22} />
          </button>
        }
      />
      <div class="conteudo">
        {todos.length > 0 && (
          <>
            <div class="busca">
              <Search size={18} />
              <input class="entrada" value={busca} onInput={(e) => setBusca(e.currentTarget.value)} placeholder={`Buscar em ${plural(todos.length, 'equipamento', 'equipamentos')}`} />
            </div>
            <Pilula
              classe="espaco-topo"
              opcoes={[
                { id: 'categoria', nome: 'Por categoria' },
                { id: 'mala', nome: 'Por mala' }
              ]}
              valor={modo}
              aoMudar={mudarModo}
            />
          </>
        )}

        {!todos.length && (
          <Vazio icone={<Package size={28} />} titulo="Nenhum equipamento ainda" texto="Comece pelo cadastro: um por um, com foto, ou vários de uma vez escrevendo a lista.">
            <div class="pilha">
              <Cta icone={<ListPlus size={22} />} onClick={() => ir('#/equipamentos/varios')}>
                Adicionar vários
              </Cta>
              <button type="button" class="botao cheio" onClick={() => ir('#/equipamento/novo')}>
                <Plus size={18} /> Adicionar um
              </button>
            </div>
          </Vazio>
        )}

        {todos.length > 0 && !lista.length && <div class="card mudo centro espaco-topo">Nada com "{busca}".</div>}

        {ordenados.map((g) => (
          <div class="grupo" key={g.id}>
            <div class="grupo-topo">
              <h3>{g.nome}</h3>
              <span class="marca">{g.itens.length}</span>
            </div>
            <div class="lista">
              {g.itens.map((e) => {
                const mala = e.malaId ? linha('malas', e.malaId) : null
                const sub = [
                  Number(e.qtd) > 1 ? `${e.qtd} unidades` : null,
                  modo === 'categoria' ? (mala ? mala.nome : 'sem mala') : (CATEGORIA_POR_ID[e.categoria] || {}).nome,
                  e.tipo === 'bateria' ? 'bateria' : e.tipo === 'cartao' ? 'cartão' : null
                ].filter(Boolean)
                return (
                  <a class="lista-linha pressiona" key={e.id} href={'#/equipamento/' + e.id}>
                    <Miniatura equip={e} />
                    <span class="cresce">
                      <span class="item-nome">
                        {e.nome}
                        <Exemplo de={e} />
                      </span>
                      <small>{sub.join(' · ')}</small>
                    </span>
                    {e.emprestimo && !e.emprestimo.voltou && <span class="marca amarelo">emprestado</span>}
                    <ChevronRight size={18} class="mudo" />
                  </a>
                )
              })}
            </div>
          </div>
        ))}
      </div>

      <Folha aberta={menu} aoFechar={() => setMenu(false)} titulo="Adicionar">
        <div class="lista">
          <button
            type="button"
            class="lista-linha"
            onClick={() => {
              setMenu(false)
              ir('#/equipamento/novo')
            }}
          >
            <Plus size={20} />
            <span class="cresce">
              Um equipamento
              <small>com foto, número de série e observação</small>
            </span>
          </button>
          <button
            type="button"
            class="lista-linha"
            onClick={() => {
              setMenu(false)
              ir('#/equipamentos/varios')
            }}
          >
            <ListPlus size={20} />
            <span class="cresce">
              Vários de uma vez
              <small>um por linha; "x4" no fim vira a quantidade</small>
            </span>
          </button>
        </div>
      </Folha>
    </>
  )
}

/* ---------- formulário ---------- */

export function FormEquipamento({ id }) {
  useLoja()
  if (id && !linhaMesmoApagada('equipamentos', id)) {
    return (
      <>
        <Cabecalho titulo="Equipamento" pai="#/equipamentos" />
        <div class="conteudo">
          <Vazio titulo="Equipamento não encontrado" texto="Pode ter sido apagado, ou os dados ainda estão chegando." />
        </div>
      </>
    )
  }
  return <CorpoFormEquipamento id={id} />
}

function CorpoFormEquipamento({ id }) {
  const existente = id ? linhaMesmoApagada('equipamentos', id) : null
  const [eqId] = useState(() => id || novoId('eq_'))
  const [f, setF] = useState(() =>
    existente
      ? {
          nome: existente.nome || '',
          categoria: existente.categoria || 'outros',
          qtd: Math.max(1, Number(existente.qtd) || 1),
          malaId: existente.malaId || '',
          tipo: existente.tipo || 'normal',
          serie: existente.serie || '',
          obs: existente.obs || ''
        }
      : { nome: '', categoria: 'cameras', qtd: 1, malaId: '', tipo: 'normal', serie: '', obs: '' }
  )
  const [foto, setFoto] = useState(null)
  const [preparandoFoto, setPreparandoFoto] = useState(false)
  const [emprestar, setEmprestar] = useState(null)
  const [erro, setErro] = useState('')
  const fotoAtual = foto || fotoDe(existente)
  const malas = opcoesMala()
  const apagado = existente && existente.apagado

  const campo = (nome) => (e) => setF({ ...f, [nome]: e.currentTarget.value })

  const escolherFoto = async (e) => {
    const arq = e.currentTarget.files && e.currentTarget.files[0]
    e.currentTarget.value = ''
    if (!arq) return
    setPreparandoFoto(true)
    try {
      setFoto(await comprimirFoto(arq))
    } catch (err) {
      toast('Não consegui ler essa foto. Tente outra.', { tipo: 'erro' })
    } finally {
      setPreparandoFoto(false)
    }
  }

  const salvar = async () => {
    setErro('')
    const nome = f.nome.trim()
    if (!nome) return setErro('Escreva o nome do equipamento.')
    const campos = { nome, categoria: f.categoria, qtd: f.tipo === 'cartao' ? 1 : f.qtd, malaId: f.malaId, tipo: f.tipo, serie: f.serie.trim(), obs: f.obs.trim() }
    if (existente) {
      const mudou = {}
      for (const k of Object.keys(campos)) if ((existente[k] ?? '') !== campos[k]) mudou[k] = campos[k]
      if (apagado) mudou.apagado = false
      if (Object.keys(mudou).length) mudar('equipamentos', eqId, mudou)
    } else {
      mudar('equipamentos', eqId, campos)
    }
    if (foto) await salvarFoto(eqId, foto)
    toast(existente ? 'Equipamento salvo.' : nome + ' cadastrado.')
    voltar('#/equipamentos')
  }

  const apagar = async () => {
    const ok = await confirmar({
      titulo: 'Apagar do cadastro?',
      texto: `${existente.nome} sai da lista de equipamentos e dos kits novos. As diárias antigas continuam mostrando o nome.`,
      sim: 'Apagar',
      perigo: true,
      icone: <Trash2 size={28} />
    })
    if (!ok) return
    mudar('equipamentos', eqId, { apagado: true })
    toast(existente.nome + ' apagado.')
    voltar('#/equipamentos')
  }

  const voltouDoEmprestimo = () => {
    mudar('equipamentos', eqId, { 'emprestimo.voltou': { por: pegarSessao().nome, em: Date.now() } })
    toast(existente.nome + ' voltou pro estúdio.')
  }

  const emp = existente && existente.emprestimo && !existente.emprestimo.voltou ? existente.emprestimo : null

  return (
    <>
      <Cabecalho titulo={existente ? existente.nome : 'Novo equipamento'} pai="#/equipamentos" />
      <div class="conteudo">
        {apagado && <div class="card aviso-amarelo">Este equipamento foi apagado do cadastro. Salvar traz ele de volta.</div>}

        <label class="foto-grande pressiona">
          <input type="file" accept="image/*" capture="environment" hidden onChange={escolherFoto} />
          {fotoAtual ? (
            <img src={fotoAtual} alt="" />
          ) : (
            <span class="centro">
              <Camera size={30} />
              <br />
              {preparandoFoto ? 'Preparando a foto…' : 'Tirar foto'}
            </span>
          )}
          {fotoAtual && <span class="foto-trocar">{preparandoFoto ? 'Preparando…' : 'Trocar foto'}</span>}
        </label>

        <Campo rotulo="Nome">
          <input class="entrada" value={f.nome} onInput={campo('nome')} maxLength={80} placeholder="Ex.: Lente 50mm" />
        </Campo>
        <Campo rotulo="Categoria">
          <select
            class="entrada"
            value={f.categoria}
            onChange={(e) => {
              const categoria = e.currentTarget.value
              setF({ ...f, categoria, tipo: categoria === 'cartoes' ? 'cartao' : f.tipo === 'cartao' ? 'normal' : f.tipo })
            }}
          >
            {CATEGORIAS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Tipo">
          <Pilula opcoes={TIPOS.map((t) => ({ id: t.id, nome: t.id === 'cartao' ? 'Cartão' : t.nome }))} valor={f.tipo} aoMudar={(tipo) => setF({ ...f, tipo })} />
        </Campo>
        {f.tipo === 'cartao' && <p class="dica">Cartões são conferidos um por um (Cartão 1, Cartão 2…), pra saber qual está com material de cliente.</p>}
        {f.tipo === 'bateria' && <p class="dica">Baterias aparecem no pós-diária pra lembrar de carregar.</p>}
        {f.tipo !== 'cartao' && (
          <Campo rotulo="Quantidade">
            <Contador valor={f.qtd} min={1} aoMudar={(qtd) => setF({ ...f, qtd })} />
          </Campo>
        )}
        <Campo rotulo="Onde fica guardado">
          <select class="entrada" value={f.malaId} onChange={campo('malaId')}>
            <option value="">Sem mala (vai solto)</option>
            {malas.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome}
              </option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Número de série (opcional)">
          <input class="entrada" value={f.serie} onInput={campo('serie')} maxLength={60} autocomplete="off" />
        </Campo>
        <Campo rotulo="Observação (opcional)">
          <textarea class="entrada baixa" value={f.obs} onInput={campo('obs')} maxLength={300} placeholder="Ex.: a tampa traseira fica no bolso da frente" />
        </Campo>

        {existente && !apagado && (
          <section class="secao">
            <div class="secao-titulo">Empréstimo</div>
            {emp ? (
              <div class="card">
                <div class="linha-flex">
                  <ArrowLeftRight size={18} />
                  <span class="cresce">
                    Está com <strong>{emp.para}</strong>
                    {emp.ate ? ' até ' + formatarData(emp.ate, { semana: true }) : ''}
                  </span>
                </div>
                <button type="button" class="botao verde cheio espaco-topo" onClick={voltouDoEmprestimo}>
                  Voltou pro estúdio
                </button>
              </div>
            ) : (
              <button type="button" class="botao cheio" onClick={() => setEmprestar({ para: '', ate: somarDias(hojeISO(), 7) })}>
                <ArrowLeftRight size={18} /> Emprestar pra alguém
              </button>
            )}
          </section>
        )}

        {existente && !apagado && !f.malaId && (
          <button type="button" class="botao cheio espaco-topo" onClick={() => ir('#/etiquetas?so=' + eqId)}>
            <QrCode size={18} /> Etiqueta QR deste equipamento
          </button>
        )}

        {erro && <p class="texto-erro">{erro}</p>}

        {existente && !apagado && (
          <button type="button" class="botao cheio vermelho espaco-topo" onClick={apagar}>
            <Trash2 size={18} /> Apagar do cadastro
          </button>
        )}
        <div class="espaco-rodape" />
      </div>

      <div class="rodape-fixo">
        <Cta onClick={salvar} disabled={preparandoFoto}>
          {existente ? 'Salvar' : 'Cadastrar'}
        </Cta>
      </div>

      {emprestar && (
        <Folha aberta aoFechar={() => setEmprestar(null)} titulo="Emprestar" texto="Enquanto estiver emprestado, o app avisa se ele entrar numa diária.">
          <Campo rotulo="Pra quem">
            <input class="entrada" value={emprestar.para} onInput={(e) => setEmprestar({ ...emprestar, para: e.currentTarget.value })} maxLength={80} />
          </Campo>
          <Campo rotulo="Até quando">
            <input class="entrada" type="date" value={emprestar.ate} onInput={(e) => setEmprestar({ ...emprestar, ate: e.currentTarget.value })} />
          </Campo>
          <div class="espaco-topo">
            <Cta
              setas={false}
              variante="centro"
              onClick={() => {
                if (!emprestar.para.trim()) return toast('Escreva pra quem.', { tipo: 'erro' })
                mudar('equipamentos', eqId, { emprestimo: { para: emprestar.para.trim(), ate: emprestar.ate, desde: hojeISO(), voltou: null } })
                setEmprestar(null)
                toast('Empréstimo anotado.')
              }}
            >
              Emprestar
            </Cta>
          </div>
        </Folha>
      )}
    </>
  )
}

/* ---------- vários de uma vez ---------- */

export function AdicionarVarios() {
  useLoja()
  const [texto, setTexto] = useState('')
  const [categoria, setCategoria] = useState('cameras')
  const [malaId, setMalaId] = useState('')
  const [tipo, setTipo] = useState('normal')
  const malas = opcoesMala()
  const lista = expandirCartoes(interpretarLista(texto), tipo)

  const salvar = () => {
    if (!lista.length) return
    mudarVarias(
      lista.map((x) => ({
        t: 'equipamentos',
        id: novoId('eq_'),
        c: { nome: x.nome, qtd: x.qtd, categoria, malaId, tipo, serie: '', obs: '' }
      }))
    )
    toast(plural(lista.length, 'equipamento cadastrado', 'equipamentos cadastrados') + '.')
    setTexto('')
  }

  return (
    <>
      <Cabecalho titulo="Adicionar vários" pai="#/equipamentos" />
      <div class="conteudo">
        <p class="dica">
          Escreva um equipamento por linha. "x4" no fim vira a quantidade. Faça uma categoria de cada vez: primeiro as lentes, depois as luzes…
        </p>
        <Campo rotulo="Categoria">
          <select
            class="entrada"
            value={categoria}
            onChange={(e) => {
              const c = e.currentTarget.value
              setCategoria(c)
              setTipo(c === 'cartoes' ? 'cartao' : tipo === 'cartao' ? 'normal' : tipo)
            }}
          >
            {CATEGORIAS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Tipo">
          <Pilula opcoes={TIPOS.map((t) => ({ id: t.id, nome: t.id === 'cartao' ? 'Cartão' : t.nome }))} valor={tipo} aoMudar={setTipo} />
        </Campo>
        <Campo rotulo="Onde fica guardado">
          <select class="entrada" value={malaId} onChange={(e) => setMalaId(e.currentTarget.value)}>
            <option value="">Sem mala (vai solto)</option>
            {malas.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome}
              </option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Lista">
          <textarea
            class="entrada"
            value={texto}
            onInput={(e) => setTexto(e.currentTarget.value)}
            placeholder={tipo === 'cartao' ? 'Cartão SD 128GB x4' : 'Lente 50mm\nBateria x4\nTampa de lente x3'}
            rows={7}
          />
        </Campo>

        {lista.length > 0 && (
          <section class="secao">
            <div class="secao-titulo">
              Vai cadastrar <small>{plural(lista.length, 'item', 'itens')}</small>
            </div>
            <div class="lista">
              {lista.slice(0, 60).map((x, i) => (
                <div class="lista-linha curta" key={i}>
                  <span class="miniatura pequena">
                    <IconeCategoria categoria={categoria} size={18} />
                  </span>
                  <span class="cresce">{x.nome}</span>
                  {x.qtd > 1 && <span class="marca">{x.qtd} un.</span>}
                </div>
              ))}
            </div>
            {lista.length > 60 && <p class="dica centro">…e mais {lista.length - 60}.</p>}
          </section>
        )}
        <div class="espaco-rodape" />
      </div>
      <div class="rodape-fixo">
        <Cta icone={<ListPlus size={22} />} disabled={!lista.length} onClick={salvar}>
          {lista.length ? `Cadastrar ${plural(lista.length, 'item', 'itens')}` : 'Escreva a lista'}
        </Cta>
      </div>
    </>
  )
}
