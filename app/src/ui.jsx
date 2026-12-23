// Peças de tela usadas em vários lugares: cabeçalho, janelas, botões, avisos,
// navegação, QR, câmera e foto.
import { useEffect, useRef, useState } from 'preact/hooks'
import QRCode from 'qrcode'
import {
  Aperture, BatteryCharging, Box, Cable, Camera, Check, ChevronLeft, ChevronsRight, Drone, Focus, Info, Lightbulb,
  MemoryStick, Mic, Minus, Plus, TriangleAlert, Utensils, Wrench, X
} from 'lucide-preact'
import { estado, fotoDe, limparAviso, qtdNaFila, useLoja } from './loja.js'
import { CATEGORIA_POR_ID } from './regras.js'

/* ---------- navegação (rotas com #) ---------- */

let profundidade = 0
let proximaMudanca = null

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    if (proximaMudanca === 'avanco') profundidade++
    else if (proximaMudanca !== 'troca') profundidade = Math.max(0, profundidade - 1)
    proximaMudanca = null
  })
  document.addEventListener(
    'click',
    (e) => {
      const a = e.target && e.target.closest ? e.target.closest('a[href^="#/"]') : null
      if (a && a.getAttribute('href') !== location.hash) proximaMudanca = 'avanco'
    },
    true
  )
}

const comCerquilha = (d) => (d.startsWith('#') ? d : '#' + d)

export function ir(destino) {
  const alvo = comCerquilha(destino)
  if (location.hash === alvo) return
  proximaMudanca = 'avanco'
  location.hash = alvo
}

export function substituir(destino) {
  const alvo = comCerquilha(destino)
  if (location.hash === alvo) return
  proximaMudanca = 'troca'
  location.replace(alvo)
}

export function voltar(pai = '#/') {
  if (profundidade > 0) history.back()
  else substituir(pai)
}

export function lerRota(hash) {
  const sem = String(hash || '').replace(/^#\/?/, '')
  const [caminho, busca = ''] = sem.split('?')
  const seg = caminho
    .split('/')
    .filter(Boolean)
    .map((s) => {
      try {
        return decodeURIComponent(s)
      } catch (e) {
        return s
      }
    })
  return { caminho, seg, busca: new URLSearchParams(busca) }
}

export function useRota() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const f = () => setHash(location.hash)
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  return lerRota(hash)
}

export function urlApp() {
  return location.origin + location.pathname.replace(/index\.html$/, '')
}
export const urlMala = (id) => urlApp() + '#/m/' + id
export const urlEquip = (id) => urlApp() + '#/e/' + id
export const urlConvite = (codigo) => urlApp() + '#/convite/' + codigo

/* ---------- ícones das categorias ---------- */

const ICONES_CATEGORIA = { Camera, Aperture, Drone, Mic, Lightbulb, Focus, BatteryCharging, MemoryStick, Cable, Utensils, Wrench, Box }

export function IconeCategoria({ categoria, size = 22 }) {
  const c = CATEGORIA_POR_ID[categoria] || CATEGORIA_POR_ID.outros
  const I = ICONES_CATEGORIA[c.icone] || Box
  return <I size={size} />
}

/* ---------- peças de tela ---------- */

export function Cabecalho({ titulo, pai, direita }) {
  return (
    <header class="cabecalho">
      {pai ? (
        <button type="button" class="redondo pressiona" onClick={() => voltar(pai)} aria-label="Voltar">
          <ChevronLeft size={22} />
        </button>
      ) : (
        <span />
      )}
      <h1>{titulo}</h1>
      {direita || <span />}
    </header>
  )
}

export function Folha({ aberta, aoFechar, perigo, titulo, texto, icone, children, classe }) {
  useEffect(() => {
    if (!aberta) return
    const antes = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = antes
    }
  }, [aberta])
  if (!aberta) return null
  return (
    <>
      <div class="fundo-escuro" onClick={aoFechar} />
      <div class={'folha' + (perigo ? ' perigo' : '') + (classe ? ' ' + classe : '')} role="dialog" aria-modal="true">
        <div class="folha-alca" />
        {aoFechar && (
          <button type="button" class="folha-fechar" onClick={aoFechar} aria-label="Fechar">
            <X size={20} />
          </button>
        )}
        {icone && <div class="folha-icone">{icone}</div>}
        {titulo && <h2>{titulo}</h2>}
        {texto && <p class="folha-texto">{texto}</p>}
        {children}
      </div>
    </>
  )
}

