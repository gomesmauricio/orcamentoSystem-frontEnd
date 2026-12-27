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
  const podeVerCustos = () => pode('ADMIN'); // custo, margem, lucro e fornecedores: só o administrador
  const ehSuperAdmin = () => usuario()?.super_admin === true;

  /** A seção aparece para o perfil do usuário (e, se for só do dono do sistema, para o super admin). */
  const permitido = (secao) => {
    const u = usuario();
    return !!u && secao.perfis.includes(u.perfil) && (!secao.somenteSuperAdmin || u.super_admin === true);
  };

  /** Faixa no topo com os dias que faltam do teste grátis. */
  /** Dias até o fim do dia informado (negativo = já passou). */
  function diasAte(iso) {
    return Math.ceil((new Date(iso + 'T23:59:59') - Date.now()) / 86400000) - 1;
  }

  const TOLERANCIA_DIAS = 3; // igual à API: dias de uso depois do vencimento

  /**
   * Situação da assinatura da empresa, em texto, para a faixa do topo e as telas.
   * aviso: mensagem para a faixa (null = sem faixa); alerta: faixa vermelha;
   * resumo: uma linha para "Minha conta" e "Assinatura".
   */
  function situacaoAssinatura(e) {
    if (!e) return { aviso: null, alerta: false, resumo: '–' };
    const periodo = e.assinatura_periodo === 'anual' ? 'plano anual' : 'plano mensal';
    if (e.status === 'teste') {
      if (!e.teste_ate) return { aviso: null, alerta: false, resumo: 'Teste grátis' };
      const dias = diasAte(e.teste_ate);
      return {
        aviso: dias > 0
          ? `Teste grátis: faltam ${dias} dia(s), até ${UI.data(e.teste_ate)}.`
          : 'O teste grátis termina hoje.',
        alerta: dias <= 3,
        resumo: `Teste grátis até ${UI.data(e.teste_ate)}`
      };
    }
    if (e.status === 'ativa' && e.pago_ate) {
      const dias = diasAte(e.pago_ate);
      const venc = UI.data(e.pago_ate);
      if (dias < 0) {
        const restam = Math.max(0, TOLERANCIA_DIAS + dias + 1);
        return {
          aviso: `A assinatura venceu em ${venc}. Renove para não perder o acesso`
            + (restam > 0 ? ` (bloqueia em ${restam} dia(s)).` : ' (bloqueia amanhã).'),
          alerta: true,
          resumo: `Vencida em ${venc}`
        };
      }
      if (e.assinatura_status === 'atrasada') {
        return {
          aviso: `O pagamento da assinatura está em atraso. Regularize até ${venc} para não perder o acesso.`,
          alerta: true,
          resumo: `Pagamento em atraso · acesso até ${venc}`
        };
      }
      if (e.assinatura_status === 'cancelada') {
        return {
          aviso: `Assinatura cancelada: você usa o sistema até ${venc}.`,
          alerta: dias <= 7,
          resumo: `Cancelada · acesso até ${venc}`
        };
      }
      return { aviso: null, alerta: false, resumo: `Ativa · ${periodo} · paga até ${venc}` };
    }
    if (e.status === 'ativa') return { aviso: null, alerta: false, resumo: 'Ativa (sem vencimento)' };
    return { aviso: null, alerta: false, resumo: e.status };
  }

  function mostrarFaixaTeste() {
    const faixa = UI.$('#faixaTeste');
    if (!faixa) return;
    const s = situacaoAssinatura(Api.empresa());
    if (!s.aviso) {
      faixa.classList.add('oculto');
      return;
    }
    faixa.textContent = s.aviso + ' ';
    if (pode('ADMIN')) {
      const a = document.createElement('a');
      a.href = '#/assinatura';
      a.textContent = Api.empresa()?.status === 'teste' ? 'Assinar agora' : 'Ver assinatura';
      faixa.appendChild(a);
    } else {
      faixa.appendChild(document.createTextNode('Avise o administrador da assistência.'));
    }
    faixa.classList.toggle('alerta', s.alerta);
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
    marcarMenu();
  }

  /** Destaca no menu a seção aberta (também depois de o menu ser montado de novo). */
  function marcarMenu() {
    const atual = (location.hash.replace(/^#\/?/, '') || 'painel').split('/')[0];
    UI.$$('#menu a').forEach((a) => a.classList.toggle('ativo', a.dataset.secao === atual));
  }

  // cada navegação ganha um número: a tela que terminar de carregar depois
  // de a pessoa já ter ido para outra não escreve por cima da nova
  let navegacao = 0;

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

    marcarMenu();
    // subtelas: "Orçamentos › Novo", "Clientes › Detalhes"...
    const SUBTELAS = { novo: 'Novo', editar: 'Editar', ver: 'Detalhes', fornecedores: 'Fornecedores' };
    const sub = SUBTELAS[partes[1]];
    mostrarCabecalho((secao.titulo || '') + (sub ? ' › ' + sub : ''));
    UI.$('#lateral').classList.remove('aberta');

    const minha = ++navegacao;
    const main = UI.$('#conteudo');
    // a tela desenha numa área só dela; se a pessoa sair antes de carregar,
    // essa área já saiu da página e nada aparece por cima da tela nova
    const area = document.createElement('div');
    area.className = 'area-secao';
    area.innerHTML = '<p class="carregando">Carregando…</p>';
    main.replaceChildren(area);
    window.scrollTo(0, 0);
    try {
      await secao.render(area, partes.slice(1));
    } catch (e) {
      if (e.status === 401 || minha !== navegacao) return;
      area.innerHTML = `<div class="card erro-box"><p>${UI.esc(e.message)}</p>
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
    atualizarDados, situacaoAssinatura,
    TODOS,
    get config() { return config; }
  };
})();

document.addEventListener('DOMContentLoaded', App.iniciar);
