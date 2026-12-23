// Leitor de QR dentro do app e o que acontece quando uma etiqueta é lida:
// abre a diária em andamento já filtrada na mala (ou no equipamento).
import { useEffect, useRef } from 'preact/hooks'
import { Briefcase, ChevronRight, ScanLine } from 'lucide-preact'
import { ehDono, estado, itensDa, linha, linhas, useLoja } from '../loja.js'
import { CATEGORIA_POR_ID, etapaAtual, etapasDa, hojeISO, nomeDoDia, porNome, somarDias } from '../regras.js'
import { Cabecalho, LeitorQR, Miniatura, Vazio, ir, substituir, toast, vibrar } from '../ui.jsx'
import { ordenarDiarias } from './diarias.jsx'

export function Escanear() {
  const ultimo = useRef('')
  const aoLer = (texto) => {
    if (!texto || texto === ultimo.current) return
    ultimo.current = texto
    const i = texto.indexOf('#/')
    const rota = i >= 0 ? texto.slice(i) : ''
    if (/^#\/(m|e)\/[A-Za-z0-9_-]{3,40}$/.test(rota)) {
      vibrar(30)
      substituir(rota)
      return
    }
    if (/^#\/convite\//.test(rota)) {
      toast('Esse QR é um convite de entrada: quem vai entrar escaneia no próprio celular.', { tipo: 'erro', ms: 5000 })
      return
    }
    toast('Esse QR não é uma etiqueta do Checklist.', { tipo: 'erro' })
  }
  return (
    <>
      <Cabecalho titulo="Escanear etiqueta" pai="#/" />
      <div class="conteudo">
        <LeitorQR aoLer={aoLer} />
        <p class="dica centro">Aponte pra etiqueta da mala. Abre a diária em andamento já mostrando só o que tem nela.</p>
        {ehDono() && (
          <button type="button" class="botao cheio" onClick={() => ir('#/malas')}>
            <Briefcase size={18} /> Ver as malas
          </button>
        )}
      </div>
    </>
  )
}

// diárias que podem estar acontecendo agora
function diariasPossiveis() {
  const hoje = hojeISO()
  return ordenarDiarias(linhas('diarias').filter((d) => d.status !== 'concluida' && d.data >= somarDias(hoje, -3) && d.data <= somarDias(hoje, 1)))
}

function escolherDiaria(candidatas) {
  const ultima = localStorage.getItem('ultimaDiaria')
  return candidatas.find((d) => d.id === ultima) || (candidatas.length === 1 ? candidatas[0] : null)
}

function etapaDeConferir(d) {
  const e = etapaAtual(d)
  if (e.tipo !== 'pos') return e.id
  const lista = etapasDa(d).filter((x) => x.tipo !== 'pos')
  return lista[lista.length - 1].id
}

export function AbrirMala({ id }) {
  useLoja()
  const mala = linha('malas', id)
  const candidatas = diariasPossiveis()
  const escolhida = escolherDiaria(candidatas)
  const hoje = hojeISO()

  useEffect(() => {
    if (escolhida) substituir(`#/diaria/${escolhida.id}/${etapaDeConferir(escolhida)}?mala=${encodeURIComponent(id)}`)
  }, [escolhida ? escolhida.id : ''])
  if (escolhida) return null

  if (!mala) {
    return (
      <>
        <Cabecalho titulo="Etiqueta" pai="#/" />
        <div class="conteudo">
          <Vazio
            icone={<Briefcase size={28} />}
            titulo={estado.ultimoOk ? 'Essa mala não existe mais' : 'Buscando os dados…'}
            texto={estado.ultimoOk ? 'A etiqueta é de uma mala que foi apagada do cadastro.' : 'Espere um pouco e escaneie de novo.'}
          />
        </div>
      </>
    )
  }

  const dentro = linhas('equipamentos')
    .filter((e) => e.malaId === id)
    .sort(porNome)

  return (
    <>
      <Cabecalho titulo={mala.nome} pai="#/" />
      <div class="conteudo">
        {candidatas.length > 1 && (
          <section class="secao primeira">
            <div class="secao-titulo">Conferir em qual diária?</div>
            {candidatas.map((d) => (
              <button
                type="button"
                key={d.id}
                class="botao-diaria"
                onClick={() => {
                  localStorage.setItem('ultimaDiaria', d.id)
                  substituir(`#/diaria/${d.id}/${etapaDeConferir(d)}?mala=${encodeURIComponent(id)}`)
                }}
              >
                <CardDiariaSemLink d={d} hoje={hoje} />
              </button>
            ))}
          </section>
        )}
        <section class="secao">
          <div class="secao-titulo">
            O que fica nesta mala <small>{dentro.length}</small>
          </div>
          {!candidatas.length && <p class="dica">Nenhuma diária em andamento. Esta é a lista do cadastro.</p>}
          {dentro.length ? (
            <div class="lista">
              {dentro.map((e) => (
                <div class="lista-linha" key={e.id}>
                  <Miniatura equip={e} />
                  <span class="cresce">
                    {e.nome}
                    <small>
                      {(CATEGORIA_POR_ID[e.categoria] || {}).nome}
                      {Number(e.qtd) > 1 ? ` · ${e.qtd} unidades` : ''}
                    </small>
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div class="card mudo">Nenhum equipamento cadastrado nesta mala.</div>
          )}
        </section>
        <button type="button" class="botao cheio espaco-topo" onClick={() => ir('#/escanear')}>
          <ScanLine size={18} /> Escanear outra
        </button>
      </div>
    </>
  )
}

function CardDiariaSemLink({ d, hoje }) {
  return (
    <div class="card linha-flex">
      <span class="cresce texto-esq">
        <strong>{d.cliente}</strong>
        <small class="mudo bloco">{nomeDoDia(d.data, hoje)}{d.hora ? ' · ' + d.hora : ''}</small>
      </span>
      <ChevronRight size={18} class="mudo" />
    </div>
  )
}

export function AbrirEquipamento({ id }) {
  useLoja()
  const equip = linha('equipamentos', id)
  const candidatas = diariasPossiveis()
  const escolhida = escolherDiaria(candidatas)
  const item = escolhida ? itensDa(escolhida.id).find((i) => i.equipId === id) : null
  const dono = ehDono()

  useEffect(() => {
    if (escolhida && item) substituir(`#/diaria/${escolhida.id}/${etapaDeConferir(escolhida)}?item=${encodeURIComponent(item.id)}`)
    else if (equip && dono) substituir('#/equipamento/' + id)
  }, [escolhida ? escolhida.id : '', item ? item.id : '', equip ? equip.id : ''])
  if ((escolhida && item) || (equip && dono)) return null

  return (
    <>
      <Cabecalho titulo="Etiqueta" pai="#/" />
      <div class="conteudo">
        {equip ? (
          <div class="card linha-flex">
            <Miniatura equip={equip} />
            <span class="cresce">
              <strong>{equip.nome}</strong>
              <small class="mudo bloco">{escolhida ? 'Não está na diária em andamento.' : 'Nenhuma diária em andamento.'}</small>
            </span>
          </div>
        ) : (
          <Vazio titulo={estado.ultimoOk ? 'Esse equipamento não existe mais' : 'Buscando os dados…'} />
        )}
        <button type="button" class="botao cheio espaco-topo" onClick={() => ir('#/escanear')}>
          <ScanLine size={18} /> Escanear outra
        </button>
      </div>
    </>
  )
}