export function Cta({ icone, children, onClick, disabled, variante, setas = true, type = 'button' }) {
  return (
    <button type={type} class={'cta pressiona' + (variante ? ' ' + variante : '') + (icone ? '' : ' sem-icone')} onClick={onClick} disabled={disabled}>
      {icone && <span class="cta-icone">{icone}</span>}
      <span class="cta-texto">{children}</span>
      {setas && (
        <span class="cta-setas" aria-hidden="true">
          <ChevronsRight size={22} />
        </span>
      )}
    </button>
  )
}

export function Pilula({ opcoes, valor, aoMudar, classe }) {
  return (
    <div class={'pilula' + (classe ? ' ' + classe : '')} role="tablist">
      {opcoes.map((o) => (
        <button type="button" key={o.id} role="tab" aria-selected={o.id === valor} class={o.id === valor ? 'ativo' : ''} onClick={() => aoMudar(o.id)}>
          {o.icone}
          {o.nome}
          {o.conta !== undefined && <span class="pilula-conta">{o.conta}</span>}
        </button>
      ))}
    </div>
  )
}

export function SeloSync() {
  useLoja()
  const n = qtdNaFila()
  const esperando = n ? ` · ${n} esperando` : ''
  if (!estado.online || estado.erro === 'sem_internet') {
    return (
      <span class="selo">
        <span class="ponto vermelho" />
        Sem internet{esperando}
      </span>
    )
  }
  if (estado.enviando) {
    return (
      <span class="selo">
        <span class="ponto laranja pulsa" />
        Enviando…
      </span>
    )
  }
  if (estado.erro === 'ocupado') {
    return (
      <span class="selo">
        <span class="ponto laranja pulsa" />
        Planilha ocupada, tentando de novo{esperando}
      </span>
    )
  }
  if (estado.erro) {
    return (
      <span class="selo" title={textoErro(estado.erro)}>
        <span class="ponto vermelho" />
        Planilha com erro{esperando}
      </span>
    )
  }
  if (n) {
    return (
      <span class="selo">
        <span class="ponto laranja" />
        {n} esperando
      </span>
    )
  }
  if (!estado.ultimoOk) {
    return (
      <span class="selo">
        <span class="ponto laranja pulsa" />
        Conectando…
      </span>
    )
  }
  return (
    <span class="selo">
      <span class="ponto" />
      Sincronizado
    </span>
  )
}

export function Regua({ feitos, total, titulo }) {
  const pct = total ? Math.round((feitos / total) * 100) : 0
  const completa = total > 0 && feitos >= total
  return (
    <div class="regua">
      <div class="regua-cabeca">
        <span>{titulo}</span>
        <SeloSync />
      </div>
      <div class="regua-numero">
        <strong>{feitos}</strong>
        <span>de {total}</span>
      </div>
      <div class="regua-trilho" aria-hidden="true">
        <div class={'regua-cheio' + (completa ? ' completa' : '')} style={{ width: pct + '%' }} />
        <div class="regua-marcador" style={{ left: pct + '%' }} />
      </div>
      <div class="regua-pe">
        <span>{completa ? 'tudo conferido' : `faltam ${total - feitos}`}</span>
        <span>{pct}%</span>
      </div>
    </div>
  )
}

export function Contador({ valor, min = 0, max = 999, aoMudar, grande, rotulo }) {
  return (
    <div class={'contador' + (grande ? ' grande' : '')}>
      <button type="button" class="redondo pressiona" onClick={() => aoMudar(Math.max(min, valor - 1))} disabled={valor <= min} aria-label="Menos">
        <Minus size={18} />
      </button>
      <output>{rotulo !== undefined ? rotulo : valor}</output>
      <button type="button" class="redondo pressiona" onClick={() => aoMudar(Math.min(max, valor + 1))} disabled={valor >= max} aria-label="Mais">
        <Plus size={18} />
      </button>
    </div>
  )
}

export function Miniatura({ equip, categoria }) {
  const foto = fotoDe(equip)
  return <span class="miniatura">{foto ? <img src={foto} alt="" loading="lazy" /> : <IconeCategoria categoria={categoria || (equip && equip.categoria)} />}</span>
}

export function Exemplo({ de }) {
  return de && de.exemplo ? <span class="etiqueta-exemplo">EXEMPLO</span> : null
}

export function Vazio({ icone, titulo, texto, children }) {
  return (
    <div class="vazio">
      {icone && <div class="folha-icone">{icone}</div>}
      {titulo && <h2>{titulo}</h2>}
      {texto && <p>{texto}</p>}
      {children}
    </div>
  )
}

