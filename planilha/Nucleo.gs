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
