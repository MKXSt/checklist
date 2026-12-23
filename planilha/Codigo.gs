/**
 * @OnlyCurrentDoc
 *
 * Codigo.gs: a ponte entre o app Checklist MakubeX Studio e esta planilha.
 *
 * Como funciona:
 *   - o app manda um pedido (doPost) e a ponte responde, sempre seguindo as
 *     regras do Nucleo.gs (quem pode o quê, convites, mescla das mudanças);
 *   - este arquivo só sabe ler e gravar nas abas desta planilha. Ele não mexe
 *     em mais nada do Drive (por isso o "@OnlyCurrentDoc" lá em cima);
 *   - cada aba tem: id, versão, apagado, umas colunas pra gente ler e, no fim,
 *     os dados completos (que o app usa). Se os dados de uma linha passam de
 *     45 mil caracteres, continuam nas células da direita.
 *
 * NÃO MEXA À MÃO nas abas: quem escreve nelas é o app.
 *
 * Na planilha, este arquivo e o Nucleo.gs vão juntos, colados de uma vez
 * (o arquivo colar-na-planilha.gs, feito pelo ferramentas/juntar_ponte.mjs).
 *
 * Funções que você pode rodar:
 *   configurar()             1ª vez: cria as abas e o 1º convite de produtor (aba "Primeiro acesso")
 *   novoConviteDeProdutor()  gera outro convite de produtor (também no menu Checklist da planilha)
 */

var APP_URL = 'https://mkxst.github.io/checklist/';
var FUSO = 'America/Sao_Paulo';
var PEDACO = 45000;            // caracteres por célula (o limite do Google é 50 mil)
var MARCA = '~';               // começo de cada pedaço de dados: a planilha guarda como texto puro
var LIMITE_PEDIDO = 1500000;   // tamanho máximo de um pedido do app
var ABA_FOTOS = 'Fotos';
var ABA_PRIMEIRO = 'Primeiro acesso';
var ABAS_SOBRA = ['Página1', 'Planilha1', 'Sheet1'];
var COR_CABECALHO = '#1b1430';

/* ---------- abas e colunas pra gente ler ---------- */

function colCampo(nome) {
  return function (l) { return l[nome]; };
}
function colQuando(nome) {
  return function (l) { return l[nome] ? dataHora(l[nome]) : ''; };
}
function colSimNao(nome) {
  return function (l) { return l[nome] ? 'sim' : 'não'; };
}
function colPapel(l) {
  return l.papel === 'dono' ? 'produtor' : 'freelancer';
}

var ABAS = {
  equipamentos: {
    nome: 'Equipamentos',
    colunas: [
      ['Nome', colCampo('nome')],
      ['Categoria', colCampo('categoria')],
      ['Quantidade', colCampo('qtd')],
      ['Tipo', colCampo('tipo')],
      ['Número de série', colCampo('serie')],
      ['Emprestado pra', function (l) { return (l.emprestimo && l.emprestimo.para) || ''; }]
    ]
  },
  malas: { nome: 'Malas', colunas: [['Nome', colCampo('nome')], ['Descrição', colCampo('descricao')]] },
  kits: { nome: 'Kits', colunas: [['Nome', colCampo('nome')], ['Itens', function (l) { return (l.itens || []).length; }]] },
  diarias: {
    nome: 'Diárias',
    colunas: [
      ['Cliente', colCampo('cliente')],
      ['Data', function (l) { return dataBR(l.data); }],
      ['Hora', colCampo('hora')],
      ['Local', function (l) { return (l.locais || []).map(function (x) { return x && x.nome; }).join(' · '); }],
      ['Situação', colCampo('status')]
    ]
  },
  itens: {
    nome: 'Itens das diárias',
    colunas: [
      ['Diária', colCampo('diariaId')],
      ['Nome', colCampo('nome')],
      ['Quantidade', colCampo('qtd')],
      ['Alugado ou emprestado de', function (l) { return (l.deFora && l.deFora.de) || ''; }]
    ]
  },
  config: { nome: 'Ajustes do app', colunas: [] },
  convites: {
    nome: 'Convites',
    colunas: [
      ['Papel', colPapel],
      ['Criado em', colQuando('criadoEm')],
      ['Vale até', colQuando('validoAte')],
      ['Usos', colCampo('usos')],
      ['Ativo', colSimNao('ativo')]
    ]
  },
  acessos: {
    nome: 'Acessos',
    colunas: [
      ['Nome', colCampo('nome')],
      ['Papel', colPapel],
      ['Entrou em', colQuando('criadoEm')],
      ['Vale até', colQuando('validoAte')],
      ['Último uso', colQuando('ultimoUso')],
      ['Ativo', colSimNao('ativo')]
    ]
  }
};

