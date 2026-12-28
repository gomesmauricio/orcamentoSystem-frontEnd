'use strict';

(() => {
  const { $, $$, esc, num, moeda, pct } = UI;

  // ações de status disponíveis em cada situação (a API confere de novo)
  const ACOES_STATUS = {
    aberto: [['aprovado', 'Aprovar', 'verde'], ['recusado', 'Recusado pelo cliente', 'ghost'], ['cancelado', 'Cancelar', 'ghost perigo']],
    aprovado: [['concluido', 'Concluir e registrar pagamento', 'verde'], ['aberto', 'Voltar para em aberto', 'ghost'], ['cancelado', 'Cancelar', 'ghost perigo']],
    recusado: [['aberto', 'Reabrir', 'ghost']],
    cancelado: [['aberto', 'Reabrir', 'ghost']],
    concluido: [['aprovado', 'Reabrir serviço', 'ghost']]
  };

  App.registrar('orcamentos', {
    titulo: 'Orçamentos',
    icone: '🧾',
    async render(el, [acao, arg]) {
      if (acao === 'novo') return editor(el, null, arg);
      if (acao === 'da-os') return editor(el, null, null, arg);
      if (acao === 'editar') return editor(el, arg);
      if (acao === 'ver') return ver(el, arg);
      return lista(el, acao === 'status' ? arg : '');
    }
  });

  // ================================================================ lista

  async function lista(el, statusInicial) {
    const custos = App.podeVerCustos();
    el.innerHTML = `
      <div class="cab-secao">
        <h1>Orçamentos</h1>
        ${App.pode('ADMIN', 'TECNICO') ? '<a class="btn" href="#/orcamentos/novo">+ Novo orçamento</a>' : ''}
      </div>
      <section class="card">
        <form id="filtros" class="linha-filtros">
          ${UI.campo('Buscar', '<input name="busca" type="search" placeholder="Cliente, equipamento, nº ou defeito">')}
          ${UI.campo('Status', UI.select('status', [['', 'Todos'], ...Object.entries(UI.STATUS)], statusInicial))}
          ${UI.campo('De', '<input name="de" type="date">')}
          ${UI.campo('Até', '<input name="ate" type="date">')}
          <button class="btn" type="submit">Filtrar</button>
        </form>
      </section>
      <section class="card"><div id="resultado"><p class="carregando">Carregando…</p></div></section>`;

    const form = $('#filtros', el);
    const colunas = [
      { titulo: 'Nº', campo: 'numero' },
      { titulo: 'Data', campo: 'data', tipo: 'data' },
      { titulo: 'Cliente', campo: 'cliente' },
      { titulo: 'Equipamento', campo: 'equipamento' },
      { titulo: 'Status', render: (l) => UI.badge(l.status) + (l.vencido ? ' <span class="tag alerta">vencido</span>' : '') },
      { titulo: 'Total', campo: 'total', tipo: 'moeda' }
    ];
    if (custos) colunas.push({ titulo: 'Lucro previsto', campo: 'lucro_previsto', tipo: 'moeda', interno: true });

    const carregar = async () => {
      const alvo = $('#resultado', el);
      try {
        const linhas = await Api.get('/api/orcamentos', UI.dadosForm(form));
        const total = linhas.reduce((s, l) => s + num(l.total), 0);
        alvo.innerHTML = UI.tabela(colunas, linhas, {
          link: (l) => '#/orcamentos/ver/' + l.id,
          vazio: 'Nenhum orçamento encontrado com esses filtros.'
        }) + (linhas.length ? `<p class="suave pequeno">${linhas.length} orçamento(s) · soma ${moeda(total)}</p>` : '');
      } catch (e) {
        alvo.innerHTML = `<p class="vazio">${esc(e.message)}</p>`;
      }
    };
    form.addEventListener('submit', (e) => { e.preventDefault(); carregar(); });
    $('[name=status]', form).addEventListener('change', carregar);
    carregar();
  }

  // ================================================================ editor

  async function editor(el, id, clienteInicial, osId) {
    if (!App.pode('ADMIN', 'TECNICO')) {
      location.hash = '#/orcamentos';
      return;
    }
    const [cfg, clientes, catalogo, atual, osOrigem] = await Promise.all([
      App.carregarConfig(),
      Api.get('/api/clientes'),
      Api.get('/api/pecas', { somente_ativas: true }),
      id ? Api.get('/api/orcamentos/' + id) : Promise.resolve(null),
      osId ? Api.get('/api/os/' + osId) : Promise.resolve(null)
    ]);
    const pecaPorId = new Map(catalogo.map((p) => [String(p.id), p]));
    // técnico: monta pelo catálogo, vendo só o preço ao cliente (sem custo nem margem)
    const semCusto = !App.podeVerCustos();
    const itemVazio = () => ({ peca_id: null, descricao: '', quantidade: 1, custo_unitario: '', preco_fixo: null });

    let itens = atual
      ? atual.itens.map((i) => ({
        peca_id: i.peca_id, descricao: i.descricao, quantidade: i.quantidade, custo_unitario: i.custo_unitario,
        preco_fixo: semCusto ? i.preco_unitario : null, existente: true
      }))
      : [itemVazio()];
    if (!itens.length) itens.push(itemVazio());

    const v = atual || {
      // orçamento da OS: cliente, equipamento e defeito vêm dela
      cliente_id: osOrigem ? osOrigem.cliente_id : (clienteInicial ? Number(clienteInicial) : ''),
      equipamento_id: osOrigem ? osOrigem.equipamento_id : null,
      equipamento: osOrigem ? [osOrigem.equip_marca, osOrigem.equip_modelo].filter(Boolean).join(' ') : '',
      // com laudo, o orçamento descreve o problema encontrado pelo técnico
      defeito: osOrigem ? (osOrigem.problema_encontrado || osOrigem.defeito_relatado) : '',
      markup_pct: cfg.markup_padrao,
      mao_de_obra: cfg.mao_de_obra_padrao,
      taxa_cartao_pct: cfg.taxa_cartao_padrao,
      desconto_vista_pct: cfg.desconto_vista_padrao,
      arredondar: false
    };

    const opcoesClientes = [['', '— selecione o cliente —'],
      ...clientes.filter((c) => c.ativo || c.id === v.cliente_id)
        .map((c) => [c.id, c.nome + (c.telefone ? ' · ' + c.telefone : '')])];
    const opcoesPecas = semCusto
      ? [['', '— escolha a peça —'], ...catalogo.filter((p) => p.preco_sugerido != null)
        .map((p) => [p.id, p.descricao + ' · ' + moeda(p.preco_sugerido)])]
      : [['', '— peça avulsa —'],
        ...catalogo.map((p) => [p.id, p.descricao + (p.ultimo_custo != null ? ' · ' + moeda(p.ultimo_custo) : '')])];

    el.innerHTML = `
      <a class="voltar" href="${id ? '#/orcamentos/ver/' + esc(id) : (osOrigem ? '#/os/ver/' + esc(osOrigem.id) : '#/orcamentos')}">← Voltar</a>
      <div class="cab-secao"><h1>${id ? 'Editar orçamento ' + esc(atual.numero) : 'Novo orçamento'}${osOrigem ? ` <span class="suave">da ${esc(osOrigem.numero)}</span>` : ''}</h1></div>
      <form id="formOrc" novalidate>
        <section class="card">
          <h2>Cliente e equipamento</h2>
          <div class="grid">
            ${UI.campo('Cliente', UI.select('cliente_id', opcoesClientes, v.cliente_id))}
            ${UI.campo('Equipamento cadastrado', '<select name="equipamento_id"><option value="">— nenhum —</option></select>')}
            ${UI.campo('Equipamento (texto)', UI.input('equipamento', v.equipamento, 'type="text" maxlength="120" placeholder="Ex.: Dell Inspiron 3437"'))}
            ${UI.campo('Defeito / serviço', `<textarea name="defeito" maxlength="2000">${esc(v.defeito || '')}</textarea>`, 'full')}
          </div>
          <div class="acoes"><button type="button" class="btn ghost mini" id="novoCliente">+ Cadastrar cliente</button></div>
        </section>

        <section class="card">
          <div class="card-head"><h2>Peças</h2><button type="button" class="btn mini" id="addItem">+ Adicionar peça</button></div>
          <div class="tabela-wrap">
            <table class="tabela itens">
              <thead><tr><th>Catálogo</th><th>Descrição</th><th class="num">Qtd</th>${semCusto ? '' : '<th class="num">Custo unit. (R$)</th>'}<th class="num">Preço ao cliente</th><th></th></tr></thead>
              <tbody id="itens"></tbody>
            </table>
          </div>
          ${semCusto ? '<p class="suave pequeno">Escolha as peças pelo catálogo; o preço ao cliente é calculado pelo sistema. Peça que não está no catálogo, ou sem preço, o administrador inclui.</p>' : ''}
        </section>

        <section class="card">
          <h2>Valores</h2>
          <div class="grid">
            ${semCusto ? '' : UI.campo('Markup nas peças (%)', UI.input('markup_pct', v.markup_pct, 'type="number" min="0" step="1"'))}
            ${UI.campo('Mão de obra (R$)', UI.input('mao_de_obra', v.mao_de_obra, 'type="number" min="0" step="0.01"'))}
            ${UI.campo('Taxa da maquininha (%)', UI.input('taxa_cartao_pct', v.taxa_cartao_pct, 'type="number" min="0" max="99" step="0.01"'))}
            ${UI.campo('Desconto à vista (%)', UI.input('desconto_vista_pct', v.desconto_vista_pct, 'type="number" min="0" max="100" step="0.5"'))}
          </div>
          <div class="acoes">${UI.check('arredondar', 'Arredondar o total para cima (múltiplo de R$ 5)', v.arredondar)}</div>
          ${UI.campo('Observações internas (não saem no orçamento do cliente)',
            `<textarea name="observacoes_internas" maxlength="2000">${esc(v.observacoes_internas || '')}</textarea>`)}
        </section>

        <section class="card resumo">
          <h2>Resumo</h2>
          <dl id="resumo"></dl>
          <p class="suave pequeno">Os valores finais são calculados e gravados pela API ao salvar.</p>
          <div class="acoes">
            <button class="btn" type="submit" id="btnSalvar">💾 Salvar orçamento</button>
            <a class="btn ghost" href="${id ? '#/orcamentos/ver/' + esc(id) : '#/orcamentos'}">Cancelar</a>
          </div>
        </section>
      </form>`;

    const form = $('#formOrc', el);
    const selCliente = $('[name=cliente_id]', form);
    if (osOrigem) selCliente.disabled = true; // o cliente do orçamento é o da OS
    const selEquip = $('[name=equipamento_id]', form);
    const txtEquip = $('[name=equipamento]', form);
    let equipamentos = [];

    async function carregarEquipamentos(manterId) {
      const cid = selCliente.value;
      equipamentos = [];
      if (cid) {
        try { equipamentos = (await Api.get('/api/clientes/' + cid)).equipamentos; } catch (e) { UI.erro(e); }
      }
      selEquip.innerHTML = '<option value="">— nenhum —</option>' + equipamentos.map((eq) =>
        `<option value="${eq.id}">${esc([eq.marca, eq.modelo].filter(Boolean).join(' ') || eq.tipo)}${eq.numero_serie ? ' · ' + esc(eq.numero_serie) : ''}</option>`).join('');
      if (manterId && equipamentos.some((eq) => String(eq.id) === String(manterId))) selEquip.value = manterId;
    }
    selCliente.addEventListener('change', () => carregarEquipamentos());
    selEquip.addEventListener('change', () => {
      const eq = equipamentos.find((x) => String(x.id) === selEquip.value);
      if (eq) txtEquip.value = [eq.marca, eq.modelo].filter(Boolean).join(' ');
    });
    await carregarEquipamentos(v.equipamento_id);

    $('#novoCliente', el).addEventListener('click', async () => {
      const novo = await Clientes.abrirForm();
      if (!novo) return;
      const opt = document.createElement('option');
      opt.value = novo.id;
      opt.textContent = novo.nome + (novo.telefone ? ' · ' + novo.telefone : '');
      selCliente.appendChild(opt);
      selCliente.value = novo.id;
      carregarEquipamentos();
    });

    // ---- peças
    function renderItens() {
      $('#itens', el).innerHTML = itens.map((it, i) => {
        // técnico: item fora do catálogo que o administrador incluiu fica como está (só a quantidade muda)
        const avulsoDoAdmin = semCusto && it.existente && !it.peca_id;
        const peca = avulsoDoAdmin
          ? '<span class="suave pequeno">fora do catálogo</span>'
          : UI.select('peca_id', opcoesPecas, it.peca_id ?? '');
        return `
        <tr data-i="${i}">
          <td class="peca">${peca}</td>
          <td><input name="descricao" type="text" maxlength="150" value="${esc(it.descricao || '')}" placeholder="${semCusto ? 'Escolha a peça ao lado' : 'Ex.: Teclado'}"${semCusto ? ' readonly' : ''}></td>
          <td class="qtd"><input name="quantidade" type="number" min="1" step="1" value="${esc(it.quantidade ?? 1)}"></td>
          ${semCusto ? '' : `<td class="custo"><input name="custo_unitario" type="number" min="0" step="0.01" value="${esc(it.custo_unitario ?? '')}" placeholder="0,00"></td>`}
          <td class="preco">–</td>
          <td><button type="button" class="btn-x" data-remover title="Remover peça" aria-label="Remover peça">✕</button></td>
        </tr>`;
      }).join('');
      atualizarResumo();
    }

    $('#itens', el).addEventListener('input', (ev) => {
      const tr = ev.target.closest('tr[data-i]');
      if (!tr || ev.target.name === 'peca_id') return;
      itens[tr.dataset.i][ev.target.name] = ev.target.value;
      atualizarResumo();
    });
    $('#itens', el).addEventListener('change', (ev) => {
      if (ev.target.name !== 'peca_id') return;
      const tr = ev.target.closest('tr[data-i]');
      const it = itens[tr.dataset.i];
      it.peca_id = ev.target.value ? Number(ev.target.value) : null;
      const p = pecaPorId.get(ev.target.value);
      if (semCusto) {
        // peça trocada: vale o preço atual do catálogo
        it.existente = false;
        it.descricao = p ? p.descricao : '';
        it.preco_fixo = p ? p.preco_sugerido : null;
        $('[name=descricao]', tr).value = it.descricao;
      } else if (p) {
        it.descricao = p.descricao;
        if (p.ultimo_custo != null) it.custo_unitario = p.ultimo_custo;
        $('[name=descricao]', tr).value = it.descricao;
        $('[name=custo_unitario]', tr).value = it.custo_unitario ?? '';
      }
      atualizarResumo();
    });
    $('#itens', el).addEventListener('click', (ev) => {
      if (!ev.target.closest('[data-remover]')) return;
      itens.splice(Number(ev.target.closest('tr').dataset.i), 1);
      if (!itens.length) itens.push(itemVazio());
      renderItens();
    });
    $('#addItem', el).addEventListener('click', () => {
      itens.push(itemVazio());
      renderItens();
      const linhas = $$('#itens tr', el);
      $('select', linhas[linhas.length - 1]).focus();
    });

    // ---- resumo
    function valores() {
      const d = UI.dadosForm(form);
      return {
        itens: itens.filter((it) => it.peca_id || String(it.descricao || '').trim() || num(it.custo_unitario)),
        // sem o campo de markup na tela (técnico), o cálculo usa o preço de cada peça
        markup: d.markup_pct, maoDeObra: d.mao_de_obra, taxa: d.taxa_cartao_pct,
        desconto: d.desconto_vista_pct, arredondar: d.arredondar
      };
    }

    function atualizarResumo() {
      const c = UI.calcular({ ...valores(), itens });
      $$('#itens tr', el).forEach((tr, i) => {
        const temPreco = semCusto ? itens[i].preco_fixo != null : num(itens[i].custo_unitario);
        $('.preco', tr).textContent = temPreco ? moeda(c.linhas[i].subtotal) : '–';
      });
      const linhas = [];
      const add = (rotulo, valor, classe = '', obs = '') =>
        linhas.push(`<dt class="${classe}">${rotulo}${obs ? `<small>${obs}</small>` : ''}</dt><dd class="${classe}">${valor}</dd>`);
      if (!semCusto) add('Seu custo nas peças', moeda(c.custoPecas), 'interno', 'Não aparece para o cliente.');
      add(semCusto ? 'Peças' : `Peças para o cliente (+${pct(c.markup * 100)})`, moeda(c.precoPecas));
      add('Mão de obra', moeda(c.maoDeObraCliente), '', c.ajuste > 0 ? `inclui ${moeda(c.ajuste)} do arredondamento` : '');
      add('Total do orçamento', moeda(c.total), 'destaque');
      if (c.desconto > 0) add(`À vista (−${pct(c.desconto * 100)})`, moeda(c.aVista));
      if (c.taxa > 0) add('No cartão (repassando a taxa)', moeda(c.cartao), '', `taxa de ${pct(c.taxa * 100)}`);
      if (!semCusto) {
        add('Lucro nas peças', moeda(c.lucroPecas), 'interno', `margem de ${pct(c.margemPecas * 100)} sobre o preço das peças`);
        add('Lucro total', moeda(c.lucroTotal), 'interno');
      }
      $('#resumo', el).innerHTML = linhas.join('');
    }
    form.addEventListener('input', (ev) => { if (!ev.target.closest('#itens')) atualizarResumo(); });
    form.addEventListener('change', (ev) => { if (ev.target.name === 'arredondar') atualizarResumo(); });
    renderItens();

    // ---- salvar
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const d = UI.dadosForm(form);
      const corpo = {
        cliente_id: osOrigem ? osOrigem.cliente_id : (d.cliente_id ? Number(d.cliente_id) : null),
        equipamento_id: d.equipamento_id ? Number(d.equipamento_id) : null,
        equipamento: d.equipamento,
        defeito: d.defeito,
        markup_pct: semCusto ? 0 : (d.markup_pct ?? 0), // técnico: a API usa a margem padrão
        mao_de_obra: d.mao_de_obra ?? 0,
        taxa_cartao_pct: d.taxa_cartao_pct ?? 0,
        desconto_vista_pct: d.desconto_vista_pct ?? 0,
        arredondar: d.arredondar,
        observacoes_internas: d.observacoes_internas,
        ordem_servico_id: osOrigem ? osOrigem.id : null,
        itens: valores().itens.map((it) => ({
          peca_id: it.peca_id || null,
          descricao: String(it.descricao || '').trim() || null,
          quantidade: Math.max(1, Math.round(num(it.quantidade)) || 1),
          custo_unitario: semCusto || it.custo_unitario === '' || it.custo_unitario == null ? null : num(it.custo_unitario)
        }))
      };
      if (semCusto && valores().itens.some((it) => !it.peca_id && !it.existente)) {
        UI.toast('Escolha cada peça pelo catálogo.', 'erro');
        return;
      }
      if (!corpo.cliente_id) {
        UI.toast('Escolha o cliente.', 'erro');
        selCliente.focus();
        return;
      }
      const botao = $('#btnSalvar', el);
      botao.disabled = true;
      try {
        const salvo = id ? await Api.put('/api/orcamentos/' + id, corpo) : await Api.post('/api/orcamentos', corpo);
        UI.toast(id ? 'Orçamento atualizado.' : 'Orçamento ' + salvo.numero + ' criado.');
        location.hash = '#/orcamentos/ver/' + salvo.id;
      } catch (e) {
        UI.erro(e);
      } finally {
        botao.disabled = false;
      }
    });
  }

  // ================================================================ detalhe

  async function ver(el, id) {
    const [o, cfg] = await Promise.all([Api.get('/api/orcamentos/' + id), App.carregarConfig()]);
    const custos = App.podeVerCustos();
    const admin = App.pode('ADMIN');
    const podeEditar = App.pode('ADMIN', 'TECNICO') && (['aberto', 'aprovado'].includes(o.status) || admin);

    const colunas = [
      { titulo: 'Peça', campo: 'descricao' },
      { titulo: 'Qtd', campo: 'quantidade', num: true }
    ];
    if (custos) colunas.push({ titulo: 'Custo unit.', campo: 'custo_unitario', tipo: 'moeda', interno: true });
    colunas.push({ titulo: 'Preço unit.', campo: 'preco_unitario', tipo: 'moeda' }, { titulo: 'Subtotal', campo: 'subtotal', tipo: 'moeda' });

    const totais = [];
    const t = (rotulo, valor, classe = '', obs = '') =>
      totais.push(`<dt class="${classe}">${rotulo}${obs ? `<small>${esc(obs)}</small>` : ''}</dt><dd class="${classe}">${valor}</dd>`);
    if (custos) t('Seu custo nas peças', moeda(o.custo_pecas), 'interno');
    t('Peças', moeda(o.preco_pecas));
    t('Mão de obra', moeda(o.mao_de_obra_cliente));
    t('Total', moeda(o.total), 'destaque');
    if (Number(o.desconto_vista_pct) > 0) t(`À vista (−${pct(o.desconto_vista_pct)})`, moeda(o.valor_vista));
    if (Number(o.taxa_cartao_pct) > 0) t('No cartão', moeda(o.valor_cartao), '', `taxa de ${pct(o.taxa_cartao_pct)}`);
    if (custos) t('Lucro previsto', moeda(o.lucro_previsto), 'interno');
    if (o.status === 'concluido') {
      t('Recebido', moeda(o.valor_recebido), '', UI.FORMAS[o.forma_pagamento] || '');
    }

    const acoesStatus = (ACOES_STATUS[o.status] || [])
      .filter(([para]) => !(o.status === 'concluido' && !admin))
      .map(([para, texto, classe]) => `<button type="button" class="btn ${classe}" data-status="${para}">${esc(texto)}</button>`)
      .join('');

    const vencido = o.status === 'aberto' && o.validade_ate && o.validade_ate < UI.hojeIso();

    el.innerHTML = `
      <a class="voltar" href="#/orcamentos">← Orçamentos</a>
      <div class="cab-secao">
        <h1>Orçamento ${esc(o.numero)} ${UI.badge(o.status)} ${vencido ? '<span class="tag alerta">validade vencida</span>' : ''}</h1>
        <div class="acoes">
          ${podeEditar ? `<a class="btn ghost" href="#/orcamentos/editar/${o.id}">✏️ Editar</a>` : ''}
          <button type="button" class="btn ghost" id="btnImprimir">🖨 Imprimir / PDF</button>
          <button type="button" class="btn ghost" id="btnCopiar">📋 Copiar texto</button>
          <button type="button" class="btn verde" id="btnWhats">💬 WhatsApp</button>
        </div>
      </div>

      <div class="duas-colunas">
        <section class="card dados">
          <h2>Cliente e equipamento</h2>
          <dl>
            <dt>Cliente</dt><dd>${o.cliente_id ? `<a href="#/clientes/ver/${o.cliente_id}">${esc(o.cliente_nome)}</a>` : '–'}</dd>
            <dt>Telefone</dt><dd>${esc(o.cliente_telefone || '–')}</dd>
            <dt>Equipamento</dt><dd>${esc(o.equipamento || '–')}${o.numero_serie ? ` <span class="suave">(${esc(o.numero_serie)})</span>` : ''}</dd>
            <dt>Serviço</dt><dd>${esc(o.defeito || '–')}</dd>
          </dl>
        </section>
        <section class="card dados">
          <h2>Informações</h2>
          <dl>
            <dt>Criado em</dt><dd>${UI.dataHora(o.criado_em)}${o.criado_por_nome ? ' por ' + esc(o.criado_por_nome) : ''}</dd>
            ${o.ordem_servico_id ? `<dt>Ordem de serviço</dt><dd><a href="#/os/ver/${o.ordem_servico_id}">${esc(o.ordem_servico_numero || 'ver OS')}</a></dd>` : ''}
            <dt>Válido até</dt><dd>${UI.data(o.validade_ate)}</dd>
            <dt>Garantia</dt><dd>${esc(o.garantia_dias ?? '–')} dias</dd>
            ${o.aprovado_em ? `<dt>Aprovado em</dt><dd>${UI.dataHora(o.aprovado_em)}</dd>` : ''}
            ${o.concluido_em ? `<dt>Concluído em</dt><dd>${UI.dataHora(o.concluido_em)}</dd>` : ''}
            ${o.observacoes_internas ? `<dt>Obs. internas</dt><dd>${esc(o.observacoes_internas)}</dd>` : ''}
          </dl>
        </section>
      </div>

      <section class="card">
        <h2>Peças e serviço</h2>
        ${UI.tabela(colunas, o.itens, { vazio: 'Sem peças: só mão de obra.' })}
      </section>

      <div class="duas-colunas">
        <section class="card resumo"><h2>Valores</h2><dl>${totais.join('')}</dl></section>
        <section class="card">
          <h2>Andamento</h2>
          <ul class="linha-tempo">${o.historico.map((h) => `
            <li>${UI.badge(h.status_novo)} <span class="suave pequeno">${UI.dataHora(h.alterado_em)}${h.usuario ? ' · ' + esc(h.usuario) : ''}</span></li>`).join('')}
          </ul>
          <div class="acoes">${acoesStatus}</div>
          ${admin ? '<div class="acoes"><button type="button" class="btn ghost perigo mini" id="btnExcluir">Excluir orçamento</button></div>' : ''}
        </section>
      </div>`;

    $('#btnImprimir', el).addEventListener('click', () => { montarImpressao(o, cfg); window.print(); });
    $('#btnCopiar', el).addEventListener('click', async () => {
      const ok = await UI.copiar(textoWhats(o, cfg));
      UI.toast(ok ? 'Texto copiado. É só colar no WhatsApp.' : 'Não foi possível copiar.', ok ? 'ok' : 'erro');
    });
    $('#btnWhats', el).addEventListener('click', () => {
      let fone = String(o.cliente_telefone || '').replace(/\D/g, '');
      if (fone && fone.length <= 11) fone = '55' + fone;
      window.open(`https://wa.me/${fone}?text=${encodeURIComponent(textoWhats(o, cfg))}`, '_blank', 'noopener');
    });

    $$('[data-status]', el).forEach((b) => b.addEventListener('click', () => mudarStatus(o, b.dataset.status)));

    const btnExcluir = $('#btnExcluir', el);
    if (btnExcluir) {
      btnExcluir.addEventListener('click', async () => {
        if (!await UI.confirmar(`Excluir o orçamento ${o.numero}? Esta ação não pode ser desfeita.`, 'Excluir')) return;
        try {
          await Api.del('/api/orcamentos/' + o.id);
          UI.toast('Orçamento excluído.');
          location.hash = '#/orcamentos';
        } catch (e) { UI.erro(e); }
      });
    }
  }

  async function mudarStatus(o, para) {
    if (para === 'concluido') {
      const sugestao = (forma) => (['pix', 'dinheiro'].includes(forma) ? o.valor_vista : o.total);
      const m = UI.formulario({
        titulo: 'Concluir serviço ' + o.numero,
        corpo: `
          <div class="caixa-info">Total do orçamento: <strong>${moeda(o.total)}</strong>
            ${Number(o.desconto_vista_pct) > 0 ? ` · à vista ${moeda(o.valor_vista)}` : ''}
            ${Number(o.taxa_cartao_pct) > 0 ? ` · cartão ${moeda(o.valor_cartao)}` : ''}</div>
          <div class="grid">
            ${UI.campo('Forma de pagamento', UI.select('forma_pagamento', Object.entries(UI.FORMAS), 'pix'))}
            ${UI.campo('Valor que entrou no caixa (R$)', UI.input('valor_recebido', sugestao('pix'), 'type="number" min="0" step="0.01"'))}
          </div>
          <p class="suave pequeno">No cartão, informe o valor líquido, já sem a taxa da maquininha. É ele que entra no relatório de lucro.</p>`,
        botoes: '<button type="submit" class="btn verde">Concluir</button>'
      }, async (d) => {
        await Api.patch(`/api/orcamentos/${o.id}/status`, { status: 'concluido', forma_pagamento: d.forma_pagamento, valor_recebido: d.valor_recebido });
        UI.toast('Serviço concluído.');
        App.rotear();
      });
      $('[name=forma_pagamento]', m.form).addEventListener('change', (e) => {
        $('[name=valor_recebido]', m.form).value = sugestao(e.target.value);
      });
      return;
    }
    const textos = { aprovado: 'Marcar como aprovado pelo cliente?', recusado: 'Marcar como recusado pelo cliente?',
      cancelado: 'Cancelar este orçamento?', aberto: 'Voltar o orçamento para "em aberto"?' };
    const msg = o.status === 'concluido' ? 'Reabrir o serviço? O pagamento registrado será apagado.' : textos[para];
    if (!await UI.confirmar(msg, 'Confirmar')) return;
    try {
      await Api.patch(`/api/orcamentos/${o.id}/status`, { status: para });
      UI.toast('Status atualizado.');
      App.rotear();
    } catch (e) { UI.erro(e); }
  }

  // ================================================================ saída para o cliente

  function textoWhats(o, cfg) {
    const l = [];
    l.push(`*Orçamento ${o.numero} – ${cfg.loja}*`);
    l.push(`Data: ${UI.data(o.criado_em)}`);
    if (o.cliente_nome) l.push(`Cliente: ${o.cliente_nome}`);
    if (o.equipamento) l.push(`Equipamento: ${o.equipamento}`);
    if (o.defeito) l.push(`Serviço: ${o.defeito}`);
    l.push('');
    if (o.itens.length) {
      l.push('*Peças:*');
      o.itens.forEach((it) => l.push(`• ${it.descricao}${it.quantidade !== 1 ? ` (${it.quantidade}x)` : ''} – ${moeda(it.subtotal)}`));
    }
    if (Number(o.mao_de_obra_cliente) > 0) l.push(`*Mão de obra:* ${moeda(o.mao_de_obra_cliente)}`);
    l.push('');
    l.push(`*Total: ${moeda(o.total)}*`);
    if (Number(o.desconto_vista_pct) > 0) l.push(`À vista (Pix/dinheiro): ${moeda(o.valor_vista)}`);
    if (Number(o.taxa_cartao_pct) > 0) l.push(`No cartão: ${moeda(o.valor_cartao)}`);
    l.push('');
    if (Number(o.garantia_dias) > 0) l.push(`Garantia: ${o.garantia_dias} dias`);
    l.push(`Orçamento válido até ${UI.data(o.validade_ate)}.`);
    if (cfg.contato) l.push(`Contato: ${cfg.contato}`);
    return l.join('\n');
  }

  function montarImpressao(o, cfg) {
    const linhas = o.itens.map((it) => `
      <tr><td>${esc(it.descricao)}</td><td class="num">${esc(it.quantidade)}</td>
      <td class="num">${moeda(it.preco_unitario)}</td><td class="num">${moeda(it.subtotal)}</td></tr>`).join('');
    const mao = Number(o.mao_de_obra_cliente) > 0
      ? `<tr><td>Mão de obra</td><td class="num">1</td><td class="num">${moeda(o.mao_de_obra_cliente)}</td><td class="num">${moeda(o.mao_de_obra_cliente)}</td></tr>`
      : '';
    $('#printArea').innerHTML = `
      <div class="doc-cab">
        <div>
          <h1>${esc(cfg.loja)}</h1>
          ${cfg.endereco ? `<p>${esc(cfg.endereco)}</p>` : ''}
          ${cfg.contato ? `<p>${esc(cfg.contato)}</p>` : ''}
        </div>
        <div class="doc-num"><p><strong>ORÇAMENTO</strong></p><p>Nº ${esc(o.numero)}</p><p>${UI.data(o.criado_em)}</p></div>
      </div>
      <div class="doc-cliente">
        <p><strong>Cliente:</strong> ${esc(o.cliente_nome || '–')}${o.cliente_telefone ? ` &nbsp;|&nbsp; <strong>Tel.:</strong> ${esc(o.cliente_telefone)}` : ''}</p>
        <p><strong>Equipamento:</strong> ${esc(o.equipamento || '–')}${o.numero_serie ? ` (nº de série ${esc(o.numero_serie)})` : ''}</p>
        <p><strong>Serviço:</strong> ${esc(o.defeito || '–')}</p>
      </div>
      <table class="doc-tab">
        <thead><tr><th>Descrição</th><th class="num">Qtd</th><th class="num">Valor unit.</th><th class="num">Subtotal</th></tr></thead>
        <tbody>${linhas}${mao}</tbody>
        <tfoot><tr><td colspan="3">TOTAL</td><td class="num">${moeda(o.total)}</td></tr></tfoot>
      </table>
      <div class="doc-pag">
        ${Number(o.desconto_vista_pct) > 0 ? `<p><strong>À vista (Pix/dinheiro):</strong> ${moeda(o.valor_vista)}</p>` : ''}
        ${Number(o.taxa_cartao_pct) > 0 ? `<p><strong>No cartão:</strong> ${moeda(o.valor_cartao)}</p>` : ''}
      </div>
      <div class="doc-obs">
        ${Number(o.garantia_dias) > 0 ? `<p>Garantia de ${esc(o.garantia_dias)} dias para peças e serviço, contados da entrega.</p>` : ''}
        <p>Orçamento válido até ${UI.data(o.validade_ate)}.</p>
      </div>
      <div class="doc-ass"><div>${esc(cfg.loja)}</div><div>Cliente – aprovação</div></div>`;
  }
})();
