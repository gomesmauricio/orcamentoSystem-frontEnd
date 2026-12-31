'use strict';

class ApiErro extends Error {
  constructor(status, mensagem, dados) {
    super(mensagem);
    this.status = status;
    this.dados = dados;
  }
}

/**
 * Comunicação com a API.
 * O token fica no sessionStorage: some ao fechar a aba e não é
 * compartilhado com outras abas ou sites.
 */
const Api = (() => {
  const CHAVE = 'orc_sessao';

  const base = () => String(window.APP_CONFIG?.API_URL || '').replace(/\/+$/, '');

  function sessao() {
    try {
      const s = JSON.parse(sessionStorage.getItem(CHAVE));
      if (!s || !s.token || !s.usuario) return null;
      if (s.expira_em && new Date(s.expira_em) <= new Date()) {
        sessionStorage.removeItem(CHAVE);
        return null;
      }
      return s;
    } catch (e) {
      return null;
    }
  }

  function salvarSessao(resposta) {
    sessionStorage.setItem(CHAVE, JSON.stringify({
      token: resposta.token,
      expira_em: resposta.expira_em,
      usuario: resposta.usuario,
      empresa: resposta.empresa || null
    }));
  }

  /** Atualiza os dados guardados do usuário e da empresa (o token continua o mesmo). */
  function atualizarSessao(usuario, empresa) {
    const s = sessao();
    if (!s) return;
    if (usuario) s.usuario = { ...s.usuario, ...usuario };
    if (empresa) s.empresa = empresa;
    sessionStorage.setItem(CHAVE, JSON.stringify(s));
  }

  function sair(motivo) {
    sessionStorage.removeItem(CHAVE);
    location.href = 'login.html' + (motivo ? '?motivo=' + encodeURIComponent(motivo) : '');
  }

  function mensagemPadrao(status) {
    if (status === 403) return 'Seu perfil não tem acesso a esta função.';
    if (status === 404) return 'Registro não encontrado.';
    if (status >= 500) return 'O servidor teve um problema. Tente de novo em instantes.';
    return 'Não foi possível concluir a operação.';
  }

  function montarUrl(caminho, params) {
    const url = base() + caminho;
    if (!params) return url;
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== null && v !== undefined && v !== '') q.append(k, v);
    });
    const s = q.toString();
    return s ? url + '?' + s : url;
  }

  /** Baixa uma imagem protegida (precisa do login) e devolve um endereço local (blob:). */
  async function imagem(caminho) {
    const s = sessao();
    const resp = await fetch(montarUrl(caminho), {
      headers: s ? { Authorization: 'Bearer ' + s.token } : {},
      credentials: 'omit'
    });
    if (resp.status === 401) { sair('expirada'); throw new ApiErro(401, 'Sessão expirada.'); }
    if (!resp.ok) throw new ApiErro(resp.status, 'Imagem não encontrada.');
    return URL.createObjectURL(await resp.blob());
  }

  // ---------------------------------------------------------- servidor lento
  // No plano gratuito o servidor dorme e leva até 1 minuto para acordar: quando
  // uma chamada demora, aparece um aviso com o círculo de espera.
  let pendentes = 0;
  let timerAviso = null;
  let timerAviso2 = null;
  function avisoLento(texto) {
    if (document.getElementById('statusServidor')) return; // telas de entrada têm o próprio aviso
    let el = document.getElementById('aguardeServidor');
    if (!el) {
      el = document.createElement('div');
      el.id = 'aguardeServidor';
      el.className = 'aguarde-servidor';
      el.setAttribute('role', 'status');
      const s = document.createElement('span');
      s.className = 'spinner';
      s.setAttribute('aria-hidden', 'true');
      el.append(s, document.createElement('span'));
      document.body.appendChild(el);
    }
    el.lastChild.textContent = texto;
    el.hidden = false;
  }
  function inicioChamada() {
    if (pendentes++ === 0) {
      timerAviso = setTimeout(() => avisoLento('Aguarde, carregando…'), 2500);
      timerAviso2 = setTimeout(() => avisoLento('O servidor está acordando. Isso leva até 1 minuto na primeira vez do dia.'), 7000);
    }
  }
  function fimChamada() {
    if (--pendentes > 0) return;
    pendentes = 0;
    clearTimeout(timerAviso);
    clearTimeout(timerAviso2);
    const el = document.getElementById('aguardeServidor');
    if (el) el.hidden = true;
  }

  async function requisicao(metodo, caminho, corpo, params) {
    inicioChamada();
    try {
      return await requisicaoDireta(metodo, caminho, corpo, params);
    } finally {
      fimChamada();
    }
  }

  async function requisicaoDireta(metodo, caminho, corpo, params) {
    const publica = ['/api/auth/login', '/api/auth/cadastro', '/api/auth/esqueci-senha',
      '/api/auth/redefinir-senha', '/api/auth/redefinir-senha/verificar'].includes(caminho);
    const headers = { Accept: 'application/json' };
    if (corpo !== undefined) headers['Content-Type'] = 'application/json';
    const s = sessao();
    if (s && !publica) headers.Authorization = 'Bearer ' + s.token;

    let resp;
    try {
      resp = await fetch(montarUrl(caminho, params), {
        method: metodo,
        headers,
        body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
        credentials: 'omit',
        cache: 'no-store'
      });
    } catch (e) {
      throw new ApiErro(0, 'Não foi possível conectar à API. Verifique a internet ou se o servidor está no ar.');
    }

    let dados = null;
    const texto = await resp.text();
    if (texto) {
      try { dados = JSON.parse(texto); } catch (e) { dados = null; }
    }

    if (resp.status === 401 && !publica) {
      sair('expirada');
      throw new ApiErro(401, 'Sessão expirada.');
    }
    if (!resp.ok) {
      if (resp.status === 403 && dados?.erro === 'troca_senha_obrigatoria' && location.hash !== '#/conta') {
        location.hash = '#/conta';
      }
      throw new ApiErro(resp.status, dados?.mensagem || mensagemPadrao(resp.status), dados);
    }
    // resposta que não é JSON (ex.: página de "acordando" do servidor gratuito)
    if (texto && dados === null) {
      throw new ApiErro(503, 'O servidor ainda está iniciando. Aguarde alguns segundos e tente de novo.');
    }
    return dados;
  }

  return {
    sessao,
    salvarSessao,
    atualizarSessao,
    sair,
    usuario: () => sessao()?.usuario || null,
    empresa: () => sessao()?.empresa || null,
    get: (caminho, params) => requisicao('GET', caminho, undefined, params),
    post: (caminho, corpo) => requisicao('POST', caminho, corpo ?? {}),
    put: (caminho, corpo) => requisicao('PUT', caminho, corpo ?? {}),
    patch: (caminho, corpo) => requisicao('PATCH', caminho, corpo ?? {}),
    imagem,
    del: (caminho) => requisicao('DELETE', caminho)
  };
})();
