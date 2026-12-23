// Ajustes: convites, quem tem acesso, lugares da varredura e a planilha.
import { useEffect, useState } from 'preact/hooks'
import { ArrowDown, ArrowUp, ChevronRight, Copy, ExternalLink, MessageCircle, Plus, RefreshCw, Share2, Sheet, ShieldCheck, Trash2, UserMinus, UserPlus, Users } from 'lucide-preact'
import { estado, linha, linhas, mudar, novoId, pedir, sincronizar, useLoja } from '../loja.js'
import { LUGARES_PADRAO, formatarData, formatarHora, hojeISO, linkWhatsApp, plural, tempoRelativo } from '../regras.js'
import { Cabecalho, Campo, Cta, Pilula, QR, SeloSync, Vazio, confirmar, toast, textoErro, urlConvite, voltar } from '../ui.jsx'

const quando = (ms) => (ms ? `${formatarData(hojeISO(ms), { semana: true })} às ${formatarHora(ms)}` : '')

export function Ajustes() {
  useLoja()
  const atualizar = async () => {
    await sincronizar()
    toast(estado.erro ? textoErro(estado.erro) : 'Dados atualizados.', { tipo: estado.erro ? 'erro' : undefined })
  }
  const abrirPlanilha = () => {
    if (__PLANILHA__) window.open(__PLANILHA__, '_blank', 'noopener')
    else toast('Na versão oficial, abre a planilha do Drive com todos os dados.')
  }
  return (
    <>
      <Cabecalho titulo="Ajustes" pai="#/mais" />
      <div class="conteudo">
        <div class="lista">
          <a class="lista-linha pressiona" href="#/ajustes/convites">
            <span class="ladrilho pequeno cinza">
              <UserPlus size={20} />
            </span>
            <span class="cresce">
              Convidar pessoas
              <small>freelancer ou outro produtor, por QR</small>
            </span>
            <ChevronRight size={18} class="mudo" />
          </a>
          <a class="lista-linha pressiona" href="#/ajustes/acessos">
            <span class="ladrilho pequeno cinza">
              <Users size={20} />
            </span>
            <span class="cresce">
              Quem tem acesso
              <small>tirar alguém ou todos os freelancers</small>
            </span>
            <ChevronRight size={18} class="mudo" />
          </a>
          <a class="lista-linha pressiona" href="#/ajustes/varredura">
            <span class="ladrilho pequeno cinza">
              <ShieldCheck size={20} />
            </span>
            <span class="cresce">
              Lugares da varredura
              <small>o que olhar antes de sair do local</small>
            </span>
            <ChevronRight size={18} class="mudo" />
          </a>
          <button type="button" class="lista-linha pressiona" onClick={abrirPlanilha}>
            <span class="ladrilho pequeno cinza">
              <Sheet size={20} />
            </span>
            <span class="cresce">
              Abrir a planilha
              <small>onde os dados ficam guardados (não editar à mão)</small>
            </span>
            <ExternalLink size={18} class="mudo" />
          </button>
        </div>

        <section class="secao">
          <div class="card">
            <div class="linha-flex">
              <span class="cresce">Sincronização</span>
              <SeloSync />
            </div>
            <p class="mudo pequeno">
              Neste celular: {plural(linhas('equipamentos').length, 'equipamento', 'equipamentos')} e {plural(linhas('diarias').length, 'diária', 'diárias')}.
              {estado.ultimoOk ? ` Última conversa com a planilha: ${tempoRelativo(estado.ultimoOk)}.` : ''}
            </p>
            <button type="button" class="botao pequeno" onClick={atualizar}>
              <RefreshCw size={15} /> Buscar agora
            </button>
          </div>
        </section>
      </div>
    </>
  )
}

/* ---------- convites ---------- */