/* ---------- o app chama aqui ---------- */

function doPost(e) {
  var texto = (e && e.postData && e.postData.contents) || '';
  if (texto.length > LIMITE_PEDIDO) return responder({ ok: false, erro: 'pedido_grande' });
  var pedido;
  try {
    pedido = JSON.parse(texto);
  } catch (x) {
    return responder({ ok: false, erro: 'pedido_invalido' });
  }
  if (pedido && pedido.acao === 'ping') return responder(nucleoTratar(pedido, criarBanco()));

  var trava = LockService.getScriptLock();
  if (!trava.tryLock(25000)) return responder({ ok: false, erro: 'ocupado' });
  try {
    return responder(limparErro(nucleoTratar(pedido, criarBanco())));
  } finally {
    SpreadsheetApp.flush();
    trava.releaseLock();
  }
}

/* Abrir o endereço da ponte no navegador mostra que ela está no ar. */
function doGet() {
  return ContentService.createTextOutput('Ponte do Checklist MakubeX Studio funcionando. Pode fechar esta página.');
}

function responder(r) {
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}

/* Erro interno: o detalhe fica só no registro do Google, o app recebe só o tipo. */
function limparErro(r) {
  if (!r || r.erro !== 'falha_interna') return r;
  var d = String(r.detalhe || '');
  console.error('Checklist: ' + d);
  if (d.indexOf('planilha_com_erro') >= 0) return { ok: false, erro: 'planilha_com_erro' };
  if (d.indexOf('planilha_sem_configurar') >= 0) return { ok: false, erro: 'planilha_sem_configurar' };
  return { ok: false, erro: 'falha_interna' };
}

/* ---------- o "banco" que o Nucleo.gs usa ---------- */

