'use strict';

App.registrar('painel', {
  titulo: 'Painel',
  icone: '🏠',
  async render(el) {
    const d = await Api.get('/api/relatorios/painel');
    const { esc, moeda } = UI;

    const indicador = (rotulo, valor, link, classe = '') => link
      ? `<a class="indicador ${classe}" href="${link}"><div class="rotulo">${esc(rotulo)}</div><div class="valor">${esc(valor)}</div></a>`
      : `<div class="indicador ${classe}"><div class="rotulo">${esc(rotulo)}</div><div class="valor">${esc(valor)}</div></div>`;

    const financeiros = App.pode('ADMIN') ? [
      indicador('Faturamento do mês', moeda(d.faturamento_mes), '#/relatorios/faturamento', 'financeiro'),
      indicador('Lucro do mês', moeda(d.lucro_mes), '#/relatorios/faturamento', 'financeiro'),
      indicador('A receber (aprovados)', moeda(d.a_receber), '#/orcamentos/status/aprovado', 'financeiro')
    ].join('') : '';

    const colunas = [
      { titulo: 'Nº', campo: 'numero' },
      { titulo: 'Data', campo: 'data', tipo: 'data' },
      { titulo: 'Cliente', campo: 'cliente' },
      { titulo: 'Equipamento', campo: 'equipamento' },
      { titulo: 'Status', campo: 'status', tipo: 'status' },
      { titulo: 'Total', campo: 'total', tipo: 'moeda' }
    ];

    el.innerHTML = `
      <div class="cab-secao">
        <h1>Olá, ${esc(App.usuario().nome.split(' ')[0])}</h1>
        ${App.pode('ADMIN', 'TECNICO') ? '<a class="btn" href="#/orcamentos/novo">+ Novo orçamento</a>' : ''}
      </div>
      <div class="indicadores">
        ${indicador('Orçamentos em aberto', d.em_aberto, '#/orcamentos/status/aberto')}
        ${indicador('Em aberto e vencidos', d.vencidos, '#/orcamentos/status/aberto')}
        ${indicador('Em execução (aprovados)', d.em_execucao, '#/orcamentos/status/aprovado')}
        ${indicador('Concluídos no mês', d.concluidos_mes, '#/orcamentos/status/concluido')}
        ${financeiros}
      </div>
      <section class="card">
        <div class="card-head"><h2>Últimos orçamentos</h2><a href="#/orcamentos">Ver todos</a></div>
        ${UI.tabela(colunas, d.recentes, { link: (l) => '#/orcamentos/ver/' + l.id, vazio: 'Nenhum orçamento ainda.' })}
      </section>`;
  }
});
