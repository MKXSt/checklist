// Um "Google Apps Script de mentira" pra testar a ponte (Codigo.gs + Nucleo.gs)
// no computador. Imita só o que a ponte usa, com as regras que podem dar
// problema de verdade:
//   - célula com mais de 50 mil caracteres dá erro;
//   - texto que começa com "=" vira fórmula (aqui: dá erro, pra pegar o descuido);
//   - sem o formato "texto puro" (@), número escrito como texto vira número;
//   - gravar fora do tamanho da aba dá erro, como no Google.
import vm from 'node:vm'
import { createHash, randomUUID } from 'node:crypto'
import { textoJunto } from '../ferramentas/juntar_ponte.mjs'

const LIMITE_CELULA = 50000

function novaAba(nome, linhas = 1000, colunas = 26) {
  const dados = Array.from({ length: linhas }, () => Array(colunas).fill(''))
  const fmt = Array.from({ length: linhas }, () => Array(colunas).fill(''))
  const protecoes = []
  const aba = {
    nome,
    dados,
    fmt,
    contador: { leituras: 0 },
    getName: () => nome,
    getMaxRows: () => dados.length,
    getMaxColumns: () => (dados[0] ? dados[0].length : 0),
    getLastRow() {
      for (let r = dados.length - 1; r >= 0; r--) if (dados[r].some((v) => v !== '')) return r + 1
      return 0
    },
    getLastColumn() {
      let max = 0
      for (const linha of dados) for (let c = linha.length - 1; c >= max; c--) if (linha[c] !== '') { max = c + 1; break }
      return max
    },
    getRange(r, c, nr = 1, nc = 1) {
      if (r < 1 || c < 1 || nr < 1 || nc < 1) throw new Error(`intervalo inválido ${r},${c},${nr},${nc}`)
      if (r + nr - 1 > aba.getMaxRows() || c + nc - 1 > aba.getMaxColumns()) {
        throw new Error('The coordinates of the range are outside the dimensions of the sheet.')
      }
      return novoIntervalo(aba, r, c, nr, nc)
    },
    insertRowsAfter(depois, n) {
      const largura = aba.getMaxColumns()
      const modelo = fmt[depois - 1] || Array(largura).fill('')
      dados.splice(depois, 0, ...Array.from({ length: n }, () => Array(largura).fill('')))
      fmt.splice(depois, 0, ...Array.from({ length: n }, () => modelo.slice()))
    },
    insertColumnsAfter(depois, n) {
      for (let r = 0; r < dados.length; r++) {
        dados[r].splice(depois, 0, ...Array(n).fill(''))
        fmt[r].splice(depois, 0, ...Array(n).fill(fmt[r][depois - 1] || ''))
      }
    },
    deleteRow(r) {
      dados.splice(r - 1, 1)
      fmt.splice(r - 1, 1)
    },
    clear() {
      for (const linha of dados) linha.fill('')
      for (const linha of fmt) linha.fill('')
    },
    setFrozenRows: () => aba,
    setColumnWidth: () => aba,
    protect() {
      const p = { descricao: '', soAviso: false, setDescription(d) { p.descricao = d; return p }, setWarningOnly(b) { p.soAviso = b; return p } }
      protecoes.push(p)
      return p
    },
    getProtections: () => protecoes.slice(),
    // ajudante dos testes (não existe no Google)
    celula: (r, c) => dados[r - 1][c - 1]
  }
  return aba
}

function converter(v, formato) {
  if (typeof v !== 'string') return v
  if (v.length > LIMITE_CELULA) throw new Error('Your input contains more than the maximum of 50000 characters in a single cell.')
  if (v.startsWith('=')) throw new Error('virou fórmula: ' + v.slice(0, 40))
  if (formato === '@') return v
  if (v.startsWith("'")) return v.slice(1)
  if (/^[+-]/.test(v)) throw new Error('virou fórmula: ' + v.slice(0, 40))
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v)
  if (v === 'TRUE' || v === 'FALSE') return v === 'TRUE'
  return v
}

