// Conversa com a ponte (o código do Google dentro da planilha).
// Na prévia, quem responde é um simulador dentro do próprio navegador.

export const URL_PONTE = __PONTE__

export async function chamarPonte(acao, dados = {}) {
  if (__MODO__ === 'previa') {
    const sim = await import('./previa/simulador.js')
    return sim.tratar({ acao, ...dados })
  }
  if (!URL_PONTE) throw new Error('ponte_nao_configurada')
  const controle = new AbortController()
  const limite = setTimeout(() => controle.abort(), 30000)
  try {
    const resp = await fetch(URL_PONTE, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ acao, ...dados }),
      signal: controle.signal,
      redirect: 'follow',
      cache: 'no-store',
      credentials: 'omit'
    })
    if (!resp.ok) throw new Error('http_' + resp.status)
    return await resp.json()
  } finally {
    clearTimeout(limite)
  }
}
