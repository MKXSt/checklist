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


/*
 * Nucleo.gs — regras da ponte do Checklist MakubeX Studio.
 *
 * Este arquivo roda igual em 3 lugares:
 *   1. no Google Apps Script (dentro da planilha), junto com o Codigo.gs;
 *   2. no Node, nos testes e no simulador local;
 *   3. no navegador, na prévia (sem planilha nenhuma).
 *
 * Ele não chama nenhum serviço do Google direto. Tudo passa pelo objeto
 * "banco", que cada lugar implementa do seu jeito:
 *   ler(tabela) -> [linhas]           gravar(tabela, linhas)
 *   obterVersao() -> número          definirVersao(n)
 *   cacheLer(chave) -> texto|null    cacheGravar(chave, texto, segundos)    cacheApagar(chave)
 *   agora() -> milissegundos         aleatorioHex(qtd) -> texto              resumo(texto) -> sha256 em hex
 *   fotoSalvar(equipId, base64, mime) -> fotoId      fotoLer(fotoId) -> {base64, mime}|null      fotoApagar(fotoId)
 */

var NUCLEO_VERSAO = 1;
var TABELAS_SYNC = ['equipamentos', 'malas', 'kits', 'diarias', 'itens', 'config'];
var LIMITE_OPS = 300;
var LIMITE_VALOR = 20000;      // caracteres por valor gravado
var LIMITE_FOTO = 360000;      // caracteres de base64 (uns 270 KB)
var CONVITE_ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
var DIA_MS = 86400000;
var FUSO_MS = -3 * 3600000;    // horário de Brasília
var MAX_FALHAS = 10;           // convites errados antes de bloquear
var BLOQUEIO_S = 600;          // 10 minutos
var CAMPOS_RESERVADOS = { id: 1, versao: 1, fotoId: 1 };
var SEGMENTOS_PROIBIDOS = ['__proto__', 'constructor', 'prototype'];

function nucleoTratar(pedido, banco) {
  try {
    if (!pedido || typeof pedido !== 'object') return nucleoErro('pedido_invalido');
    var acao = String(pedido.acao || '');
    if (acao === 'ping') return { ok: true, app: 'checklist-makubex', nucleo: NUCLEO_VERSAO, agora: banco.agora() };
    if (acao === 'entrar') return nucleoEntrar(pedido, banco);

    var acoes = {
      sincronizar: ['equipe', nucleoSincronizar],
      foto_enviar: ['dono', nucleoFotoEnviar],
      foto_baixar: ['equipe', nucleoFotoBaixar],
      convite_gerar: ['dono', nucleoConviteGerar],
      convite_atual: ['dono', nucleoConviteAtual],
      acessos_listar: ['dono', nucleoAcessosListar],
      acesso_tirar: ['dono', nucleoAcessoTirar],
      sair: ['equipe', nucleoSair]
    };
    if (!Object.prototype.hasOwnProperty.call(acoes, acao)) return nucleoErro('acao_desconhecida');
    var aut = nucleoAutenticar(pedido.token, banco);
    if (!aut.ok) return aut;
    if (acoes[acao][0] === 'dono' && aut.acesso.papel !== 'dono') return nucleoErro('so_dono');
    return acoes[acao][1](pedido, banco, aut.acesso);
  } catch (e) {
    return nucleoErro('falha_interna', String((e && e.message) || e));
  }
}

function nucleoErro(codigo, detalhe) {
  var r = { ok: false, erro: codigo };
  if (detalhe) r.detalhe = detalhe;
  return r;
}

function nucleoTexto(valor, max) {
  if (valor === null || valor === undefined) return '';
  return String(valor).replace(/\s+/g, ' ').trim().slice(0, max);
}

/* ---------- convites ---------- */