export function Campo({ rotulo, dica, children }) {
  return (
    <label class="campo">
      <span>{rotulo}</span>
      {children}
      {dica && <small class="dica">{dica}</small>}
    </label>
  )
}

/* ---------- avisos rápidos ---------- */

let toastAtual = null
let timerToast = null
const ouvintesToast = new Set()
const avisarToast = () => ouvintesToast.forEach((f) => f(toastAtual))

export function toast(texto, { acao, rotulo, tipo, ms = 3200 } = {}) {
  toastAtual = { texto, acao, rotulo, tipo, id: Math.random() }
  avisarToast()
  clearTimeout(timerToast)
  timerToast = setTimeout(fecharToast, acao ? Math.max(ms, 6000) : ms)
}

function fecharToast() {
  clearTimeout(timerToast)
  toastAtual = null
  avisarToast()
}

export function Avisos() {
  const [t, setT] = useState(toastAtual)
  useEffect(() => {
    ouvintesToast.add(setT)
    return () => ouvintesToast.delete(setT)
  }, [])
  useLoja()
  if (estado.aviso) {
    return (
      <div class="aviso-flutuante" role="alert">
        <Info size={20} />
        <span class="cresce">{estado.aviso}</span>
        <button type="button" class="botao pequeno" onClick={limparAviso}>
          OK
        </button>
      </div>
    )
  }
  if (!t) return null
  return (
    <div class={'aviso-flutuante' + (t.tipo === 'erro' ? ' erro' : '')} role="status" key={t.id}>
      {t.tipo === 'erro' ? <TriangleAlert size={20} /> : <Check size={20} />}
      <span class="cresce">{t.texto}</span>
      {t.acao && (
        <button
          type="button"
          class="botao pequeno"
          onClick={() => {
            t.acao()
            fecharToast()
          }}
        >
          {t.rotulo || 'Desfazer'}
        </button>
      )}
    </div>
  )
}

/* ---------- perguntas de confirmação ---------- */

let dialogo = null
const ouvintesDialogo = new Set()

export function confirmar({ titulo, texto, sim = 'Confirmar', nao = 'Cancelar', perigo = false, icone = null }) {
  return new Promise((resolve) => {
    if (dialogo) dialogo.resolve(false)
    dialogo = { titulo, texto, sim, nao, perigo, icone, resolve }
    ouvintesDialogo.forEach((f) => f(dialogo))
  })
}

export function Dialogos() {
  const [d, setD] = useState(dialogo)
  useEffect(() => {
    ouvintesDialogo.add(setD)
    return () => ouvintesDialogo.delete(setD)
  }, [])
  if (!d) return null
  const fechar = (v) => {
    d.resolve(v)
    dialogo = null
    ouvintesDialogo.forEach((f) => f(null))
  }
  return (
    <Folha aberta aoFechar={() => fechar(false)} perigo={d.perigo} titulo={d.titulo} texto={d.texto} icone={d.icone}>
      <div class="pilha">
        <Cta variante={d.perigo ? 'perigo centro' : 'centro'} setas={false} onClick={() => fechar(true)}>
          {d.sim}
        </Cta>
        <button type="button" class="botao cheio" onClick={() => fechar(false)}>
          {d.nao}
        </button>
      </div>
    </Folha>
  )
}

/* ---------- celular: vibrar e tela acesa ---------- */

export function vibrar(ms = 12) {
  try {
    if (navigator.vibrate) navigator.vibrate(ms)
  } catch (e) {
    /* nem todo celular vibra */
  }
}

export function useTelaAcesa(ativo) {
  useEffect(() => {
    if (!ativo || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return
    let trava = null
    let vivo = true
    const pedir = async () => {
      try {
        trava = await navigator.wakeLock.request('screen')
      } catch (e) {
        /* bateria fraca ou não permitido */
      }
    }
    const aoVoltar = () => {
      if (vivo && document.visibilityState === 'visible') pedir()
    }
    pedir()
    document.addEventListener('visibilitychange', aoVoltar)
    return () => {
      vivo = false
      document.removeEventListener('visibilitychange', aoVoltar)
      if (trava) trava.release().catch(() => {})
    }
  }, [ativo])
}

/* ---------- foto ---------- */

function carregarImagem(arquivo) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(arquivo)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = (e) => {
      URL.revokeObjectURL(url)
      reject(e)
    }
    img.src = url
  })
}