export function Convites() {
  useLoja()
  const [dias, setDias] = useState('0')
  const [gerado, setGerado] = useState(null)
  const [gerando, setGerando] = useState(false)
  const [ativos, setAtivos] = useState(null)
  const [erro, setErro] = useState('')

  const carregar = async () => {
    const r = await pedir('convite_atual')
    if (r && r.ok) {
      setAtivos(r.convites)
      setErro('')
    } else setErro(textoErro(r && r.erro))
  }
  useEffect(() => {
    carregar()
  }, [])

  const gerar = async (papel) => {
    if (papel === 'dono') {
      const ok = await confirmar({
        titulo: 'Convite de produtor?',
        texto: 'Produtor pode tudo: cadastro, diárias, convites e tirar acessos. Esse convite vale 24 horas e entra um celular só.',
        sim: 'Gerar convite de produtor',
        icone: <ShieldCheck size={28} />
      })
      if (!ok) return
    } else if (ativos && ativos.some((c) => c.papel === 'freela')) {
      const ok = await confirmar({
        titulo: 'Trocar o convite de freelancer?',
        texto: 'O QR anterior para de funcionar. Quem já entrou com ele continua até o prazo acabar.',
        sim: 'Gerar convite novo',
        icone: <RefreshCw size={28} />
      })
      if (!ok) return
    }
    setGerando(true)
    const r = await pedir('convite_gerar', { papel, dias: Number(dias) })
    setGerando(false)
    if (r && r.ok) {
      setGerado(r.convite)
      carregar()
    } else {
      toast(textoErro(r && r.erro), { tipo: 'erro' })
    }
  }

  return (
    <>
      <Cabecalho titulo="Convidar" pai="#/ajustes" />
      <div class="conteudo">
        {gerado ? (
          <ConviteGerado c={gerado} aoFechar={() => setGerado(null)} />
        ) : (
          <>
            <section class="secao primeira">
              <div class="secao-titulo">Freelancer ou assistente</div>
              <div class="card">
                <p class="pequeno texto-2">Só confere: marca os itens, faz a varredura, escaneia malas e registra ocorrência. Não mexe no cadastro.</p>
                <Campo rotulo="Vale até">
                  <Pilula
                    opcoes={[
                      { id: '0', nome: 'Hoje' },
                      { id: '7', nome: '7 dias' },
                      { id: '30', nome: '30 dias' }
                    ]}
                    valor={dias}
                    aoMudar={setDias}
                  />
                </Campo>
                <div class="espaco-topo">
                  <Cta icone={<UserPlus size={22} />} onClick={() => gerar('freela')} disabled={gerando}>
                    {gerando ? 'Gerando…' : 'Gerar convite de freelancer'}
                  </Cta>
                </div>
              </div>
            </section>

            <section class="secao">
              <div class="secao-titulo">Outro produtor</div>
              <button type="button" class="botao cheio" onClick={() => gerar('dono')} disabled={gerando}>
                <ShieldCheck size={18} /> Gerar convite de produtor (24 horas, 1 celular)
              </button>
              <p class="dica">Use quando um produtor trocar de celular ou precisar entrar num aparelho novo.</p>
            </section>

            <section class="secao">
              <div class="secao-titulo">Convites valendo agora</div>
              {erro && <div class="card mudo">{erro}</div>}
              {!erro && !ativos && <div class="card mudo">Carregando…</div>}
              {ativos && !ativos.length && <div class="card mudo">Nenhum convite valendo.</div>}
              {ativos &&
                ativos.map((c) => (
                  <button type="button" class="pendencia cheio texto-esq" key={c.codigo} onClick={() => setGerado(c)}>
                    <span class="ladrilho pequeno cinza">{c.papel === 'dono' ? <ShieldCheck size={20} /> : <UserPlus size={20} />}</span>
                    <span class="cresce">
                      <span class="item-nome">{c.papel === 'dono' ? 'Produtor' : 'Freelancer'}</span>
                      <span class="item-sub">
                        <span>{c.codigo}</span>
                        <span>até {quando(c.validoAte)}</span>
                        <span>{plural(c.usos || 0, 'uso', 'usos')}</span>
                      </span>
                    </span>
                    <ChevronRight size={18} class="mudo" />
                  </button>
                ))}
            </section>
          </>
        )}
      </div>
    </>
  )
}

