'use strict';

(() => {
  const { $$, esc } = UI;

  const DESCRICAO_PERFIS = `
    <div class="caixa-info pequeno">
      <strong>Administrador:</strong> tudo, incluindo usuários, configurações e relatórios financeiros.<br>
      <strong>Técnico:</strong> cria e edita orçamentos, vê custos e lucro, cuida de peças, preços e fornecedores.<br>
      <strong>Atendente:</strong> cadastra clientes, consulta orçamentos e registra aprovação e pagamento, sem ver custos.
    </div>`;

  App.registrar('usuarios', {
    titulo: 'Usuários',
    icone: '🔐',
    perfis: ['ADMIN'],
    async render(el) {
      const lista = await Api.get('/api/usuarios');
      const eu = App.usuario();

      const situacao = (u) => {
        if (!u.ativo) return '<span class="tag">desativado</span>';
        if (u.bloqueado) return '<span class="tag alerta">bloqueado (tentativas)</span>';
        if (u.deve_trocar_senha) return '<span class="tag">aguardando troca de senha</span>';
        return '<span class="tag ok">ativo</span>';
      };
      const colunas = [
        { titulo: 'Nome', render: (u) => esc(u.nome) + (u.id === eu.id ? ' <span class="suave">(você)</span>' : '') },
        { titulo: 'E-mail', campo: 'email' },
        { titulo: 'Perfil', render: (u) => esc(UI.PERFIS[u.perfil] || u.perfil) },
        { titulo: 'Situação', render: situacao },
        { titulo: 'Último acesso', campo: 'ultimo_login', tipo: 'dataHora' },
        { titulo: '', render: (u) => `<button type="button" class="btn ghost mini" data-editar="${u.id}">Editar</button>
            <button type="button" class="btn ghost mini" data-senha="${u.id}">Redefinir senha</button>` }
      ];

      el.innerHTML = `
        <div class="cab-secao"><h1>Usuários</h1><button type="button" class="btn" id="novo">+ Novo usuário</button></div>
        ${DESCRICAO_PERFIS}
        <section class="card">${UI.tabela(colunas, lista)}</section>`;

      const opcoesPerfil = Object.entries(UI.PERFIS);
      const campoSenha = () => `
        ${UI.campo('Senha temporária *', UI.input('senha_temporaria', UI.gerarSenha(), 'type="text" minlength="8" maxlength="72" autocomplete="off" required'))}
        <p class="suave pequeno">Mínimo de 8 caracteres, com letras e números. A pessoa terá de trocar no primeiro acesso.
          Passe a senha por um canal seguro.</p>`;

      UI.$('#novo', el).addEventListener('click', () => {
        UI.formulario({
          titulo: 'Novo usuário',
          corpo: `<div class="grid">
              ${UI.campo('Nome *', UI.input('nome', '', 'type="text" maxlength="120" required'))}
              ${UI.campo('E-mail (login) *', UI.input('email', '', 'type="email" maxlength="160" required'))}
              ${UI.campo('Perfil', UI.select('perfil', opcoesPerfil, 'ATENDENTE'))}
            </div>${campoSenha()}`
        }, async (d) => {
          await Api.post('/api/usuarios', d);
          UI.toast('Usuário criado. Anote a senha temporária antes de fechar.');
          App.rotear();
        });
      });

      $$('[data-editar]', el).forEach((b) => b.addEventListener('click', () => {
        const u = lista.find((x) => String(x.id) === b.dataset.editar);
        UI.formulario({
          titulo: 'Editar usuário',
          corpo: `<div class="grid">
              ${UI.campo('Nome *', UI.input('nome', u.nome, 'type="text" maxlength="120" required'))}
              ${UI.campo('E-mail (login) *', UI.input('email', u.email, 'type="email" maxlength="160" required'))}
              ${UI.campo('Perfil', UI.select('perfil', opcoesPerfil, u.perfil))}
            </div>
            <div class="acoes">${UI.check('ativo', 'Usuário ativo (pode entrar no sistema)', u.ativo)}</div>
            <p class="suave pequeno">Mudar o perfil ou desativar encerra na hora as sessões abertas desse usuário.</p>`
        }, async (d) => {
          await Api.put('/api/usuarios/' + u.id, d);
          UI.toast('Usuário atualizado.');
          App.rotear();
        });
      }));

      $$('[data-senha]', el).forEach((b) => b.addEventListener('click', () => {
        const u = lista.find((x) => String(x.id) === b.dataset.senha);
        UI.formulario({
          titulo: 'Redefinir senha – ' + u.nome,
          corpo: campoSenha() + '<p class="suave pequeno">Isso também desbloqueia o usuário e encerra as sessões abertas dele.</p>',
          botoes: '<button type="submit" class="btn">Redefinir</button>'
        }, async (d) => {
          await Api.post(`/api/usuarios/${u.id}/redefinir-senha`, d);
          UI.toast('Senha redefinida.');
          App.rotear();
        });
      }));
    }
  });
})();