function nucleoNormalizarCodigo(codigo) {
  var c = String(codigo || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (c.length === 11 && c.indexOf('MKX') === 0) c = c.slice(3);
  return c.length === 8 ? c : '';
}

function nucleoFormatarCodigo(c) {
  return 'MKX-' + c.slice(0, 4) + '-' + c.slice(4, 8);
}

function nucleoNovoCodigo(banco) {
  var hex = banco.aleatorioHex(16);
  var c = '';
  for (var i = 0; i < 8; i++) {
    var n = parseInt(hex.substr(i * 2, 2), 16);
    c += CONVITE_ALFABETO.charAt(n % CONVITE_ALFABETO.length);
  }
  return c;
}

function nucleoFimDoDia(agora) {
  var local = agora + FUSO_MS;
  var fim = Math.floor(local / DIA_MS) * DIA_MS + DIA_MS - 1;
  return fim - FUSO_MS;
}

function nucleoConvitePublico(c) {
  return { codigo: nucleoFormatarCodigo(c.codigo), papel: c.papel, validoAte: c.validoAte, usos: c.usos || 0, criadoEm: c.criadoEm };
}

function nucleoCriarConvite(banco, papel, dias, criadoPor) {
  var agora = banco.agora();
  var validoAte;
  if (papel === 'dono') validoAte = agora + DIA_MS;
  else if (dias === 7 || dias === 30) validoAte = agora + dias * DIA_MS;
  else validoAte = nucleoFimDoDia(agora);

  var convites = banco.ler('convites');
  for (var i = 0; i < convites.length; i++) {
    if (convites[i].ativo && convites[i].papel === papel) convites[i].ativo = false;
  }
  var c = {
    id: banco.aleatorioHex(12),
    codigo: nucleoNovoCodigo(banco),
    papel: papel,
    criadoEm: agora,
    validoAte: validoAte,
    usos: 0,
    maxUsos: papel === 'dono' ? 1 : 0,
    ativo: true,
    criadoPor: criadoPor || ''
  };
  convites.push(c);
  banco.gravar('convites', convites);
  return c;
}

/* Usado pela função "configurar" da planilha: gera o 1º convite de dono. */
function nucleoConviteInicial(banco) {
  var c = nucleoCriarConvite(banco, 'dono', 0, 'configurar');
  return nucleoConvitePublico(c);
}

function nucleoConviteGerar(p, banco, acesso) {
  var papel = p.papel === 'dono' ? 'dono' : 'freela';
  var c = nucleoCriarConvite(banco, papel, Number(p.dias), acesso.nome);
  return { ok: true, convite: nucleoConvitePublico(c) };
}

function nucleoConviteAtual(p, banco) {
  var agora = banco.agora();
  var lista = banco.ler('convites').filter(function (c) {
    return c.ativo && c.validoAte > agora && (!c.maxUsos || c.usos < c.maxUsos);
  });
  return { ok: true, convites: lista.map(nucleoConvitePublico) };
}

/* ---------- acesso ---------- */

function nucleoEntrar(p, banco) {
  var falhas = Number(banco.cacheLer('falhas') || 0);
  if (falhas >= MAX_FALHAS) return nucleoErro('bloqueado');
  var nome = nucleoTexto(p.nome, 40);
  if (!nome) return nucleoErro('nome_obrigatorio');
  var codigo = nucleoNormalizarCodigo(p.codigo);
  var agora = banco.agora();
  var convites = banco.ler('convites');
  var c = null;
  if (codigo) {
    for (var i = 0; i < convites.length; i++) {
      var x = convites[i];
      if (x.ativo && x.codigo === codigo && x.validoAte > agora && (!x.maxUsos || (x.usos || 0) < x.maxUsos)) { c = x; break; }
    }
  }
  if (!c) {
    banco.cacheGravar('falhas', String(falhas + 1), BLOQUEIO_S);
    return nucleoErro('convite_invalido');
  }
  var token = banco.aleatorioHex(48);
  var acesso = {
    id: banco.aleatorioHex(12),
    nome: nome,
    papel: c.papel,
    tokenHash: banco.resumo(token),
    conviteId: c.id,
    criadoEm: agora,
    validoAte: c.papel === 'freela' ? c.validoAte : null,
    ultimoUso: agora,
    ativo: true
  };
  var acessos = banco.ler('acessos');
  acessos.push(acesso);
  banco.gravar('acessos', acessos);
  c.usos = (c.usos || 0) + 1;
  if (c.maxUsos && c.usos >= c.maxUsos) c.ativo = false;
  banco.gravar('convites', convites);
  return { ok: true, token: token, papel: acesso.papel, nome: nome, acessoId: acesso.id, validoAte: acesso.validoAte };
}

function nucleoAutenticar(token, banco) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 200) return nucleoErro('sem_acesso');
  var h = banco.resumo(token);
  var guardado = banco.cacheLer('acc:' + h);
  var acesso = guardado ? JSON.parse(guardado) : null;
  if (!acesso) {
    var lista = banco.ler('acessos');
    for (var i = 0; i < lista.length; i++) {
      if (lista[i].tokenHash === h) { acesso = lista[i]; break; }
    }
    if (acesso) banco.cacheGravar('acc:' + h, JSON.stringify(acesso), 600);
  }
  if (!acesso || !acesso.ativo) return nucleoErro('sem_acesso');
  if (acesso.validoAte && banco.agora() > acesso.validoAte) return nucleoErro('acesso_vencido');
  return { ok: true, acesso: acesso };
}

