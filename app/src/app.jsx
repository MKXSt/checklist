// Moldura do app: escolhe a tela pela rota (#/...), mostra a barra de baixo,
// os avisos e, na prévia, a faixa com a chave de papel (produtor ou freelancer).
import { useEffect, useState } from 'preact/hooks'
import { useRegisterSW } from 'virtual:pwa-register/preact'
import { ClipboardList, House, LayoutGrid, Lock, Package, RotateCcw, ScanLine, Sparkles } from 'lucide-preact'
import { ehDono, entrar, estado, pegarSessao, sincronizar, useLoja } from './loja.js'
import { Avisos, Cabecalho, Dialogos, Pilula, Vazio, confirmar, ir, substituir, toast, useRota } from './ui.jsx'
import { Entrar } from './telas/entrar.jsx'
import { Inicio } from './telas/inicio.jsx'
import { FormDiaria, ListaDiarias } from './telas/diarias.jsx'
import { Diaria } from './telas/diaria.jsx'
import { AdicionarVarios, FormEquipamento, ListaEquipamentos } from './telas/equipamentos.jsx'
import { Devolucoes, FormKit, FormMala, ListaKits, ListaMalas, Mais } from './telas/mais.jsx'
import { Etiquetas } from './telas/etiquetas.jsx'
import { Ajustes, Acessos, Convites, LugaresVarredura } from './telas/ajustes.jsx'
import { AbrirEquipamento, AbrirMala, Escanear } from './telas/escanear.jsx'

const SO_DONO = new Set(['diarias', 'equipamentos', 'equipamento', 'mais', 'malas', 'mala', 'kits', 'kit', 'devolucoes', 'etiquetas', 'historico', 'ajustes'])

function escolherTela(rota, dono) {
  const [a, b, c] = rota.seg
  if (!dono && (SO_DONO.has(a) || (a === 'diaria' && (b === 'nova' || c === 'editar')))) return <SoDono />
  switch (a) {
    case undefined:
    case 'inicio':
      return <Inicio />
    case 'diarias':
      return <ListaDiarias aba="abertas" />
    case 'historico':
      return <ListaDiarias aba="concluidas" />
    case 'diaria':
      if (b === 'nova') return <FormDiaria />
      if (c === 'editar') return <FormDiaria id={b} />
      return <Diaria id={b} etapaId={c} mala={rota.busca.get('mala')} item={rota.busca.get('item')} />
    case 'equipamentos':
      return b === 'varios' ? <AdicionarVarios /> : <ListaEquipamentos />
    case 'equipamento':
      return <FormEquipamento id={b === 'novo' ? null : b} />
    case 'mais':
      return <Mais />
    case 'malas':
      return <ListaMalas />
    case 'mala':
      return <FormMala id={b === 'nova' ? null : b} />
    case 'kits':
      return <ListaKits />
    case 'kit':
      return <FormKit id={b === 'novo' ? null : b} />
    case 'devolucoes':
      return <Devolucoes />
    case 'etiquetas':
      return <Etiquetas so={rota.busca.get('so')} />
    case 'ajustes':
      if (b === 'convites') return <Convites />
      if (b === 'acessos') return <Acessos />
      if (b === 'varredura') return <LugaresVarredura />
      return <Ajustes />
    case 'escanear':
      return <Escanear />
    case 'm':
      return <AbrirMala id={b} />
    case 'e':
      return <AbrirEquipamento id={b} />
    case 'convite':
      return <Entrar codigoInicial={b} />
    default:
      return <NaoAchei />
  }
}

export function App() {
  useLoja()
  const rota = useRota()
  const sessao = pegarSessao()
  const dono = ehDono()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [rota.caminho])

  if (!estado.pronto) return <div class="app" />

  const tela = !sessao ? <Entrar codigoInicial={rota.seg[0] === 'convite' ? rota.seg[1] : ''} /> : escolherTela(rota, dono)

  return (
    <div class="app">
      {__MODO__ === 'previa' && <FaixaPrevia />}
      <AtualizarApp />
      {tela}
      {sessao && <Navegacao rota={rota} dono={dono} />}
      <Avisos />
      <Dialogos />
    </div>
  )
}

