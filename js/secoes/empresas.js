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
  const ASSINATURA = { ativa: 'em dia', atrasada: 'atrasada', cancelada: 'cancelada', reembolsada: 'reembolsada' };
  const EVENTOS = {
    order_approved: 'Compra aprovada', subscription_renewed: 'Renovação', subscription_late: 'Atraso',
    subscription_canceled: 'Cancelamento', order_refunded: 'Reembolso', chargeback: 'Chargeback'
  };

  App.registrar('empresas', {
    titulo: 'Empresas (SaaS)',
    icone: '🏢',
    perfis: ['ADMIN'],
    somenteSuperAdmin: true,
    async render(el) {
      const [lista, pendentes] = await Promise.all([
        Api.get('/api/super/empresas'),
        Api.get('/api/super/pagamentos?pendentes=true').catch(() => [])
      ]);
      const hoje = UI.hojeIso();

      const situacao = (e) => {
        let html = `<span class="badge ${CLASSE[e.status] || ''}">${esc(STATUS_EMPRESA[e.status] || e.status)}</span>`;
        if (e.status === 'teste' && e.teste_ate) {
          html += e.teste_ate < hoje
            ? ' <span class="tag alerta">teste vencido</span>'
            : ` <span class="suave pequeno">até ${UI.data(e.teste_ate)}</span>`;
        }
        if (e.status === 'ativa' && e.pago_ate) {
          html += e.pago_ate < hoje
            ? ` <span class="tag alerta">venceu ${UI.data(e.pago_ate)}</span>`
            : ` <span class="suave pequeno">paga até ${UI.data(e.pago_ate)}</span>`;
        }
        if (e.assinatura_status && e.assinatura_status !== 'ativa') {
          html += ` <span class="tag alerta">${esc(ASSINATURA[e.assinatura_status] || e.assinatura_status)}</span>`;
        }
        return html;
      };

      const colunas = [
        { titulo: 'Nº', campo: 'id', num: true },
        { titulo: 'Empresa', render: (e) => `${esc(e.nome)}<br><span class="suave pequeno">${esc(e.admin_email || e.email || '')}</span>` },
        { titulo: 'Situação', render: situacao },
        { titulo: 'Plano', render: (e) => esc(PLANOS[e.plano] || e.plano)
          + (e.assinatura_periodo ? `<br><span class="suave pequeno">${esc(e.assinatura_periodo)}</span>` : '') },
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
          <div class="indicador"><div class="rotulo">Pagantes</div><div class="valor">${conta((e) => e.status === 'ativa' && e.pago_ate && e.pago_ate >= hoje)}</div></div>
          <div class="indicador"><div class="rotulo">Em teste</div><div class="valor">${conta((e) => e.status === 'teste' && (!e.teste_ate || e.teste_ate >= hoje))}</div></div>
          <div class="indicador"><div class="rotulo">Teste vencido</div><div class="valor">${conta((e) => e.status === 'teste' && e.teste_ate && e.teste_ate < hoje)}</div></div>
        </div>
        ${pendentes.length ? `
        <section class="card">
          <h2>Pagamentos da Kiwify sem empresa (${pendentes.length})</h2>
          <p class="suave pequeno">A pessoa pagou com um e-mail que não é de nenhuma assistência cadastrada.
            Se ela se cadastrar com esse e-mail, o pagamento é aplicado sozinho. Se já tem conta com outro e-mail, vincule aqui.</p>
          ${UI.tabela([
            { titulo: 'Recebido', campo: 'recebido_em', tipo: 'dataHora' },
            { titulo: 'Evento', render: (p) => esc(EVENTOS[p.evento] || p.evento) + (p.periodo ? ` · ${esc(p.periodo)}` : '') },
            { titulo: 'Cliente', render: (p) => `${esc(p.cliente_nome || '')}<br><span class="suave pequeno">${esc(p.email || '')}</span>` },
            { titulo: '', render: (p) => `<button type="button" class="btn ghost mini" data-vincular="${p.id}">Vincular</button>` }
          ], pendentes)}
        </section>` : ''}
        <section class="card">${UI.tabela(colunas, lista, { vazio: 'Nenhuma empresa cadastrada.' })}</section>
        <p class="suave pequeno">Empresas suspensas, canceladas ou com teste vencido não conseguem entrar no sistema,
          e quem estiver logado sai na próxima ação. Os dados continuam guardados.</p>`;

      $$('[data-vincular]', el).forEach((b) => b.addEventListener('click', () => {
        const p = pendentes.find((x) => String(x.id) === b.dataset.vincular);
        const opcoes = [['', 'Escolha a empresa…'], ...lista.map((x) => [String(x.id), `${x.nome} (${x.admin_email || x.email || 'sem e-mail'})`])];
        UI.formulario({
          titulo: 'Vincular pagamento',
          corpo: `
            <p>${esc(EVENTOS[p.evento] || p.evento)} de <strong>${esc(p.email || '')}</strong>
              ${p.periodo ? `(${esc(p.periodo)})` : ''}, recebido em ${UI.dataHora(p.recebido_em)}.</p>
            ${UI.campo('Aplicar na empresa', UI.select('empresa_id', opcoes, ''))}`,
          botoes: '<button type="submit" class="btn">Vincular e aplicar</button>'
        }, async (d) => {
          if (!d.empresa_id) throw new Error('Escolha a empresa.');
          const r = await Api.post(`/api/super/pagamentos/${p.id}/vincular`, { empresa_id: Number(d.empresa_id) });
          UI.toast(r.detalhe || 'Pagamento vinculado.');
          App.rotear();
        });
      }));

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
              ${UI.campo('Assinatura paga até', UI.input('pago_ate', e.pago_ate, 'type="date"'))}
            </div>
            ${e.assinatura_email ? `<p class="suave pequeno">E-mail da compra na Kiwify: ${esc(e.assinatura_email)}</p>` : ''}
            <div class="acoes"><button type="button" class="btn ghost mini" id="mais14">Prorrogar teste +14 dias</button></div>
            ${UI.campo('Observações internas', `<textarea name="observacoes" maxlength="2000">${esc(e.observacoes || '')}</textarea>`)}
            ${minha ? '<p class="suave pequeno">Esta é a sua empresa: a situação não pode ser alterada aqui.</p>' : ''}`
        }, async (d) => {
          const corpo = { plano: d.plano, teste_ate: d.teste_ate, observacoes: d.observacoes ?? '' };
          if (d.pago_ate && d.pago_ate !== e.pago_ate) corpo.pago_ate = d.pago_ate;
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
