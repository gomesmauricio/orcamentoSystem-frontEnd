'use strict';

App.registrar('conta', {
  titulo: 'Minha conta',
  icone: '👤',
  menu: false,
  async render(el) {
    const u = await Api.get('/api/auth/me');
    const { esc } = UI;
    const obrigatoria = u.deve_trocar_senha;

    const permissoes = {
      ADMIN: 'Acesso total: orçamentos, clientes, peças, relatórios financeiros, usuários e configurações.',
      TECNICO: 'Orçamentos (criar e editar), clientes, peças, fornecedores, histórico de preços e custos.',
      ATENDENTE: 'Clientes e acompanhamento de orçamentos (aprovar, recusar, concluir e registrar pagamento), sem ver custos.'
    };

    el.innerHTML = `
      <div class="cab-secao"><h1>Minha conta</h1></div>
      ${obrigatoria ? '<div class="caixa-alerta"><strong>Troque sua senha temporária</strong> para começar a usar o sistema.</div>' : ''}
      <div class="duas-colunas">
        <section class="card dados">
          <h2>Meus dados</h2>
          <dl>
            <dt>Nome</dt><dd>${esc(u.nome)}</dd>
            <dt>E-mail</dt><dd>${esc(u.email)}</dd>
            <dt>Perfil</dt><dd>${esc(UI.PERFIS[u.perfil] || u.perfil)}</dd>
            <dt>O que posso fazer</dt><dd>${esc(permissoes[u.perfil] || '')}</dd>
            <dt>Último acesso</dt><dd>${UI.dataHora(u.ultimo_login)}</dd>
            ${u.empresa ? `
            <dt>Empresa</dt><dd>${esc(u.empresa.nome)}</dd>
            <dt>Assinatura</dt><dd>${esc({ teste: 'Teste grátis', basico: 'Plano básico', profissional: 'Plano profissional' }[u.empresa.plano] || u.empresa.plano)}
              ${u.empresa.status === 'teste' && u.empresa.teste_ate ? ` · até ${UI.data(u.empresa.teste_ate)}` : ''}</dd>` : ''}
          </dl>
        </section>
        <form class="card" id="formSenha" novalidate>
          <h2>Trocar senha</h2>
          <div class="grid">
            ${UI.campo('Senha atual', '<input name="senha_atual" type="password" autocomplete="current-password" required>', 'full')}
            ${UI.campo('Nova senha', '<input name="nova_senha" type="password" autocomplete="new-password" minlength="8" maxlength="72" required>', 'full')}
            ${UI.campo('Repita a nova senha', '<input name="confirmacao" type="password" autocomplete="new-password" required>', 'full')}
          </div>
          <p class="suave pequeno">Mínimo de 8 caracteres, com letras e números.</p>
          <div class="acoes"><button class="btn" type="submit">Trocar senha</button></div>
        </form>
      </div>
      <section class="card">
        <h2>Segurança</h2>
        <p class="suave">Esqueceu o sistema aberto em outro computador? Encerre todas as sessões. Você também vai precisar entrar de novo aqui.</p>
        <button type="button" class="btn ghost perigo" id="encerrar">Sair de todos os dispositivos</button>
      </section>`;

    const form = UI.$('#formSenha', el);
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const d = UI.dadosForm(form);
      if (!d.senha_atual || !d.nova_senha) return UI.toast('Preencha as senhas.', 'erro');
      if (d.nova_senha !== d.confirmacao) return UI.toast('A confirmação não confere com a nova senha.', 'erro');
      if (d.nova_senha.length < 8 || !/\d/.test(d.nova_senha) || !/\p{L}/u.test(d.nova_senha)) {
        return UI.toast('A nova senha precisa ter 8 caracteres ou mais, com letras e números.', 'erro');
      }
      try {
        const resp = await Api.post('/api/auth/trocar-senha', { senha_atual: d.senha_atual, nova_senha: d.nova_senha });
        App.novaSessao(resp);
        form.reset();
        UI.toast('Senha alterada.');
        if (obrigatoria) location.hash = '#/painel';
      } catch (e) { UI.erro(e); }
    });

    UI.$('#encerrar', el).addEventListener('click', async () => {
      if (!await UI.confirmar('Encerrar todas as suas sessões, inclusive esta?', 'Encerrar')) return;
      try { await Api.post('/api/auth/encerrar-sessoes'); } catch (e) { /* sai de qualquer forma */ }
      Api.sair('saiu');
    });
  }
});