function Navegacao({ rota, dono }) {
  const a = rota.seg[0] || ''
  const abas = dono
    ? [
        { href: '#/', nome: 'Início', Icone: House, ativa: a === '' || a === 'inicio' },
        { href: '#/diarias', nome: 'Diárias', Icone: ClipboardList, ativa: a === 'diarias' || a === 'diaria' || a === 'historico' },
        { href: '#/equipamentos', nome: 'Equipamentos', Icone: Package, ativa: a === 'equipamentos' || a === 'equipamento' },
        { href: '#/mais', nome: 'Mais', Icone: LayoutGrid, ativa: ['mais', 'malas', 'mala', 'kits', 'kit', 'devolucoes', 'etiquetas', 'ajustes'].includes(a) }
      ]
    : [
        { href: '#/', nome: 'Início', Icone: House, ativa: a === '' || a === 'inicio' || a === 'diaria' },
        { href: '#/escanear', nome: 'Escanear', Icone: ScanLine, ativa: a === 'escanear' || a === 'm' || a === 'e' }
      ]
  return (
    <div class="navegacao">
      <nav class="vidro" aria-label="Navegação">
        {abas.map(({ href, nome, Icone, ativa }) => (
          <a key={href} href={href} class={ativa ? 'ativo' : ''} aria-current={ativa ? 'page' : undefined}>
            <Icone size={22} />
            <span>{nome}</span>
          </a>
        ))}
      </nav>
    </div>
  )
}

function AtualizarApp() {
  const {
    needRefresh: [precisa],
    updateServiceWorker
  } = useRegisterSW({
    onRegisteredSW(_url, registro) {
      if (registro) setInterval(() => registro.update().catch(() => {}), 60 * 60 * 1000)
    }
  })
  if (!precisa) return null
  return (
    <div class="faixa-atualizar">
      <Sparkles size={18} />
      <span class="cresce">Tem versão nova. Atualizar?</span>
      <button type="button" class="botao pequeno laranja" onClick={() => updateServiceWorker(true)}>
        Atualizar
      </button>
    </div>
  )
}

function FaixaPrevia() {
  useLoja()
  const [trocando, setTrocando] = useState(false)
  const sessao = pegarSessao()

  const mudarPapel = async (papel) => {
    if (!sessao || sessao.papel === papel || trocando) return
    setTrocando(true)
    try {
      await sincronizar()
      const { codigosPrevia } = await import('./previa/simulador.js')
      const codigos = await codigosPrevia()
      const nome = papel === 'dono' ? localStorage.getItem('meuNome') || 'Produtor' : 'Freela de exemplo'
      const r = await entrar(papel === 'dono' ? codigos.dono : codigos.freela, nome)
      if (r && r.ok) {
        substituir('#/')
        toast(papel === 'dono' ? 'Agora você está vendo como produtor.' : 'Agora você está vendo como freelancer.')
      }
    } finally {
      setTrocando(false)
    }
  }

  const recomecar = async () => {
    const ok = await confirmar({
      titulo: 'Recomeçar a prévia?',
      texto: 'Apaga o que você mexeu nos dados de exemplo e volta tudo pro começo. Só neste celular.',
      sim: 'Recomeçar',
      icone: <RotateCcw size={28} />
    })
    if (!ok) return
    localStorage.setItem('recomecar', '1')
    location.replace(location.pathname + '#/')
    location.reload()
  }

  return (
    <div class="faixa-previa">
      <div class="faixa-linha">
        <span>PRÉVIA · dados de exemplo</span>
        <button type="button" class="botao pequeno" onClick={recomecar}>
          <RotateCcw size={14} /> Recomeçar
        </button>
      </div>
      {sessao && (
        <div class="faixa-linha">
          <span class="faixa-rotulo">Ver como</span>
          <Pilula
            opcoes={[
              { id: 'dono', nome: 'Produtor' },
              { id: 'freela', nome: trocando ? 'Trocando…' : 'Freelancer' }
            ]}
            valor={sessao.papel}
            aoMudar={mudarPapel}
          />
        </div>
      )}
    </div>
  )
}

function SoDono() {
  return (
    <>
      <Cabecalho titulo="Só pros produtores" pai="#/" />
      <div class="conteudo">
        <Vazio icone={<Lock size={28} />} titulo="Essa parte é só pros produtores" texto="Com o convite de freelancer dá pra conferir os itens das diárias e escanear as malas." />
        <button type="button" class="botao cheio" onClick={() => ir('#/')}>
          Voltar pro início
        </button>
      </div>
    </>
  )
}

function NaoAchei() {
  return (
    <>
      <Cabecalho titulo="Não achei" pai="#/" />
      <div class="conteudo">
        <Vazio titulo="Essa tela não existe" texto="O link pode estar errado ou ser de uma versão antiga do app." />
        <button type="button" class="botao cheio" onClick={() => ir('#/')}>
          Voltar pro início
        </button>
      </div>
    </>
  )
}
