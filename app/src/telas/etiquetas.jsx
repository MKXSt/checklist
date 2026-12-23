// Folha A4 de etiquetas QR pras malas (e pros equipamentos que viajam soltos).
import { createPortal } from 'preact/compat'
import { useEffect, useState } from 'preact/hooks'
import { Briefcase, Check, Printer } from 'lucide-preact'
import { linhas, useLoja } from '../loja.js'
import { plural, porNome } from '../regras.js'
import { Cabecalho, Cta, IconeCategoria, Pilula, Vazio, gerarQRs, urlEquip, urlMala } from '../ui.jsx'

export function Etiquetas({ so }) {
  useLoja()
  const malas = linhas('malas').sort(porNome)
  const soltos = linhas('equipamentos')
    .filter((e) => !e.malaId)
    .sort(porNome)
  const [sel, setSel] = useState(() => new Set(so ? [so] : malas.map((m) => m.id)))
  const [tamanho, setTamanho] = useState('grande')
  const [svgs, setSvgs] = useState({})

  const alvos = [
    ...malas.filter((m) => sel.has(m.id)).map((m) => ({ id: m.id, nome: m.nome, url: urlMala(m.id) })),
    ...soltos.filter((e) => sel.has(e.id)).map((e) => ({ id: e.id, nome: e.nome, url: urlEquip(e.id) }))
  ]
  const chave = alvos.map((a) => a.url).join('|')

  useEffect(() => {
    let vivo = true
    const urls = chave ? chave.split('|') : []
    gerarQRs(urls)
      .then((lista) => {
        if (!vivo) return
        const m = {}
        urls.forEach((u, i) => {
          m[u] = lista[i]
        })
        setSvgs(m)
      })
      .catch(() => {})
    return () => {
      vivo = false
    }
  }, [chave])

  const alternar = (id) => {
    const s = new Set(sel)
    if (s.has(id)) s.delete(id)
    else s.add(id)
    setSel(s)
  }

  const montarFolha = () => (
    <div class={'folha-impressao ' + tamanho}>
      {alvos.map((a) => (
        <div class="etiqueta" key={a.id}>
          <div class="etiqueta-qr" dangerouslySetInnerHTML={{ __html: svgs[a.url] || '' }} />
          <strong>{a.nome}</strong>
          <small>MAKUBEX · CHECKLIST</small>
        </div>
      ))}
    </div>
  )

  const linhaEscolha = (id, nome, icone) => (
    <button type="button" key={id} class="lista-linha" onClick={() => alternar(id)}>
      <span class={'caixinha' + (sel.has(id) ? ' marcada' : '')}>{sel.has(id) && <Check size={18} />}</span>
      <span class="cresce">{nome}</span>
      {icone}
    </button>
  )

  return (
    <>
      <Cabecalho titulo="Etiquetas QR" pai="#/mais" />
      <div class="conteudo">
        {!malas.length && !soltos.length ? (
          <Vazio icone={<Briefcase size={28} />} titulo="Nada pra etiquetar ainda" texto="Cadastre as malas (Mais → Malas e bolsas) e os equipamentos primeiro." />
        ) : (
          <>
            <p class="dica">Escolha o que vai ganhar etiqueta. Dica: imprima em papel adesivo e cole por fora da mala, num lugar que não raspe.</p>
            <Pilula
              opcoes={[
                { id: 'grande', nome: 'Grande · 12 por folha' },
                { id: 'pequena', nome: 'Pequena · 24' }
              ]}
              valor={tamanho}
              aoMudar={setTamanho}
            />

            {malas.length > 0 && (
              <section class="secao">
                <div class="secao-titulo">Malas e bolsas</div>
                <div class="lista">{malas.map((m) => linhaEscolha(m.id, m.nome, <Briefcase size={18} class="mudo" />))}</div>
              </section>
            )}
            {soltos.length > 0 && (
              <section class="secao">
                <div class="secao-titulo">
                  Equipamentos que vão soltos <small>tripés, fundos…</small>
                </div>
                <div class="lista">{soltos.map((e) => linhaEscolha(e.id, e.nome, <IconeCategoria categoria={e.categoria} size={18} />))}</div>
              </section>
            )}

            {alvos.length > 0 && (
              <section class="secao">
                <div class="secao-titulo">Como vai sair</div>
                <div class="previa-etiquetas">{montarFolha()}</div>
              </section>
            )}
            <div class="espaco-rodape" />
          </>
        )}
      </div>
      {alvos.length > 0 && (
        <div class="rodape-fixo">
          <Cta icone={<Printer size={22} />} onClick={() => window.print()}>
            Imprimir {plural(alvos.length, 'etiqueta', 'etiquetas')}
          </Cta>
        </div>
      )}
      {createPortal(<div id="impressao">{montarFolha()}</div>, document.body)}
    </>
  )
}