function ConviteGerado({ c, aoFechar }) {
  const url = urlConvite(c.codigo)
  const papel = c.papel === 'dono' ? 'produtor' : 'freelancer'
  const mensagem = `Convite pro Checklist MakubeX Studio (${papel}). Abra no celular: ${url} — ou digite o código ${c.codigo}. Vale até ${quando(c.validoAte)}.`
  const compartilhar = async () => {
    try {
      await navigator.share({ title: 'Convite do Checklist MakubeX Studio', text: mensagem })
    } catch (e) {
      /* cancelou */
    }
  }
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(mensagem)
      toast('Convite copiado.')
    } catch (e) {
      toast('Não consegui copiar. Mostre o QR na tela.', { tipo: 'erro' })
    }
  }
  return (
    <div class="centro convite-gerado">
      <p class="texto-2">Convite de {papel}. Quem vai entrar escaneia este QR com a câmera do celular.</p>
      <QR texto={url} />
      <div class="codigo-grande">{c.codigo}</div>
      <p class="mudo pequeno">
        Vale até {quando(c.validoAte)}
        {c.papel === 'dono' ? ' · entra 1 celular' : ''}
      </p>
      <div class="botoes espaco-topo">
        {typeof navigator !== 'undefined' && navigator.share && (
          <button type="button" class="botao" onClick={compartilhar}>
            <Share2 size={16} /> Enviar
          </button>
        )}
        <a class="botao" href={linkWhatsApp(mensagem)} target="_blank" rel="noopener">
          <MessageCircle size={16} /> WhatsApp
        </a>
        <button type="button" class="botao" onClick={copiar}>
          <Copy size={16} /> Copiar
        </button>
      </div>
      <p class="dica">No iPhone, a pessoa instala o app primeiro (Compartilhar → Adicionar à Tela de Início) e escaneia o convite de dentro dele.</p>
      <button type="button" class="botao cheio espaco-topo" onClick={aoFechar}>
        Pronto
      </button>
    </div>
  )
}

/* ---------- quem tem acesso ---------- */

export function Acessos() {
  useLoja()
  const [lista, setLista] = useState(null)
  const [erro, setErro] = useState('')
  const carregar = async () => {
    const r = await pedir('acessos_listar')
    if (r && r.ok) {
      setLista(r.acessos)
      setErro('')
    } else setErro(textoErro(r && r.erro))
  }
  useEffect(() => {
    carregar()
  }, [])

  const tirar = async (a) => {
    const ok = await confirmar({
      titulo: `Tirar ${a.nome}?`,
      texto: 'O celular dessa pessoa perde o acesso na próxima vez que falar com a planilha.',
      sim: 'Tirar acesso',
      perigo: true,
      icone: <UserMinus size={28} />
    })
    if (!ok) return
    const r = await pedir('acesso_tirar', { acessoId: a.id })
    if (r && r.ok) toast(`${a.nome} não tem mais acesso.`)
    else toast(textoErro(r && r.erro), { tipo: 'erro' })
    carregar()
  }

  const tirarFreelas = async () => {
    const ok = await confirmar({
      titulo: 'Tirar todos os freelancers?',
      texto: 'Todos os celulares de freelancer perdem o acesso. Os produtores continuam.',
      sim: 'Tirar todos',
      perigo: true,
      icone: <UserMinus size={28} />
    })
    if (!ok) return
    const r = await pedir('acesso_tirar', { todosFreelas: true })
    if (r && r.ok) toast(r.tirados ? `${plural(r.tirados, 'freelancer tirado', 'freelancers tirados')}.` : 'Nenhum freelancer com acesso.')
    else toast(textoErro(r && r.erro), { tipo: 'erro' })
    carregar()
  }

  const donos = (lista || []).filter((a) => a.papel === 'dono')
  const freelas = (lista || []).filter((a) => a.papel !== 'dono')
  const linhaAcesso = (a) => (
    <div class="lista-linha" key={a.id}>
      <span class="cresce">
        {a.nome}
        {a.eu && <span class="marca laranja espaco-esq">este celular</span>}
        <small>
          entrou {formatarData(hojeISO(a.criadoEm))}
          {a.validoAte ? ` · vale até ${quando(a.validoAte)}` : ''}
          {a.ultimoUso ? ` · usou ${tempoRelativo(a.ultimoUso)}` : ''}
        </small>
      </span>
      {!a.eu && (
        <button type="button" class="botao pequeno vermelho" onClick={() => tirar(a)}>
          Tirar
        </button>
      )}
    </div>
  )

  return (
    <>
      <Cabecalho titulo="Quem tem acesso" pai="#/ajustes" />
      <div class="conteudo">
        {erro && <div class="card mudo">{erro}</div>}
        {!erro && !lista && <div class="card mudo">Carregando…</div>}
        {lista && (
          <>
            <section class="secao primeira">
              <div class="secao-titulo">
                Produtores <small>{donos.length}</small>
              </div>
              <div class="lista">{donos.map(linhaAcesso)}</div>
            </section>
            <section class="secao">
              <div class="secao-titulo">
                Freelancers <small>{freelas.length}</small>
              </div>
              {freelas.length ? <div class="lista">{freelas.map(linhaAcesso)}</div> : <div class="card mudo">Nenhum freelancer com acesso agora.</div>}
            </section>
            {freelas.length > 0 && (
              <div class="secao">
                <Cta variante="perigo" icone={<UserMinus size={22} />} onClick={tirarFreelas}>
                  Tirar todos os freelancers
                </Cta>
              </div>
            )}
          </>
        )}
      </div>
    </>
  )
}