function nucleoAcessosListar(p, banco, acesso) {
  var agora = banco.agora();
  var lista = banco.ler('acessos').filter(function (a) {
    return a.ativo && (!a.validoAte || a.validoAte > agora);
  }).map(function (a) {
    return { id: a.id, nome: a.nome, papel: a.papel, criadoEm: a.criadoEm, validoAte: a.validoAte, ultimoUso: a.ultimoUso, eu: a.id === acesso.id };
  });
  return { ok: true, acessos: lista };
}

function nucleoTirarAcessos(banco, filtro) {
  var lista = banco.ler('acessos');
  var n = 0;
  for (var i = 0; i < lista.length; i++) {
    var a = lista[i];
    if (a.ativo && filtro(a)) {
      a.ativo = false;
      banco.cacheApagar('acc:' + a.tokenHash);
      n++;
    }
  }
  if (n) banco.gravar('acessos', lista);
  return n;
}

function nucleoAcessoTirar(p, banco, acesso) {
  var todos = p.todosFreelas === true;
  var alvo = String(p.acessoId || '');
  if (!todos && !alvo) return nucleoErro('pedido_invalido');
  var n = nucleoTirarAcessos(banco, function (a) {
    if (a.id === acesso.id) return false;
    return (todos && a.papel === 'freela') || (alvo && a.id === alvo);
  });
  return { ok: true, tirados: n };
}

function nucleoSair(p, banco, acesso) {
  nucleoTirarAcessos(banco, function (a) { return a.id === acesso.id; });
  return { ok: true };
}

/* ---------- sincronização ---------- */

function nucleoPermitidoFreela(t, chave) {
  if (t === 'itens') {
    return /^conf\.[a-z0-9_]{1,20}$/.test(chave) || chave === 'ocorrencia' || /^pos\.(carregado|descarregado|backup)$/.test(chave);
  }
  if (t === 'diarias') {
    return /^varreduras\.[a-z0-9_]{1,20}\.(lugares\.[A-Za-z0-9_-]{1,40}|concluida)$/.test(chave) || /^encerradas\.[a-z0-9_]{1,20}$/.test(chave);
  }
  return false;
}

function nucleoValidarOp(op, dono) {
  if (!op || typeof op !== 'object') return 'op_invalida';
  if (TABELAS_SYNC.indexOf(op.t) < 0) return 'tabela_invalida';
  if (typeof op.id !== 'string' || !/^[A-Za-z0-9_-]{3,40}$/.test(op.id)) return 'id_invalido';
  if (!op.c || typeof op.c !== 'object' || Array.isArray(op.c)) return 'campos_invalidos';
  var chaves = Object.keys(op.c);
  if (!chaves.length || chaves.length > 40) return 'campos_invalidos';
  for (var i = 0; i < chaves.length; i++) {
    var chave = chaves[i];
    if (!/^[A-Za-z0-9_-]{1,40}(\.[A-Za-z0-9_-]{1,40}){0,3}$/.test(chave)) return 'campo_invalido';
    var partes = chave.split('.');
    for (var j = 0; j < partes.length; j++) {
      if (SEGMENTOS_PROIBIDOS.indexOf(partes[j]) >= 0) return 'campo_invalido';
    }
    if (Object.prototype.hasOwnProperty.call(CAMPOS_RESERVADOS, partes[0])) return 'campo_reservado';
    var valor = op.c[chave];
    var texto = JSON.stringify(valor === undefined ? null : valor);
    if (texto.length > LIMITE_VALOR) return 'valor_grande';
    if (partes[0] === 'apagado' && typeof valor !== 'boolean') return 'valor_invalido';
    if (!dono && !nucleoPermitidoFreela(op.t, chave)) return 'sem_permissao';
  }
  return '';
}

function nucleoAplicarCaminho(obj, caminho, valor) {
  var partes = caminho.split('.');
  var alvo = obj;
  for (var i = 0; i < partes.length - 1; i++) {
    var p = partes[i];
    if (!Object.prototype.hasOwnProperty.call(alvo, p) || !alvo[p] || typeof alvo[p] !== 'object' || Array.isArray(alvo[p])) alvo[p] = {};
    alvo = alvo[p];
  }
  alvo[partes[partes.length - 1]] = (valor === undefined) ? null : valor;
}