function criarBanco() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var cache = CacheService.getScriptCache();
  var props = PropertiesService.getScriptProperties();
  var memo = {}; // o que já foi lido neste pedido

  function aba(nome) {
    var a = ss.getSheetByName(nome);
    if (!a) throw new Error('planilha_sem_configurar: falta a aba ' + nome);
    return a;
  }

  function lerTabela(t) {
    if (memo[t]) return memo[t];
    var cfg = ABAS[t];
    if (!cfg) throw new Error('tabela desconhecida: ' + t);
    var a = aba(cfg.nome);
    var ultima = a.getLastRow();
    var c0 = 3 + cfg.colunas.length;
    var m = { linhas: [], pos: {}, json: {}, larg: {}, proxima: Math.max(ultima, 1) + 1 };
    if (ultima >= 2) {
      var vals = a.getRange(2, 1, ultima - 1, a.getLastColumn()).getValues();
      for (var i = 0; i < vals.length; i++) {
        var id = vals[i][0] === null ? '' : String(vals[i][0]);
        if (!id) continue;
        var onde = cfg.nome + ', linha ' + (i + 2);
        var j = juntar(vals[i], c0, onde);
        var obj;
        try {
          obj = JSON.parse(j.texto);
        } catch (x) {
          throw new Error('planilha_com_erro: ' + onde);
        }
        if (!obj || typeof obj !== 'object' || obj.id !== id) throw new Error('planilha_com_erro: ' + onde);
        if (m.pos[id]) throw new Error('planilha_com_erro: id repetido em ' + onde);
        m.linhas.push(obj);
        m.pos[id] = i + 2;
        m.json[id] = j.texto;
        m.larg[id] = c0 + j.n;
      }
    }
    memo[t] = m;
    return m;
  }

  function gravarTabela(t, linhas) {
    var cfg = ABAS[t];
    var m = lerTabela(t);
    var a = aba(cfg.nome);
    var c0 = 3 + cfg.colunas.length;
    var trocas = [];
    var novas = [];
    for (var i = 0; i < linhas.length; i++) {
      var l = linhas[i];
      var texto = JSON.stringify(l);
      if (m.json[l.id] === texto) continue;
      var pedacos = partir(texto);
      var valores = [l.id, Number(l.versao) || 0, l.apagado === true ? 'sim' : ''].concat(legiveis(cfg, l), pedacos);
      if (m.pos[l.id]) {
        while (valores.length < (m.larg[l.id] || 0)) valores.push(''); // limpa pedaços antigos
        trocas.push({ linha: m.pos[l.id], valores: valores });
      } else {
        m.pos[l.id] = m.proxima + novas.length;
        novas.push(valores);
      }
      m.json[l.id] = texto;
      m.larg[l.id] = c0 + pedacos.length;
    }
    // linhas vizinhas vão juntas, numa gravação só
    trocas.sort(function (x, y) { return x.linha - y.linha; });
    var bloco = null;
    for (var k = 0; k < trocas.length; k++) {
      if (bloco && trocas[k].linha === bloco.inicio + bloco.valores.length) {
        bloco.valores.push(trocas[k].valores);
      } else {
        if (bloco) escreverBloco(a, bloco.inicio, bloco.valores);
        bloco = { inicio: trocas[k].linha, valores: [trocas[k].valores] };
      }
    }
    if (bloco) escreverBloco(a, bloco.inicio, bloco.valores);
    if (novas.length) {
      escreverBloco(a, m.proxima, novas);
      m.proxima += novas.length;
    }
    m.linhas = clonar(linhas);
  }

  function linhaDaFoto(a, fotoId) {
    var ultima = a.getLastRow();
    if (ultima < 2) return 0;
    var r = a.getRange(2, 1, ultima - 1, 1).createTextFinder(fotoId).matchEntireCell(true).findNext();
    return r ? r.getRow() : 0;
  }

  return {
    ler: function (t) { return clonar(lerTabela(t).linhas); },
    gravar: function (t, linhas) { gravarTabela(t, linhas); },
    obterVersao: function () {
      var c = cache.get('versao');
      if (c !== null && c !== undefined) return Number(c) || 0;
      var v = Number(props.getProperty('versao')) || 0;
      cache.put('versao', String(v), 21600);
      return v;
    },
    definirVersao: function (v) {
      props.setProperty('versao', String(v));
      cache.put('versao', String(v), 21600);
    },
    cacheLer: function (k) {
      var v = cache.get(k);
      return v === undefined ? null : v;
    },
    cacheGravar: function (k, v, s) { cache.put(k, String(v), Math.max(1, Math.min(21600, Math.round(s)))); },
    cacheApagar: function (k) { cache.remove(k); },
    agora: function () { return Date.now(); },
    aleatorioHex: aleatorioHex,
    resumo: resumoSha256,
    fotoSalvar: function (equipId, base64, mime) {
      var a = aba(ABA_FOTOS);
      var id = aleatorioHex(16);
      escreverBloco(a, a.getLastRow() + 1, [[id, equipId, mime, dataHora(Date.now())].concat(partir(base64))]);
      return id;
    },
    fotoLer: function (fotoId) {
      var a = aba(ABA_FOTOS);
      var linha = linhaDaFoto(a, fotoId);
      if (!linha) return null;
      var vals = a.getRange(linha, 1, 1, a.getLastColumn()).getValues()[0];
      return { base64: juntar(vals, 4, ABA_FOTOS + ', linha ' + linha).texto, mime: String(vals[2] || 'image/jpeg') };
    },
    fotoApagar: function (fotoId) {
      var a = aba(ABA_FOTOS);
      var linha = linhaDaFoto(a, fotoId);
      if (linha) a.deleteRow(linha);
    }
  };
}