/* ---------- lugares da varredura ---------- */

export function LugaresVarredura() {
  useLoja()
  const cfg = linha('config', 'varredura')
  const [lugares, setLugares] = useState(() => (cfg && Array.isArray(cfg.lugares) && cfg.lugares.length ? cfg.lugares : LUGARES_PADRAO).map((l) => ({ ...l, dica: l.dica || '' })))

  const mudarLugar = (i, campo, valor) => {
    const novo = lugares.slice()
    novo[i] = { ...novo[i], [campo]: valor }
    setLugares(novo)
  }
  const mover = (i, d) => {
    const j = i + d
    if (j < 0 || j >= lugares.length) return
    const novo = lugares.slice()
    ;[novo[i], novo[j]] = [novo[j], novo[i]]
    setLugares(novo)
  }
  const salvar = () => {
    const limpos = lugares.map((l) => ({ id: l.id, nome: l.nome.trim(), dica: (l.dica || '').trim() })).filter((l) => l.nome)
    if (!limpos.length) return toast('Deixe pelo menos um lugar.', { tipo: 'erro' })
    mudar('config', 'varredura', { lugares: limpos })
    toast('Lugares da varredura salvos.')
    voltar('#/ajustes')
  }

  return (
    <>
      <Cabecalho titulo="Varredura do local" pai="#/ajustes" />
      <div class="conteudo">
        <p class="dica">No fim de cada set, o app pede pra olhar cada um destes lugares antes de ir embora.</p>
        {lugares.map((l, i) => (
          <div class="card lugar" key={l.id}>
            <Campo rotulo={`Lugar ${i + 1}`}>
              <input class="entrada" value={l.nome} onInput={(e) => mudarLugar(i, 'nome', e.currentTarget.value)} maxLength={60} />
            </Campo>
            <Campo rotulo="Lembrete (opcional)">
              <input class="entrada" value={l.dica} onInput={(e) => mudarLugar(i, 'dica', e.currentTarget.value)} maxLength={80} placeholder="Ex.: carregadores ficam plugados" />
            </Campo>
            <div class="botoes espaco-topo">
              <button type="button" class="botao pequeno" onClick={() => mover(i, -1)} disabled={i === 0} aria-label="Subir">
                <ArrowUp size={15} />
              </button>
              <button type="button" class="botao pequeno" onClick={() => mover(i, 1)} disabled={i === lugares.length - 1} aria-label="Descer">
                <ArrowDown size={15} />
              </button>
              <button type="button" class="botao pequeno vermelho" onClick={() => setLugares(lugares.filter((_, j) => j !== i))}>
                <Trash2 size={15} /> Tirar
              </button>
            </div>
          </div>
        ))}
        <button type="button" class="botao cheio espaco-topo" onClick={() => setLugares([...lugares, { id: novoId('lg_'), nome: '', dica: '' }])}>
          <Plus size={18} /> Adicionar lugar
        </button>
        <div class="espaco-rodape" />
      </div>
      <div class="rodape-fixo">
        <Cta onClick={salvar}>Salvar lugares</Cta>
      </div>
    </>
  )
}