function novoIntervalo(aba, r, c, nr, nc) {
  const iv = {
    getRow: () => r,
    getValues() {
      aba.contador.leituras++
      return Array.from({ length: nr }, (_, i) => aba.dados[r - 1 + i].slice(c - 1, c - 1 + nc))
    },
    setValues(vals) {
      if (vals.length !== nr || vals.some((l) => l.length !== nc)) throw new Error('setValues: tamanho não bate com o intervalo')
      for (let i = 0; i < nr; i++) {
        for (let j = 0; j < nc; j++) {
          const v = vals[i][j]
          aba.dados[r - 1 + i][c - 1 + j] = v === null || v === undefined ? '' : converter(v, aba.fmt[r - 1 + i][c - 1 + j])
        }
      }
      return iv
    },
    setNumberFormat(f) {
      for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) aba.fmt[r - 1 + i][c - 1 + j] = f
      return iv
    },
    setFontWeight: () => iv,
    setFontSize: () => iv,
    setBackground: () => iv,
    setFontColor: () => iv,
    setWrapStrategy: () => iv,
    createTextFinder(texto) {
      let inteira = false
      const f = {
        matchEntireCell(b) { inteira = b; return f },
        findNext() {
          for (let i = 0; i < nr; i++) {
            for (let j = 0; j < nc; j++) {
              const v = String(aba.dados[r - 1 + i][c - 1 + j])
              if (inteira ? v === texto : v.includes(texto)) return novoIntervalo(aba, r + i, c + j, 1, 1)
            }
          }
          return null
        }
      }
      return f
    }
  }
  return iv
}

export function criarPonteFalsa({ semConfigurar = false } = {}) {
  const abas = [novaAba('Página1')]
  let ativa = abas[0]
  const ss = {
    getSheetByName: (n) => abas.find((a) => a.nome === n) || null,
    insertSheet(nome, indice) {
      if (abas.some((a) => a.nome === nome)) throw new Error('já existe aba ' + nome)
      const a = novaAba(nome)
      if (typeof indice === 'number') abas.splice(indice, 0, a)
      else abas.push(a)
      return a
    },
    getSheets: () => abas.slice(),
    deleteSheet(a) {
      abas.splice(abas.indexOf(a), 1)
    },
    setActiveSheet(a) {
      ativa = a
      return a
    },
    ativa: () => ativa
  }

  const cache = new Map()
  const props = new Map()
  const gas = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ss,
      flush() {},
      getUi() {
        throw new Error('Cannot call SpreadsheetApp.getUi() from this context.')
      },
      WrapStrategy: { CLIP: 'CLIP' },
      ProtectionType: { SHEET: 'SHEET' }
    },
    LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock() {}, releaseLock() {} }) },
    CacheService: {
      getScriptCache: () => ({
        get(k) {
          const x = cache.get(k)
          if (!x || x.ate < Date.now()) return null
          return x.v
        },
        put(k, v, s) {
          if (k.length > 250) throw new Error('chave do cache grande demais')
          if (String(v).length > 100 * 1024) throw new Error('Argument too large: value')
          cache.set(k, { v: String(v), ate: Date.now() + s * 1000 })
        },
        remove(k) {
          cache.delete(k)
        }
      })
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (props.has(k) ? props.get(k) : null),
        setProperty: (k, v) => props.set(k, String(v))
      })
    },
    Utilities: {
      getUuid: () => randomUUID(),
      DigestAlgorithm: { SHA_256: 'sha256' },
      Charset: { UTF_8: 'utf8' },
      computeDigest: (alg, texto) => Array.from(createHash(alg).update(String(texto), 'utf8').digest(), (b) => (b > 127 ? b - 256 : b)),
      formatDate(data, fuso, formato) {
        if (fuso !== 'America/Sao_Paulo' || formato !== 'dd/MM/yyyy HH:mm') throw new Error('formatDate: caso não simulado')
        const d = new Date(data.getTime() - 3 * 3600000)
        const p = (n) => String(n).padStart(2, '0')
        return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`
      }
    },
    ContentService: {
      MimeType: { JSON: 'JSON', TEXT: 'TEXT' },
      createTextOutput(s) {
        const o = { conteudo: s, tipo: 'TEXT', setMimeType(m) { o.tipo = m; return o }, getContent: () => o.conteudo }
        return o
      }
    },
    console: { log() {}, error() {}, warn() {} }
  }

  const ctx = vm.createContext({ ...gas })
  vm.runInContext(textoJunto(), ctx, { filename: 'colar-na-planilha.gs' })
  if (!semConfigurar) ctx.configurar()

  const chamar = (pedido) => {
    const saida = ctx.doPost({ postData: { contents: typeof pedido === 'string' ? pedido : JSON.stringify(pedido) } })
    return JSON.parse(saida.getContent())
  }
  const leituras = () => abas.reduce((s, a) => s + a.contador.leituras, 0)
  const foto = (abaNome) => ss.getSheetByName(abaNome)
  return { g: ctx, ss, abas, chamar, leituras, foto, cache, props }
}
