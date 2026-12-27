'use strict';

(() => {
  const { $, esc, moeda, num } = UI;

  const ABAS = [
    { id: 'faturamento', titulo: 'Faturamento e lucro', perfis: ['ADMIN'] },
    { id: 'clientes', titulo: 'Clientes', perfis: ['ADMIN'] },
    { id: 'pecas', titulo: 'Peças mais usadas', perfis: ['ADMIN'] },
    { id: 'precos', titulo: 'Histórico de preços', perfis: ['ADMIN'] },
    { id: 'meu-mes', titulo: 'Meu mês', perfis: ['ADMIN', 'TECNICO'] }
  ];

  App.registrar('relatorios', {
    titulo: 'Relatórios',
    icone: '📊',
    perfis: ['ADMIN', 'TECNICO'],
    async render(el, [aba]) {
      const disponiveis = ABAS.filter((a) => App.pode(...a.perfis));
      const atual = disponiveis.find((a) => a.id === aba) || disponiveis[0];
      el.innerHTML = `
        <div class="cab-secao"><h1>Relatórios</h1></div>
        <nav class="abas">${disponiveis.map((a) =>
          `<a href="#/relatorios/${a.id}" class="${a.id === atual.id ? 'ativo' : ''}">${esc(a.titulo)}</a>`).join('')}</nav>
        <div id="relatorio"></div>`;
      const alvo = $('#relatorio', el);
      const telas = { faturamento, clientes, pecas, precos, 'meu-mes': meuMes };
      await telas[atual.id](alvo);
    }
  });

  const botaoCSV = '<button type="button" class="btn ghost mini" data-csv>⬇ Baixar planilha (CSV)</button>';
  const ligarCSV = (el, nome, colunas, linhas) => {
    const b = $('[data-csv]', el);
    if (b) b.addEventListener('click', () => UI.baixarCSV(nome, colunas, linhas));
  };

  // ---------------------------------------------------------------- faturamento

  async function faturamento(el) {
    el.innerHTML = `
      <section class="card">
        <form class="linha-filtros" id="filtro">
          ${UI.campo('Período', UI.select('meses', [['6', 'Últimos 6 meses'], ['12', 'Últimos 12 meses'], ['24', 'Últimos 24 meses']], '12'))}
        </form>
      </section>
      <div id="dados"><p class="carregando">Carregando…</p></div>`;
    const sel = $('[name=meses]', el);
    const carregar = async () => {
      const linhas = await Api.get('/api/relatorios/faturamento-mensal', { meses: sel.value });
      const soma = (k) => linhas.reduce((s, l) => s + num(l[k]), 0);
      const fat = soma('faturamento');
      const servicos = soma('servicos_concluidos');
      const aprov = soma('aprovados');
      const recus = soma('recusados');
      const maior = Math.max(1, ...linhas.map((l) => num(l.faturamento)));

      const colunas = [
        { titulo: 'Mês', campo: 'mes', tipo: 'mes' },
        { titulo: 'Orçamentos', campo: 'orcamentos_emitidos', num: true },
        { titulo: 'Aprovados', campo: 'aprovados', num: true },
        { titulo: 'Recusados', campo: 'recusados', num: true },
        { titulo: 'Aprovação', campo: 'taxa_aprovacao_pct', tipo: 'pct' },
        { titulo: 'Concluídos', campo: 'servicos_concluidos', num: true },
        { titulo: 'Faturamento', campo: 'faturamento', tipo: 'moeda' },
        { titulo: 'Custo peças', campo: 'custo_pecas', tipo: 'moeda' },
        { titulo: 'Lucro bruto', campo: 'lucro_bruto', tipo: 'moeda' },
        { titulo: 'Ticket médio', campo: 'ticket_medio', tipo: 'moeda' }
      ];

      $('#dados', el).innerHTML = `
        <div class="indicadores">
          <div class="indicador financeiro"><div class="rotulo">Faturamento</div><div class="valor">${moeda(fat)}</div></div>
          <div class="indicador financeiro"><div class="rotulo">Lucro bruto</div><div class="valor">${moeda(soma('lucro_bruto'))}</div></div>
          <div class="indicador"><div class="rotulo">Serviços concluídos</div><div class="valor">${servicos}</div></div>
          <div class="indicador"><div class="rotulo">Ticket médio</div><div class="valor">${moeda(servicos ? fat / servicos : 0)}</div></div>
          <div class="indicador"><div class="rotulo">Taxa de aprovação</div><div class="valor">${aprov + recus ? UI.pct(100 * aprov / (aprov + recus)) : '–'}</div></div>
        </div>
        <section class="card">
          <h2>Faturamento por mês</h2>
          <div class="legenda"><span>Faturamento</span><span class="lucro">Lucro bruto</span></div>
          <div class="grafico">${linhas.length ? linhas.map((l) => `
            <div class="barra-linha">
              <span>${UI.mes(l.mes)}</span>
              <div class="trilho">
                <div class="barra" data-largura="${(100 * num(l.faturamento) / maior).toFixed(1)}"></div>
                <div class="barra lucro" data-largura="${(100 * Math.max(0, num(l.lucro_bruto)) / maior).toFixed(1)}"></div>
              </div>
              <strong class="num">${moeda(l.faturamento)}</strong>
            </div>`).join('') : '<p class="vazio">Sem dados no período.</p>'}
          </div>
        </section>
        <section class="card">
          <div class="card-head"><h2>Detalhe mensal</h2>${botaoCSV}</div>
          ${UI.tabela(colunas, linhas, { vazio: 'Sem dados no período.' })}
          <p class="suave pequeno">Orçamentos e aprovação contam pelo mês de criação; faturamento e lucro, pelo mês de conclusão.</p>
        </section>`;
      // larguras das barras (via JS, permitido pela política de segurança)
      el.querySelectorAll('[data-largura]').forEach((b) => { b.style.width = b.dataset.largura + '%'; });
      ligarCSV(el, 'faturamento-mensal.csv', colunas.map((c) => [c.campo, c.titulo]), linhas);
    };
    sel.addEventListener('change', carregar);
    await carregar();
  }

  // ---------------------------------------------------------------- clientes

  async function clientes(el) {
    const linhas = await Api.get('/api/relatorios/clientes');
    const colunas = [
      { titulo: 'Cliente', campo: 'nome' },
      { titulo: 'Telefone', campo: 'telefone' },
      { titulo: 'Origem', campo: 'origem' },
      { titulo: 'Orçamentos', campo: 'orcamentos', num: true },
      { titulo: 'Concluídos', campo: 'concluidos', num: true },
      { titulo: 'Total gasto', campo: 'total_gasto', tipo: 'moeda' },
      { titulo: 'Lucro gerado', campo: 'lucro_gerado', tipo: 'moeda' },
      { titulo: 'Último atendimento', campo: 'ultimo_atendimento', tipo: 'data' }
    ];
    const seisMeses = new Date();
    seisMeses.setMonth(seisMeses.getMonth() - 6);
    const sumidos = linhas.filter((l) => l.ultimo_atendimento && new Date(l.ultimo_atendimento) < seisMeses).length;

    el.innerHTML = `
      <div class="indicadores">
        <div class="indicador"><div class="rotulo">Clientes</div><div class="valor">${linhas.length}</div></div>
        <div class="indicador"><div class="rotulo">Já compraram</div><div class="valor">${linhas.filter((l) => l.concluidos > 0).length}</div></div>
        <div class="indicador"><div class="rotulo">Sem voltar há 6+ meses</div><div class="valor">${sumidos}</div></div>
      </div>
      <section class="card">
        <div class="card-head"><h2>Ranking de clientes</h2>${botaoCSV}</div>
        ${UI.tabela(colunas, linhas, { link: (l) => '#/clientes/ver/' + l.id })}
      </section>`;
    ligarCSV(el, 'clientes.csv', colunas.map((c) => [c.campo, c.titulo]), linhas);
  }

  // ---------------------------------------------------------------- peças

  async function pecas(el) {
    const linhas = await Api.get('/api/relatorios/pecas-mais-usadas');
    const colunas = [
      { titulo: 'Peça', campo: 'peca' },
      { titulo: 'Categoria', render: (l) => esc(UI.CATEGORIAS[l.categoria] || l.categoria) },
      { titulo: 'Qtd', campo: 'quantidade', num: true },
      { titulo: 'Serviços', campo: 'servicos', num: true },
      { titulo: 'Custo médio', campo: 'custo_medio', tipo: 'moeda' },
      { titulo: 'Menor custo', campo: 'menor_custo', tipo: 'moeda' },
      { titulo: 'Maior custo', campo: 'maior_custo', tipo: 'moeda' },
      { titulo: 'Preço médio cobrado', campo: 'preco_medio_cobrado', tipo: 'moeda' },
      { titulo: 'Lucro total', campo: 'lucro_total', tipo: 'moeda' },
      { titulo: 'Última vez', campo: 'ultima_vez', tipo: 'data' }
    ];
    el.innerHTML = `
      <section class="card">
        <div class="card-head"><h2>Peças mais usadas (orçamentos aprovados e concluídos)</h2>${botaoCSV}</div>
        ${UI.tabela(colunas, linhas, { link: (l) => l.peca_id ? '#/pecas/ver/' + l.peca_id : null })}
      </section>`;
    ligarCSV(el, 'pecas-mais-usadas.csv',
      [['peca', 'Peça'], ['categoria', 'Categoria'], ...colunas.slice(2).map((c) => [c.campo, c.titulo])], linhas);
  }

  // ---------------------------------------------------------------- preços

  async function precos(el) {
    el.innerHTML = `
      <section class="card">
        <p class="suave">Tire dúvidas sobre preços passados: quanto você pagou em cada compra ou cotação e quanto cobrou em cada orçamento.</p>
        <form id="filtro" class="linha-filtros">
          ${UI.campo('Peça', '<input name="busca" type="search" placeholder="Ex.: bateria, tela 15,6, SSD">')}
          ${UI.campo('Equipamento / modelo', '<input name="equipamento" type="search" placeholder="Ex.: 3437">')}
          ${UI.campo('Categoria', UI.select('categoria', [['', 'Todas'], ...Object.entries(UI.CATEGORIAS)], ''))}
          ${UI.campo('Período', UI.select('meses', [['3', '3 meses'], ['6', '6 meses'], ['12', '12 meses'], ['24', '24 meses'], ['60', '5 anos']], '12'))}
          <button class="btn" type="submit">Buscar</button>
        </form>
      </section>
      <div id="dados"></div>`;

    const colunas = [
      { titulo: 'Data', campo: 'data', tipo: 'data' },
      { titulo: 'Origem', render: (l) => l.origem === 'orcamento' ? `<span class="tag">orçamento</span> ${esc(l.referencia || '')}`
        : l.origem === 'compra' ? '<span class="tag ok">compra</span>' : '<span class="tag">cotação</span>' },
      { titulo: 'Peça', campo: 'descricao' },
      { titulo: 'Equipamento', campo: 'equipamento' },
      { titulo: 'Fornecedor', campo: 'fornecedor' },
      { titulo: 'Custo', campo: 'custo', tipo: 'moeda' },
      { titulo: 'Cobrado', campo: 'preco_cobrado', tipo: 'moeda' }
    ];
    const form = $('#filtro', el);
    const carregar = async () => {
      const linhas = await Api.get('/api/relatorios/historico-precos', UI.dadosForm(form));
      const custos = linhas.map((l) => num(l.custo));
      const cobrados = linhas.filter((l) => l.preco_cobrado != null).map((l) => num(l.preco_cobrado));
      const media = (a) => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
      $('#dados', el).innerHTML = `
        ${linhas.length ? `<div class="indicadores">
          <div class="indicador"><div class="rotulo">Menor custo</div><div class="valor">${moeda(Math.min(...custos))}</div></div>
          <div class="indicador"><div class="rotulo">Maior custo</div><div class="valor">${moeda(Math.max(...custos))}</div></div>
          <div class="indicador"><div class="rotulo">Custo médio</div><div class="valor">${moeda(media(custos))}</div></div>
          <div class="indicador"><div class="rotulo">Preço médio cobrado</div><div class="valor">${moeda(media(cobrados))}</div></div>
        </div>` : ''}
        <section class="card">
          <div class="card-head"><h2>${linhas.length} registro(s)</h2>${linhas.length ? botaoCSV : ''}</div>
          ${UI.tabela(colunas, linhas, {
            link: (l) => l.origem === 'orcamento' ? null : (l.peca_id ? '#/pecas/ver/' + l.peca_id : null),
            vazio: 'Nada encontrado. Tente outro termo ou um período maior.'
          })}
        </section>`;
      ligarCSV(el, 'historico-precos.csv', [['data', 'Data'], ['origem', 'Origem'], ['referencia', 'Orçamento'],
        ['descricao', 'Peça'], ['equipamento', 'Equipamento'], ['fornecedor', 'Fornecedor'], ['custo', 'Custo'],
        ['preco_cobrado', 'Cobrado']], linhas);
    };
    form.addEventListener('submit', (e) => { e.preventDefault(); carregar().catch(UI.erro); });
    await carregar();
  }
  // ---------------------------------------------------------------- meu mês

  /** Orçamentos que a pessoa logada criou no mês e os dela faturados (concluídos com pagamento). */
  async function meuMes(el) {
    const hoje = new Date();
    const mesAtual = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
    el.innerHTML = `
      <section class="card">
        <form class="linha-filtros" id="filtro">
          ${UI.campo('Mês', `<input name="mes" type="month" value="${mesAtual}" max="${mesAtual}">`)}
        </form>
      </section>
      <div id="dados"><p class="carregando">Carregando…</p></div>`;
    const campo = $('[name=mes]', el);
    const FORMAS = { pix: 'Pix', dinheiro: 'Dinheiro', debito: 'Débito', credito: 'Crédito', misto: 'Misto' };
    const carregar = async () => {
      const alvo = $('#dados', el);
      try {
        const r = await Api.get('/api/relatorios/meu-mes', { mes: campo.value || mesAtual });
        alvo.innerHTML = `
          <div class="indicadores">
            <div class="indicador"><div class="rotulo">Orçamentos que gerei</div><div class="valor">${r.gerados_qtd}</div><div class="suave pequeno">${moeda(r.gerados_total)} em orçamentos</div></div>
            <div class="indicador"><div class="rotulo">Faturados</div><div class="valor">${r.faturados_qtd}</div><div class="suave pequeno">serviços meus pagos no mês</div></div>
            <div class="indicador"><div class="rotulo">Total faturado</div><div class="valor">${moeda(r.faturados_total)}</div></div>
          </div>
          <section class="card">
            <h2>Faturados no mês</h2>
            ${UI.tabela([
              { titulo: 'Nº', campo: 'numero' },
              { titulo: 'Concluído em', campo: 'data', tipo: 'data' },
              { titulo: 'Cliente', campo: 'cliente' },
              { titulo: 'Equipamento', campo: 'equipamento' },
              { titulo: 'Pagamento', render: (l) => esc(FORMAS[l.forma_pagamento] || l.forma_pagamento || '') },
              { titulo: 'Recebido', campo: 'valor_recebido', tipo: 'moeda' }
            ], r.faturados, { link: (l) => '#/orcamentos/ver/' + l.id, vazio: 'Nenhum serviço seu foi pago neste mês.' })}
          </section>
          <section class="card">
            <h2>Orçamentos que gerei no mês</h2>
            ${UI.tabela([
              { titulo: 'Nº', campo: 'numero' },
              { titulo: 'Data', campo: 'data', tipo: 'data' },
              { titulo: 'Cliente', campo: 'cliente' },
              { titulo: 'Equipamento', campo: 'equipamento' },
              { titulo: 'Status', campo: 'status', tipo: 'status' },
              { titulo: 'Total', campo: 'total', tipo: 'moeda' }
            ], r.gerados, { link: (l) => '#/orcamentos/ver/' + l.id, vazio: 'Você não gerou orçamentos neste mês.' })}
          </section>`;
      } catch (e) { alvo.innerHTML = `<p class="vazio">${esc(e.message)}</p>`; }
    };
    campo.addEventListener('change', carregar);
    carregar();
  }
})();
