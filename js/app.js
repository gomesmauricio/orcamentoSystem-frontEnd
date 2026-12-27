'use strict';

/**
 * Estrutura do sistema: menu por perfil, rotas (#/secao/...) e dados comuns.
 * Cada arquivo em js/secoes registra uma seção com App.registrar().
 *
 * Esconder um menu é só conforto visual: quem garante o acesso é a API,
 * que confere o perfil em cada requisição.
 */
const App = (() => {
  const secoes = {};
  const ordem = [];
  let config = null;

  const TODOS = ['ADMIN', 'TECNICO', 'ATENDENTE'];

  function registrar(id, definicao) {
    secoes[id] = { perfis: TODOS, menu: true, ...definicao };
    ordem.push(id);
  }

  const usuario = () => Api.usuario();
  const pode = (...perfis) => perfis.includes(usuario()?.perfil);
  const podeVerCustos = () => pode('ADMIN', 'TECNICO');
  const ehSuperAdmin = () => usuario()?.super_admin === true;

  /** A seção aparece para o perfil do usuário (e, se for só do dono do sistema, para o super admin). */
  const permitido = (secao) => {
    const u = usuario();
    return !!u && secao.perfis.includes(u.perfil) && (!secao.somenteSuperAdmin || u.super_admin === true);
  };

  /** Faixa no topo com os dias que faltam do teste grátis. */
  function mostrarFaixaTeste() {
    const faixa = UI.$('#faixaTeste');
    const e = Api.empresa();
    if (!faixa) return;
    if (!e || e.status !== 'teste' || !e.teste_ate) {
      faixa.classList.add('oculto');
      return;
    }
    const fim = new Date(e.teste_ate + 'T23:59:59');
    const dias = Math.max(0, Math.ceil((fim - Date.now()) / 86400000));
    faixa.textContent = dias > 0
      ? `Teste grátis: faltam ${dias} dia(s), até ${UI.data(e.teste_ate)}. Para continuar depois disso, fale com o suporte para ativar a assinatura.`
      : 'O teste grátis termina hoje. Fale com o suporte para ativar a assinatura.';
    faixa.classList.toggle('alerta', dias <= 3);
    faixa.classList.remove('oculto');
  }

  /** Nome da assistência e da tela no cabeçalho e na aba do navegador (vale para todos os perfis). */
  let telaAtual = '';
  function mostrarCabecalho(titulo) {
    if (titulo !== undefined) telaAtual = titulo;
    const empresa = Api.empresa()?.nome || config?.loja || 'Orçamentos';
    UI.$('#nomeLoja').textContent = empresa;
    UI.$('#telaAtual').textContent = telaAtual;
    document.title = (telaAtual ? telaAtual + ' – ' : '') + empresa;
  }

  /** Busca de novo os dados do usuário e da empresa (plano e status podem mudar). */
  async function atualizarDados() {
    try {
      const eu = await Api.get('/api/auth/me');
      const { empresa, ...usuarioAtual } = eu;
      Api.atualizarSessao(usuarioAtual, empresa);
      mostrarUsuario();
      montarMenu();
      mostrarFaixaTeste();
      mostrarCabecalho();
    } catch (e) { /* 401 já leva ao login; outros erros não impedem o uso */ }
  }

  async function carregarConfig(forcar = false) {
    if (!config || forcar) {
      config = await Api.get('/api/configuracoes');
      // o nome da loja nas configurações é o nome da empresa: mantém a sessão em dia
      const empresa = Api.empresa();
      if (empresa && config.loja && empresa.nome !== config.loja) {
        Api.atualizarSessao(usuario(), { ...empresa, nome: config.loja });
      }
      mostrarCabecalho();
    }
    return config;
  }

  function montarMenu() {
    const u = usuario();
    if (!u) return;
    UI.$('#menu').innerHTML = ordem
      .filter((id) => secoes[id].menu && permitido(secoes[id]))
      .map((id) => `<a href="#/${id}" data-secao="${id}"><span aria-hidden="true">${secoes[id].icone || '•'}</span>${UI.esc(secoes[id].titulo)}</a>`)
      .join('');
  }

  function mostrarUsuario() {
    const u = usuario();
    UI.$('#nomeUsuario').textContent = u.nome;
    UI.$('#perfilUsuario').textContent = UI.PERFIS[u.perfil] || u.perfil;
  }

  async function rotear() {
    const u = usuario();
    if (!u) return Api.sair();

    const partes = (location.hash.replace(/^#\/?/, '') || 'painel').split('/').map(decodeURIComponent);
    const id = partes[0];

    if (u.deve_trocar_senha && id !== 'conta') {
      location.hash = '#/conta';
      return;
    }
    const secao = secoes[id];
    if (!secao || !permitido(secao)) {
      location.hash = '#/painel';
      return;
    }

    UI.$$('#menu a').forEach((a) => a.classList.toggle('ativo', a.dataset.secao === id));
    // subtelas: "Orçamentos › Novo", "Clientes › Detalhes"...
    const SUBTELAS = { novo: 'Novo', editar: 'Editar', ver: 'Detalhes', fornecedores: 'Fornecedores' };
    const sub = SUBTELAS[partes[1]];
    mostrarCabecalho((secao.titulo || '') + (sub ? ' › ' + sub : ''));
    UI.$('#lateral').classList.remove('aberta');

    const main = UI.$('#conteudo');
    main.innerHTML = '<p class="carregando">Carregando…</p>';
    window.scrollTo(0, 0);
    try {
      await secao.render(main, partes.slice(1));
    } catch (e) {
      if (e.status === 401) return;
      main.innerHTML = `<div class="card erro-box"><p>${UI.esc(e.message)}</p>
        <a class="btn ghost" href="#/painel">Voltar ao painel</a></div>`;
    }
  }

  function iniciar() {
    const s = Api.sessao();
    if (!s) {
      Api.sair();
      return;
    }
    // encerra sozinho quando o token vencer
    const restante = new Date(s.expira_em) - Date.now();
    if (restante > 0 && restante < 2 ** 31) setTimeout(() => Api.sair('expirada'), restante);

    mostrarUsuario();
    montarMenu();
    mostrarFaixaTeste();
    mostrarCabecalho();

    UI.$('#btnSair').addEventListener('click', () => Api.sair('saiu'));
    UI.$('#btnMenu').addEventListener('click', () => UI.$('#lateral').classList.toggle('aberta'));

    // linhas de tabela clicáveis
    document.addEventListener('click', (ev) => {
      const tr = ev.target.closest('tr[data-href]');
      if (tr && !ev.target.closest('a, button, input, select')) location.hash = tr.dataset.href;
    });

    window.addEventListener('hashchange', rotear);
    carregarConfig().catch(() => { /* a tela mostra o erro quando precisar */ });
    rotear();
    if (!s.usuario.deve_trocar_senha) atualizarDados();
  }

  /** Atualiza a sessão depois de trocar a senha (novo token). */
  function novaSessao(resposta) {
    Api.salvarSessao(resposta);
    mostrarUsuario();
    montarMenu();
    mostrarFaixaTeste();
  }

  return {
    registrar, iniciar, rotear, pode, podeVerCustos, ehSuperAdmin, usuario, carregarConfig, novaSessao,
    TODOS,
    get config() { return config; }
  };
})();

document.addEventListener('DOMContentLoaded', App.iniciar);
