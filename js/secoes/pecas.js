'use strict';

(() => {
  const { $, $$, esc, moeda } = UI;
  const CATEGORIAS = Object.entries(UI.CATEGORIAS);

  App.registrar('pecas', {
    // técnico: só o catálogo, para consulta (sem custos, fornecedores e histórico)
    get titulo() { return App.pode('ADMIN') ? 'Peças e fornecedores' : 'Catálogo de peças'; },
    icone: '🔧',
    perfis: ['ADMIN', 'TECNICO'],
    async render(el, [acao, id]) {
      if (!App.pode('ADMIN')) return catalogoConsulta(el);
      if (acao === 'ver') return ver(el, id);
      if (acao === 'fornecedores') return fornecedores(el);
      return catalogo(el);
    }
  });

  const abas = (ativa) => `
    <nav class="abas">
      <a href="#/pecas" class="${ativa === 'catalogo' ? 'ativo' : ''}">Catálogo de peças</a>
      <a href="#/pecas/fornecedores" class="${ativa === 'fornecedores' ? 'ativo' : ''}">Fornecedores</a>
    </nav>`;

  // ================================================================ catálogo (técnico)

  async function catalogoConsulta(el) {
    el.innerHTML = `
      <div class="cab-secao"><h1>Catálogo de peças</h1></div>
      <section class="card">
        <form id="filtro" class="linha-filtros">
          ${UI.campo('Buscar', '<input name="busca" type="search" placeholder="Descrição, código, marca ou modelo compatível">')}
          ${UI.campo('Categoria', UI.select('categoria', [['', 'Todas'], ...CATEGORIAS], ''))}
          <button class="btn" type="submit">Buscar</button>
        </form>
        <p class="suave pequeno">Preço ao cliente já com a margem da assistência. Peça nova ou preço desatualizado: fale com o administrador.</p>
      </section>
      <section class="card"><div id="resultado"><p class="carregando">Carregando…</p></div></section>`;
    const colunas = [
      { titulo: 'Peça', render: (p) => esc(p.descricao) + (p.ativo ? '' : ' <span class="tag">inativa</span>') },
      { titulo: 'Categoria', render: (p) => esc(UI.CATEGORIAS[p.categoria] || p.categoria) },
      { titulo: 'Código', campo: 'codigo' },
      { titulo: 'Serve em', campo: 'compatibilidade' },
      { titulo: 'Preço ao cliente', render: (p) => p.preco_sugerido != null ? moeda(p.preco_sugerido) : '<span class="suave">sem preço</span>', num: true }
    ];
    const form = $('#filtro', el);
    const carregar = async () => {
      const alvo = $('#resultado', el);
      try {
        const linhas = await Api.get('/api/pecas', UI.dadosForm(form));
        alvo.innerHTML = UI.tabela(colunas, linhas, { vazio: 'Nenhuma peça encontrada.' });
      } catch (e) { alvo.innerHTML = `<p class="vazio">${esc(e.message)}</p>`; }
    };
    form.addEventListener('submit', (e) => { e.preventDefault(); carregar(); });
    $('[name=categoria]', form).addEventListener('change', carregar);
    $('[name=busca]', form).addEventListener('input', UI.debounce(carregar, 400));
    carregar();
  }

  // ================================================================ catálogo

  async function catalogo(el) {
    el.innerHTML = `
      <div class="cab-secao"><h1>Peças e fornecedores</h1><div class="acoes-cab"><a class="btn ghost" href="#/importar/pecas">📥 Importar planilha</a><button type="button" class="btn" id="nova">+ Nova peça</button></div></div>
      ${abas('catalogo')}
      <section class="card">
        <form id="filtro" class="linha-filtros">
          ${UI.campo('Buscar', '<input name="busca" type="search" placeholder="Descrição, código, marca ou modelo compatível">')}
          ${UI.campo('Categoria', UI.select('categoria', [['', 'Todas'], ...CATEGORIAS], ''))}
          <button class="btn" type="submit">Buscar</button>
        </form>
      </section>
      <section class="card"><div id="resultado"><p class="carregando">Carregando…</p></div></section>`;

    const colunas = [
      { titulo: 'Peça', render: (p) => esc(p.descricao) + (p.ativo ? '' : ' <span class="tag">inativa</span>') },
      { titulo: 'Categoria', render: (p) => esc(UI.CATEGORIAS[p.categoria] || p.categoria) },
      { titulo: 'Código', campo: 'codigo' },
      { titulo: 'Serve em', campo: 'compatibilidade' },
      { titulo: 'Último custo', campo: 'ultimo_custo', tipo: 'moeda' },
      { titulo: 'Em', campo: 'ultimo_custo_em', tipo: 'data' }
    ];
    const form = $('#filtro', el);
    const carregar = async () => {
      const alvo = $('#resultado', el);
      try {
        const linhas = await Api.get('/api/pecas', UI.dadosForm(form));
        alvo.innerHTML = UI.tabela(colunas, linhas, { link: (p) => '#/pecas/ver/' + p.id, vazio: 'Nenhuma peça encontrada.' });
      } catch (e) { alvo.innerHTML = `<p class="vazio">${esc(e.message)}</p>`; }
    };
    form.addEventListener('submit', (e) => { e.preventDefault(); carregar(); });
    $('[name=categoria]', form).addEventListener('change', carregar);
    $('[name=busca]', form).addEventListener('input', UI.debounce(carregar, 400));
    $('#nova', el).addEventListener('click', () => formPeca(null, (p) => { location.hash = '#/pecas/ver/' + p.id; }));
    carregar();
  }

  function formPeca(p, depois) {
    UI.formulario({
      titulo: p ? 'Editar peça' : 'Nova peça',
      corpo: `
        <div class="grid">
          ${UI.campo('Descrição *', UI.input('descricao', p?.descricao, 'type="text" maxlength="150" required'), 'full')}
          ${UI.campo('Categoria', UI.select('categoria', CATEGORIAS, p?.categoria || 'outros'))}
          ${UI.campo('Marca', UI.input('marca', p?.marca, 'type="text" maxlength="40"'))}
          ${UI.campo('Código / part number', UI.input('codigo', p?.codigo, 'type="text" maxlength="60" placeholder="Ex.: MR90Y"'))}
          ${UI.campo('Modelos compatíveis', UI.input('compatibilidade', p?.compatibilidade, 'type="text" maxlength="200"'), 'full')}
        </div>
        ${p ? `<div class="acoes">${UI.check('ativo', 'Peça ativa (aparece na lista do orçamento)', p.ativo)}</div>` : ''}`
    }, async (d) => {
      if (!d.descricao) throw new Error('Informe a descrição da peça.');
      const salva = p ? await Api.put('/api/pecas/' + p.id, d) : await Api.post('/api/pecas', d);
      UI.toast('Peça salva.');
      depois(salva);
    });
  }

  // ================================================================ detalhe da peça

  async function ver(el, id) {
    const [p, forn] = await Promise.all([Api.get('/api/pecas/' + id), Api.get('/api/fornecedores')]);
    const custos = p.precos.map((x) => Number(x.custo));
    const resumo = custos.length
      ? `<div class="indicadores">
          <div class="indicador"><div class="rotulo">Último custo</div><div class="valor">${moeda(p.ultimo_custo)}</div></div>
          <div class="indicador"><div class="rotulo">Menor custo registrado</div><div class="valor">${moeda(Math.min(...custos))}</div></div>
          <div class="indicador"><div class="rotulo">Maior custo registrado</div><div class="valor">${moeda(Math.max(...custos))}</div></div>
          <div class="indicador"><div class="rotulo">Registros</div><div class="valor">${custos.length}</div></div>
        </div>` : '';

    const colPrecos = [
      { titulo: 'Data', campo: 'data', tipo: 'data' },
      { titulo: 'Tipo', render: (x) => x.tipo === 'compra' ? '<span class="tag ok">compra</span>' : '<span class="tag">cotação</span>' },
      { titulo: 'Fornecedor', campo: 'fornecedor' },
      { titulo: 'Custo', campo: 'custo', tipo: 'moeda' },
      { titulo: 'Observações', campo: 'observacoes' },
      { titulo: '', render: (x) => `<button type="button" class="btn-x" data-excluir-preco="${x.id}" title="Excluir registro" aria-label="Excluir registro">✕</button>` }
    ];
    const colUsos = [
      { titulo: 'Orçamento', campo: 'numero' },
      { titulo: 'Data', campo: 'data', tipo: 'data' },
      { titulo: 'Status', campo: 'status', tipo: 'status' },
      { titulo: 'Qtd', campo: 'quantidade', num: true },
      { titulo: 'Custo', campo: 'custo_unitario', tipo: 'moeda' },
      { titulo: 'Cobrado', campo: 'preco_unitario', tipo: 'moeda' }
    ];

    el.innerHTML = `
      <a class="voltar" href="#/pecas">← Catálogo</a>
      <div class="cab-secao">
        <h1>${esc(p.descricao)} ${p.ativo ? '' : '<span class="tag">inativa</span>'}</h1>
        <div class="acoes">
          <button type="button" class="btn" id="registrar">+ Registrar preço</button>
          <button type="button" class="btn ghost" id="editar">✏️ Editar</button>
          ${App.pode('ADMIN') ? '<button type="button" class="btn ghost perigo" id="excluir">Excluir</button>' : ''}
        </div>
      </div>
      <section class="card dados"><dl>
        <dt>Categoria</dt><dd>${esc(UI.CATEGORIAS[p.categoria] || p.categoria)}</dd>
        <dt>Marca</dt><dd>${esc(p.marca || '–')}</dd>
        <dt>Código</dt><dd>${esc(p.codigo || '–')}</dd>
        <dt>Serve em</dt><dd>${esc(p.compatibilidade || '–')}</dd>
      </dl></section>
      ${resumo}
      <section class="card"><h2>Histórico de preços</h2>${UI.tabela(colPrecos, p.precos, { vazio: 'Nenhum preço registrado. Use "Registrar preço" a cada compra ou cotação.' })}</section>
      <section class="card"><h2>Usada nos orçamentos</h2>${UI.tabela(colUsos, p.usos, { link: (u) => '#/orcamentos/ver/' + u.orcamento_id, vazio: 'Ainda não foi usada em orçamentos.' })}</section>`;

    $('#editar', el).addEventListener('click', () => formPeca(p, () => App.rotear()));
    $('#registrar', el).addEventListener('click', () => {
      UI.formulario({
        titulo: 'Registrar preço – ' + p.descricao,
        corpo: `
          <div class="grid">
            ${UI.campo('Fornecedor', UI.select('fornecedor_id', [['', '— não informado —'], ...forn.filter((f) => f.ativo).map((f) => [f.id, f.nome])], ''))}
            ${UI.campo('Custo (R$) *', UI.input('custo', p.ultimo_custo, 'type="number" min="0" step="0.01" required'))}
            ${UI.campo('Data', UI.input('data', UI.hojeIso(), 'type="date"'))}
            ${UI.campo('Tipo', UI.select('tipo', [['compra', 'Compra'], ['cotacao', 'Só cotação']], 'compra'))}
            ${UI.campo('Observações', '<textarea name="observacoes" maxlength="2000"></textarea>', 'full')}
          </div>`
      }, async (d) => {
        if (d.custo == null) throw new Error('Informe o custo.');
        await Api.post(`/api/pecas/${p.id}/precos`, { ...d, fornecedor_id: d.fornecedor_id ? Number(d.fornecedor_id) : null });
        UI.toast('Preço registrado.');
        App.rotear();
      });
    });
    $$('[data-excluir-preco]', el).forEach((b) => b.addEventListener('click', async () => {
      if (!await UI.confirmar('Excluir este registro de preço?', 'Excluir')) return;
      try { await Api.del('/api/pecas/precos/' + b.dataset.excluirPreco); UI.toast('Registro excluído.'); App.rotear(); }
      catch (e) { UI.erro(e); }
    }));
    const excluir = $('#excluir', el);
    if (excluir) {
      excluir.addEventListener('click', async () => {
        if (!await UI.confirmar('Excluir a peça do catálogo? Os orçamentos antigos mantêm a descrição e o valor. Para só esconder, edite e desmarque "Peça ativa".', 'Excluir')) return;
        try { await Api.del('/api/pecas/' + p.id); UI.toast('Peça excluída.'); location.hash = '#/pecas'; }
        catch (e) { UI.erro(e); }
      });
    }
  }

  // ================================================================ fornecedores

  async function fornecedores(el) {
    const lista = await Api.get('/api/fornecedores');
    const colunas = [
      { titulo: 'Fornecedor', render: (f) => esc(f.nome) + (f.ativo ? '' : ' <span class="tag">inativo</span>') },
      { titulo: 'Contato', campo: 'contato' },
      { titulo: 'Telefone', campo: 'telefone' },
      { titulo: 'Site', render: (f) => f.site && /^https?:\/\//i.test(f.site)
        ? `<a href="${esc(f.site)}" target="_blank" rel="noopener noreferrer">${esc(f.site)}</a>` : esc(f.site || '–') },
      { titulo: 'Preços registrados', campo: 'registros_preco', num: true },
      { titulo: 'Último registro', campo: 'ultimo_registro', tipo: 'data' },
      { titulo: '', render: (f) => `<button type="button" class="btn ghost mini" data-editar="${f.id}">Editar</button>` }
    ];
    el.innerHTML = `
      <div class="cab-secao"><h1>Peças e fornecedores</h1><div class="acoes-cab"><a class="btn ghost" href="#/importar/fornecedores">📥 Importar planilha</a><button type="button" class="btn" id="novo">+ Novo fornecedor</button></div></div>
      ${abas('fornecedores')}
      <section class="card">${UI.tabela(colunas, lista, { vazio: 'Nenhum fornecedor cadastrado.' })}</section>`;

    const form = (f) => UI.formulario({
      titulo: f ? 'Editar fornecedor' : 'Novo fornecedor',
      corpo: `
        <div class="grid">
          ${UI.campo('Nome *', UI.input('nome', f?.nome, 'type="text" maxlength="120" required'))}
          ${UI.campo('Contato', UI.input('contato', f?.contato, 'type="text" maxlength="80"'))}
          ${UI.campo('Telefone', UI.input('telefone', f?.telefone, 'type="tel" maxlength="20"'))}
          ${UI.campo('Site', UI.input('site', f?.site, 'type="text" maxlength="150" placeholder="https://"'))}
          ${UI.campo('Observações', `<textarea name="observacoes" maxlength="2000">${esc(f?.observacoes || '')}</textarea>`, 'full')}
        </div>
        ${f ? `<div class="acoes">${UI.check('ativo', 'Fornecedor ativo', f.ativo)}</div>` : ''}`
    }, async (d) => {
      if (!d.nome) throw new Error('Informe o nome do fornecedor.');
      if (f) await Api.put('/api/fornecedores/' + f.id, d); else await Api.post('/api/fornecedores', d);
      UI.toast('Fornecedor salvo.');
      App.rotear();
    });
    $('#novo', el).addEventListener('click', () => form(null));
    $$('[data-editar]', el).forEach((b) => b.addEventListener('click', () =>
      form(lista.find((f) => String(f.id) === b.dataset.editar))));
  }
})();