/* ---------- ajudantes ---------- */

function clonar(x) {
  return JSON.parse(JSON.stringify(x));
}

/* Corta o texto em pedaços que cabem numa célula, cada um começando com a MARCA. */
function partir(texto) {
  var out = [];
  var i = 0;
  while (i < texto.length) {
    var fim = Math.min(i + PEDACO, texto.length);
    var cod = texto.charCodeAt(fim - 1);
    if (fim < texto.length && cod >= 0xd800 && cod <= 0xdbff) fim--; // não corta um emoji no meio
    out.push(MARCA + texto.slice(i, fim));
    i = fim;
  }
  if (!out.length) out.push(MARCA);
  return out;
}

/* Junta os pedaços de volta, da coluna "inicio" (contando do zero) pra direita. */
function juntar(valores, inicio, onde) {
  var texto = '';
  var n = 0;
  for (var j = inicio; j < valores.length; j++) {
    var v = valores[j];
    if (v === '' || v === null || v === undefined) break;
    v = String(v);
    if (v.charAt(0) !== MARCA) throw new Error('planilha_com_erro: ' + onde);
    texto += v.slice(1);
    n++;
  }
  return { texto: texto, n: n };
}

/* Valores das colunas de ler. Texto que começa com = + - @ ganha um ' na frente
   pra nunca virar fórmula. */
function legiveis(cfg, l) {
  return cfg.colunas.map(function (c) {
    var v;
    try {
      v = c[1](l);
    } catch (x) {
      v = '';
    }
    if (v === null || v === undefined) return '';
    if (typeof v === 'boolean') return v ? 'sim' : 'não';
    if (typeof v === 'number') return isFinite(v) ? v : '';
    var s = String(v).slice(0, 300);
    return /^[=+\-@']/.test(s) ? "'" + s : s;
  });
}

function escreverBloco(a, linha, valores) {
  var largura = 1;
  for (var i = 0; i < valores.length; i++) largura = Math.max(largura, valores[i].length);
  for (var k = 0; k < valores.length; k++) while (valores[k].length < largura) valores[k].push('');
  garantirTamanho(a, linha + valores.length - 1, largura);
  a.getRange(linha, 1, valores.length, largura).setNumberFormat('@').setValues(valores);
}

function garantirTamanho(a, linhas, colunas) {
  var maxL = a.getMaxRows();
  if (maxL < linhas) a.insertRowsAfter(maxL, linhas - maxL + 100);
  var maxC = a.getMaxColumns();
  if (maxC < colunas) a.insertColumnsAfter(maxC, colunas - maxC + 2);
}

function aleatorioHex(n) {
  var s = '';
  while (s.length < n) {
    var u = Utilities.getUuid().replace(/-/g, '');
    s += u.slice(0, 12) + u.slice(13, 16) + u.slice(17); // tira os 2 dígitos fixos do UUID
  }
  return s.slice(0, n);
}

function resumoSha256(texto) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(texto), Utilities.Charset.UTF_8);
  var s = '';
  for (var i = 0; i < bytes.length; i++) {
    var b = (bytes[i] + 256) % 256;
    s += (b < 16 ? '0' : '') + b.toString(16);
  }
  return s;
}

function dataHora(ms) {
  return Utilities.formatDate(new Date(ms), FUSO, 'dd/MM/yyyy HH:mm');
}

function dataBR(iso) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
}

/* ---------- configurar (rodar uma vez) e convite de produtor ---------- */