function nucleoSincronizar(p, banco, acesso) {
  var desde = Number(p.desde) || 0;
  var ops = Array.isArray(p.ops) ? p.ops : [];
  if (ops.length > LIMITE_OPS) return nucleoErro('ops_demais');
  var versaoAtual = banco.obterVersao();

  // nada novo dos dois lados: responde sem abrir as abas
  if (!ops.length && desde > 0 && desde === versaoAtual) {
    return { ok: true, versao: versaoAtual, completo: false, mudancas: {}, rejeitadas: [] };
  }

  var tabelas = {};
  function tab(t) {
    if (!tabelas[t]) {
      var linhas = banco.ler(t);
      var indice = {};
      for (var i = 0; i < linhas.length; i++) indice[linhas[i].id] = i;
      tabelas[t] = { linhas: linhas, indice: indice, mudou: false };
    }
    return tabelas[t];
  }

  var dono = acesso.papel === 'dono';
  var rejeitadas = [];
  var tocadas = [];
  for (var i = 0; i < ops.length; i++) {
    var op = ops[i];
    var motivo = nucleoValidarOp(op, dono);
    if (motivo) { rejeitadas.push({ i: i, motivo: motivo }); continue; }
    var tb = tab(op.t);
    var pos = tb.indice[op.id];
    var linha = pos === undefined ? null : tb.linhas[pos];
    if (!linha) {
      if (!dono) { rejeitadas.push({ i: i, motivo: 'nao_existe' }); continue; }
      linha = { id: op.id, versao: 0, apagado: false };
      tb.linhas.push(linha);
      tb.indice[op.id] = tb.linhas.length - 1;
    } else if (linha.apagado && !dono) {
      rejeitadas.push({ i: i, motivo: 'apagado' });
      continue;
    }
    var chaves = Object.keys(op.c);
    for (var k = 0; k < chaves.length; k++) nucleoAplicarCaminho(linha, chaves[k], op.c[chaves[k]]);
    tb.mudou = true;
    tocadas.push(linha);
  }

  var versao = versaoAtual;
  if (tocadas.length) {
    versao = versaoAtual + 1;
    for (var x = 0; x < tocadas.length; x++) tocadas[x].versao = versao;
    for (var nome in tabelas) {
      if (Object.prototype.hasOwnProperty.call(tabelas, nome) && tabelas[nome].mudou) banco.gravar(nome, tabelas[nome].linhas);
    }
    banco.definirVersao(versao);
  }

  var completo = desde <= 0 || desde > versaoAtual;
  var mudancas = {};
  if (completo || desde < versao) {
    for (var t = 0; t < TABELAS_SYNC.length; t++) {
      var nomeT = TABELAS_SYNC[t];
      var lista = tab(nomeT).linhas.filter(function (l) {
        return completo ? !l.apagado : (Number(l.versao) || 0) > desde;
      });
      if (lista.length) mudancas[nomeT] = lista;
    }
  }

  nucleoMarcarUso(banco, acesso);
  return { ok: true, versao: versao, completo: completo, mudancas: mudancas, rejeitadas: rejeitadas };
}

function nucleoMarcarUso(banco, acesso) {
  var agora = banco.agora();
  if (acesso.ultimoUso && agora - acesso.ultimoUso < 6 * 3600000) return;
  var lista = banco.ler('acessos');
  for (var i = 0; i < lista.length; i++) {
    if (lista[i].id === acesso.id) {
      lista[i].ultimoUso = agora;
      banco.gravar('acessos', lista);
      banco.cacheApagar('acc:' + lista[i].tokenHash);
      return;
    }
  }
}

/* ---------- fotos ---------- */

function nucleoFotoEnviar(p, banco) {
  var equipId = String(p.equipId || '');
  if (!/^[A-Za-z0-9_-]{3,40}$/.test(equipId)) return nucleoErro('id_invalido');
  var b64 = String(p.base64 || '');
  if (!b64 || b64.length > LIMITE_FOTO || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return nucleoErro('foto_invalida');
  var mime = (p.mime === 'image/png' || p.mime === 'image/webp') ? p.mime : 'image/jpeg';
  var equips = banco.ler('equipamentos');
  var eq = null;
  for (var i = 0; i < equips.length; i++) if (equips[i].id === equipId) { eq = equips[i]; break; }
  if (!eq || eq.apagado) return nucleoErro('nao_existe');
  var antigo = eq.fotoId;
  var fotoId = banco.fotoSalvar(equipId, b64, mime);
  if (antigo) banco.fotoApagar(antigo);
  var versao = banco.obterVersao() + 1;
  eq.fotoId = fotoId;
  eq.versao = versao;
  banco.gravar('equipamentos', equips);
  banco.definirVersao(versao);
  return { ok: true, fotoId: fotoId, versao: versao };
}

function nucleoFotoBaixar(p, banco) {
  var fotoId = String(p.fotoId || '');
  if (!/^[A-Za-z0-9_-]{6,60}$/.test(fotoId)) return nucleoErro('id_invalido');
  var usada = banco.ler('equipamentos').some(function (e) { return e.fotoId === fotoId; });
  if (!usada) return nucleoErro('nao_existe');
  var f = banco.fotoLer(fotoId);
  if (!f) return nucleoErro('nao_existe');
  return { ok: true, fotoId: fotoId, base64: f.base64, mime: f.mime };
}
