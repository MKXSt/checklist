// Junta o Codigo.gs e o Nucleo.gs num arquivo só, pro Jorge colar de uma vez
// no editor do Apps Script da planilha. Rodar sempre que um dos dois mudar:
//   node ferramentas/juntar_ponte.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const pasta = join(dirname(fileURLToPath(import.meta.url)), '..', 'planilha')
const ler = (nome) => readFileSync(join(pasta, nome), 'utf8').replace(/\r\n/g, '\n').trimEnd()

export function textoJunto() {
  return ler('Codigo.gs') + '\n\n\n' + ler('Nucleo.gs') + '\n'
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const texto = textoJunto()
  writeFileSync(join(pasta, 'colar-na-planilha.gs'), texto, 'utf8')
  console.log('planilha/colar-na-planilha.gs:', texto.length, 'caracteres,', texto.split('\n').length, 'linhas')
}
