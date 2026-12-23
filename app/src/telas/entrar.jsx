// Tela de entrada: ninguém tem senha, todo mundo entra por convite (QR ou código).
import { useRef, useState } from 'preact/hooks'
import { KeyRound, ScanLine, Smartphone } from 'lucide-preact'
import { entrar, pegarSessao } from '../loja.js'
import { Campo, Cta, Folha, LeitorQR, substituir, textoErro, toast } from '../ui.jsx'

const LOGO = import.meta.env.BASE_URL + 'icon-192.png'

function codigoDoTexto(texto) {
  const t = String(texto || '').trim()
  const m = t.match(/#\/convite\/([A-Za-z0-9-]+)/)
  if (m) return m[1]
  const limpo = t.toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (/^(MKX)?[A-Z0-9]{8}$/.test(limpo)) return t
  return ''
}

function ehIphoneSemInstalar() {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent)
  const instalado = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
  return ios && !instalado
}

export function Entrar({ codigoInicial = '' }) {
  const sessao = pegarSessao()
  const [codigo, setCodigo] = useState(codigoInicial || '')
  const [nome, setNome] = useState(() => localStorage.getItem('meuNome') || '')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [lendo, setLendo] = useState(false)
  const lido = useRef(false)

  const enviar = async (cod, nm) => {
    setErro('')
    if (!nm.trim()) {
      setErro(textoErro('nome_obrigatorio'))
      return
    }
    if (!cod.trim()) {
      setErro('Escreva o código do convite ou escaneie o QR.')
      return
    }
    setEnviando(true)
    const r = await entrar(cod, nm.trim())
    setEnviando(false)
    if (r && r.ok) {
      localStorage.setItem('meuNome', nm.trim())
      substituir('#/')
      toast(r.papel === 'dono' ? `Pronto, ${r.nome}! Você entrou como produtor.` : `Pronto, ${r.nome}! Você entrou pra conferir os equipamentos.`)
    } else {
      setErro(textoErro(r && r.erro))
    }
  }

  const entrarNaPrevia = async (papel) => {
    const { codigosPrevia } = await import('../previa/simulador.js')
    const c = await codigosPrevia()
    const cod = papel === 'dono' ? c.dono : c.freela
    setCodigo(cod)
    enviar(cod, nome)
  }

  const aoLer = (texto) => {
    if (lido.current) return
    const c = codigoDoTexto(texto)
    if (!c) {
      toast('Esse QR não é um convite do Checklist.', { tipo: 'erro' })
      return
    }
    lido.current = true
    setLendo(false)
    setCodigo(c)
    if (nome.trim()) enviar(c, nome)
    else setErro('Agora escreva seu nome e toque em Entrar.')
  }

  return (
    <div class="entrar">
      <img class="logo" src={LOGO} alt="" width="92" height="92" />
      <h1>Checklist MakubeX Studio</h1>
      <p>
        {sessao
          ? `Este celular já entrou como ${sessao.nome}. Entrar com outro convite troca o acesso deste celular.`
          : 'Pra entrar, use o convite que você recebeu da MakubeX: escaneie o QR ou digite o código.'}
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          enviar(codigo, nome)
        }}
      >
        <Campo rotulo="Seu nome">
          <input
            class="entrada"
            value={nome}
            onInput={(e) => setNome(e.currentTarget.value)}
            autocomplete="name"
            maxLength={40}
            placeholder="Como vai aparecer nas conferências"
          />
        </Campo>
        <Campo rotulo="Código do convite">
          <input
            class="entrada"
            value={codigo}
            onInput={(e) => setCodigo(e.currentTarget.value)}
            placeholder="MKX-XXXX-XXXX"
            autocapitalize="characters"
            autocomplete="off"
            spellcheck={false}
          />
        </Campo>
        {erro && <p class="texto-erro">{erro}</p>}
        <div class="pilha">
          <Cta type="submit" disabled={enviando} icone={<KeyRound size={22} />}>
            {enviando ? 'Entrando…' : 'Entrar'}
          </Cta>
          <button
            type="button"
            class="botao cheio"
            onClick={() => {
              lido.current = false
              setLendo(true)
            }}
          >
            <ScanLine size={18} /> Escanear o QR do convite
          </button>
        </div>
      </form>

      {__MODO__ === 'previa' && (
        <div class="card previa-entrar">
          <strong>Prévia</strong>
          <p class="pequeno texto-2">Escreva seu nome e escolha como quer ver o app. Os dados são de exemplo e ficam só neste celular.</p>
          <div class="botoes">
            <button type="button" class="botao laranja" onClick={() => entrarNaPrevia('dono')} disabled={enviando}>
              Entrar como produtor
            </button>
            <button type="button" class="botao" onClick={() => entrarNaPrevia('freela')} disabled={enviando}>
              Como freelancer
            </button>
          </div>
        </div>
      )}

      {ehIphoneSemInstalar() && (
        <div class="dica-instalar">
          <Smartphone size={18} />
          <span>No iPhone: instale primeiro (Compartilhar → Adicionar à Tela de Início), abra pelo ícone e entre por lá. O login do Safari não passa pro ícone.</span>
        </div>
      )}

      <Folha aberta={lendo} aoFechar={() => setLendo(false)} titulo="Escaneie o convite">
        {lendo && <LeitorQR aoLer={aoLer} />}
      </Folha>
    </div>
  )
}