// Foto do celular -> JPEG de ~640 px e uns 50 KB
export async function comprimirFoto(arquivo, lado = 640) {
  let img = null
  try {
    img = await createImageBitmap(arquivo, { imageOrientation: 'from-image' })
  } catch (e) {
    img = await carregarImagem(arquivo)
  }
  const esc = Math.min(1, lado / Math.max(img.width, img.height))
  const w = Math.max(1, Math.round(img.width * esc))
  const h = Math.max(1, Math.round(img.height * esc))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  c.getContext('2d').drawImage(img, 0, 0, w, h)
  let q = 0.72
  let url = c.toDataURL('image/jpeg', q)
  while (url.length > 90000 && q > 0.35) {
    q -= 0.1
    url = c.toDataURL('image/jpeg', q)
  }
  return url
}

/* ---------- QR ---------- */

export function useQR(texto) {
  const [svg, setSvg] = useState('')
  useEffect(() => {
    let vivo = true
    if (!texto) return
    QRCode.toString(texto, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } })
      .then((s) => vivo && setSvg(s))
      .catch(() => {})
    return () => {
      vivo = false
    }
  }, [texto])
  return svg
}

export function QR({ texto, classe = 'qr-caixa' }) {
  const svg = useQR(texto)
  return <div class={classe} dangerouslySetInnerHTML={{ __html: svg }} />
}

export function gerarQRs(textos) {
  return Promise.all(textos.map((t) => QRCode.toString(t, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' })))
}

const ERROS_CAMERA = {
  NotAllowedError: 'A câmera está bloqueada pra este app. Libere a câmera nas configurações do navegador e tente de novo.',
  NotFoundError: 'Não achei câmera neste aparelho.',
  NotReadableError: 'Outro app está usando a câmera. Feche ele e tente de novo.'
}

export function LeitorQR({ aoLer }) {
  const video = useRef(null)
  const [erro, setErro] = useState('')
  const aoLerRef = useRef(aoLer)
  aoLerRef.current = aoLer
  useEffect(() => {
    let scanner = null
    let vivo = true
    if (!window.isSecureContext) {
      setErro('A câmera só funciona no endereço oficial do app (com https).')
      return
    }
    import('qr-scanner')
      .then(({ default: QrScanner }) => {
        if (!vivo || !video.current) return
        scanner = new QrScanner(video.current, (r) => aoLerRef.current(r && typeof r === 'object' ? r.data : r), {
          returnDetailedScanResult: true,
          preferredCamera: 'environment',
          maxScansPerSecond: 6,
          onDecodeError: () => {}
        })
        return scanner.start()
      })
      .catch((e) => {
        if (!vivo) return
        const nome = (e && e.name) || ''
        setErro(ERROS_CAMERA[nome] || (String(e).includes('not found') ? ERROS_CAMERA.NotFoundError : 'Não consegui abrir a câmera. Toque em "Permitir" quando o celular perguntar.'))
      })
    return () => {
      vivo = false
      if (scanner) {
        scanner.stop()
        scanner.destroy()
      }
    }
  }, [])
  return (
    <div class="leitor">
      <video ref={video} playsInline muted />
      {!erro && <div class="leitor-mira" />}
      {erro && <div class="leitor-erro">{erro}</div>}
    </div>
  )
}

/* ---------- textos de erro da planilha ---------- */

const ERROS = {
  sem_internet: 'Sem internet agora. Tente de novo quando a internet voltar.',
  convite_invalido: 'Esse convite não vale: venceu, já foi usado ou foi trocado por um novo. Peça outro.',
  bloqueado: 'Muitas tentativas erradas. Espere 10 minutos e tente de novo.',
  nome_obrigatorio: 'Escreva seu nome.',
  so_dono: 'Só os produtores podem fazer isso.',
  sem_acesso: 'Seu acesso foi tirado. Peça um convite novo.',
  acesso_vencido: 'Seu acesso venceu. Peça um convite novo.',
  falha_interna: 'A planilha deu erro. Tente de novo daqui a pouco.',
  ocupado: 'A planilha está ocupada com outro celular. Tente de novo em alguns segundos.',
  planilha_com_erro: 'Alguém mexeu à mão na planilha e estragou uma linha. Nada foi gravado. Avise o Jorge.',
  planilha_sem_configurar: 'A planilha ainda não foi configurada. Avise o Jorge.',
  pedido_grande: 'Isso ficou grande demais pra enviar de uma vez.',
  ponte_nao_configurada: 'O app ainda não está ligado à planilha.'
}

export const textoErro = (codigo) => ERROS[codigo] || 'Não deu certo. Tente de novo.'
