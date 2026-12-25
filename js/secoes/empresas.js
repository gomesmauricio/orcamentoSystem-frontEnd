'use strict';

/**
 * Área do dono do sistema (super administrador): todas as empresas
 * cadastradas, uso de cada uma e controle de assinatura.
 * Só aparece para os e-mails listados em SUPER_ADMIN_EMAILS na API.
 */
(() => {
  const { $$, esc } = UI;

  const STATUS_EMPRESA = { teste: 'Em teste', ativa: 'Ativa', suspensa: 'Suspensa', cancelada: 'Cancelada' };
  const PLANOS = { teste: 'Teste', basico: 'Básico', profissional: 'Profissional' };
  const CLASSE = { teste: 'st-aberto', ativa: 'st-concluido', suspensa: 'st-recusado', cancelada: 'st-cancelado' };

  App.registrar('empresas', {
    titulo: 'Empresas (SaaS)',
    icone: '🏢',
    perfis: ['ADMIN'],
    somenteSuperAdmin: true,
    async render(el) {
      const lista = await Api.get('/api/super/empresas');
      const hoje = UI.hojeIso();

      const situacao = (e) => {
        let html = `<span class="badge ${CLASSE[e.status] || ''}">${esc(STATUS_EMPRESA[e.status] || e.status)}</span>`;
        if (e.status === 'teste' && e.teste_ate) {
          html += e.teste_ate < hoje
            ? ' <span class="tag alerta">teste vencido</span>'
            : ` <span class="suave pequeno">até ${UI.data(e.teste_ate)}</span>`;
        }
        return html;
      };

      const colunas = [
        { titulo: 'Nº', campo: 'id', num: true },
        { titulo: 'Empresa', render: (e) => `${esc(e.nome)}<br><span class="suave pequeno">${esc(e.admin_email || e.email || '')}</span>` },
        { titulo: 'Situação', render: situacao },
        { titulo: 'Plano', render: (e) => esc(PLANOS[e.plano] || e.plano) },
        { titulo: 'Usuários', campo: 'usuarios', num: true },
        { titulo: 'Orçamentos', campo: 'orcamentos', num: true },
        { titulo: 'Últimos 30 dias', campo: 'orcamentos_30_dias', num: true },
        { titulo: 'Último acesso', campo: 'ultimo_acesso', tipo: 'dataHora' },
        { titulo: 'Cadastro', campo: 'criado_em', tipo: 'data' },
        { titulo: '', render: (e) => `<button type="button" class="btn ghost mini" data-editar="${e.id}">Gerenciar</button>` }
      ];

      const conta = (f) => lista.filter(f).length;
      el.innerHTML = `
        <div class="cab-secao"><h1>Empresas (SaaS)</h1></div>
        <div class="indicadores">
          <div class="indicador"><div class="rotulo">Empresas</div><div class="valor">${lista.length}</div></div>
          <div class="indicador"><div class="rotulo">Ativas (pagantes)</div><div class="valor">${conta((e) => e.status === 'ativa')}</div></div>
          <div class="indicador"><div class="rotulo">Em teste</div><div class="valor">${conta((e) => e.status === 'teste' && (!e.teste_ate || e.teste_ate >= hoje))}</div></div>
          <div class="indicador"><div class="rotulo">Teste vencido</div><div class="valor">${conta((e) => e.status === 'teste' && e.teste_ate && e.teste_ate < hoje)}</div></div>
        </div>
        <section class="card">${UI.tabela(colunas, lista, { vazio: 'Nenhuma empresa cadastrada.' })}</section>
        <p class="suave pequeno">Empresas suspensas, canceladas ou com teste vencido não conseguem entrar no sistema,
          e quem estiver logado sai na próxima ação. Os dados continuam guardados.</p>`;

      $$('[data-editar]', el).forEach((b) => b.addEventListener('click', () => {
        const e = lista.find((x) => String(x.id) === b.dataset.editar);
        const minha = e.id === Api.empresa()?.id;
        const m = UI.formulario({
          titulo: 'Gerenciar – ' + e.nome,
          corpo: `
            <div class="dados"><dl>
              <dt>Administrador</dt><dd>${esc(e.admin_nome || '–')} · ${esc(e.admin_email || '–')}</dd>
              <dt>Telefone</dt><dd>${esc(e.telefone || '–')}</dd>
              <dt>CNPJ</dt><dd>${esc(e.cnpj || '–')}</dd>
              <dt>Uso</dt><dd>${esc(e.clientes)} clientes · ${esc(e.orcamentos)} orçamentos</dd>
            </dl></div>
            <div class="grid">
              ${UI.campo('Situação', UI.select('status', Object.entries(STATUS_EMPRESA), e.status, minha ? 'disabled' : ''))}
              ${UI.campo('Plano', UI.select('plano', Object.entries(PLANOS), e.plano))}
              ${UI.campo('Teste grátis até', UI.input('teste_ate', e.teste_ate, 'type="date"'))}
            </div>
            <div class="acoes"><button type="button" class="btn ghost mini" id="mais14">Prorrogar teste +14 dias</button></div>
            ${UI.campo('Observações internas', `<textarea name="observacoes" maxlength="2000">${esc(e.observacoes || '')}</textarea>`)}
            ${minha ? '<p class="suave pequeno">Esta é a sua empresa: a situação não pode ser alterada aqui.</p>' : ''}`
        }, async (d) => {
          const corpo = { plano: d.plano, teste_ate: d.teste_ate, observacoes: d.observacoes ?? '' };
          if (!minha) corpo.status = d.status;
          await Api.patch('/api/super/empresas/' + e.id, corpo);
          UI.toast('Empresa atualizada.');
          App.rotear();
        });
        UI.$('#mais14', m.form).addEventListener('click', () => {
          const campo = UI.$('[name=teste_ate]', m.form);
          const base = campo.value && campo.value > hoje ? new Date(campo.value + 'T12:00:00') : new Date();
          base.setDate(base.getDate() + 14);
          campo.value = new Date(base.getTime() - base.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
          const status = UI.$('[name=status]', m.form);
          if (!status.disabled && status.value !== 'ativa') status.value = 'teste';
        });
      }));
    }
  });
})();