function configurar() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var trava = LockService.getScriptLock();
  trava.waitLock(30000);
  try {
    Object.keys(ABAS).forEach(function (t) {
      var cfg = ABAS[t];
      var cab = ['id', 'versão', 'apagado'].concat(cfg.colunas.map(function (c) { return c[0]; }), ['dados (não mexer)']);
      prepararAba(ss, cfg.nome, cab);
    });
    prepararAba(ss, ABA_FOTOS, ['id', 'equipamento', 'tipo', 'enviada em', 'dados (não mexer)']);
    var props = PropertiesService.getScriptProperties();
    if (!props.getProperty('versao')) props.setProperty('versao', '0');
    gravarPrimeiroAcesso(ss, nucleoConviteInicial(criarBanco()));
    ABAS_SOBRA.forEach(function (nome) {
      var sobra = ss.getSheetByName(nome);
      if (sobra && ss.getSheets().length > 1 && sobra.getLastRow() === 0) ss.deleteSheet(sobra);
    });
    SpreadsheetApp.flush();
  } finally {
    trava.releaseLock();
  }
}

function novoConviteDeProdutor() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var trava = LockService.getScriptLock();
  trava.waitLock(30000);
  var c;
  try {
    c = nucleoConviteInicial(criarBanco());
    gravarPrimeiroAcesso(ss, c);
    SpreadsheetApp.flush();
  } finally {
    trava.releaseLock();
  }
  try {
    SpreadsheetApp.getUi().alert('Convite de produtor: ' + c.codigo + '\n\nVale por 24 horas, pra 1 celular. O link está na aba "' + ABA_PRIMEIRO + '".');
  } catch (x) {
    // rodando pelo editor: o código fica na aba "Primeiro acesso"
  }
}

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Checklist')
    .addItem('Novo convite de produtor (vale 24 horas)', 'novoConviteDeProdutor')
    .addItem('Configurar a planilha (só na 1ª vez)', 'configurar')
    .addToUi();
}

function prepararAba(ss, nome, cabecalho) {
  var a = ss.getSheetByName(nome) || ss.insertSheet(nome);
  garantirTamanho(a, 2, cabecalho.length);
  a.getRange(1, 1, a.getMaxRows(), a.getMaxColumns()).setNumberFormat('@');
  a.getRange(1, 1, 1, cabecalho.length).setValues([cabecalho]).setFontWeight('bold').setBackground(COR_CABECALHO).setFontColor('#ffffff');
  a.setFrozenRows(1);
  a.getRange(1, cabecalho.length, a.getMaxRows(), 1).setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
  a.setColumnWidth(cabecalho.length, 160);
  if (!a.getProtections(SpreadsheetApp.ProtectionType.SHEET).length) {
    a.protect().setDescription('Não editar à mão: quem escreve aqui é o app.').setWarningOnly(true);
  }
  return a;
}

function gravarPrimeiroAcesso(ss, c) {
  var a = ss.getSheetByName(ABA_PRIMEIRO) || ss.insertSheet(ABA_PRIMEIRO, 0);
  a.clear();
  garantirTamanho(a, 9, 2);
  a.getRange(1, 1, 9, 2).setNumberFormat('@').setValues([
    ['Primeiro acesso de produtor', ''],
    ['', ''],
    ['Código do convite', c.codigo],
    ['Link', APP_URL + '#/convite/' + c.codigo],
    ['Vale até', dataHora(c.validoAte)],
    ['', ''],
    ['Como usar', 'Abra o link no celular, ou digite o código na tela de entrar do app. Vale pra 1 celular só, por 24 horas.'],
    ['Precisa de outro?', 'Menu Checklist > Novo convite de produtor. O código anterior para de valer.'],
    ['Depois de entrar', 'Pelo app, em Mais > Ajustes > Convites, um produtor convida o outro e os freelancers.']
  ]);
  a.getRange(1, 1).setFontWeight('bold').setFontSize(14);
  a.getRange(3, 1, 7, 1).setFontWeight('bold');
  a.getRange(3, 2).setFontSize(18).setFontWeight('bold');
  a.setColumnWidth(1, 170);
  a.setColumnWidth(2, 560);
  ss.setActiveSheet(a);
}
