'use strict';

/** Formulários de cliente, usados também pela tela de orçamento. */
const Clientes = (() => {
  const { $, esc } = UI;

  const ORIGENS = ['', 'Indicação', 'Google', 'Instagram', 'Facebook', 'WhatsApp', 'Passou na loja', 'Cliente antigo', 'Outro'];

  /** Abre o cadastro/edição. Retorna o cliente salvo ou null. */
  function abrirForm(c = null) {
    return new Promise((resolver) => {
      let salvo = null;
      const m = UI.formulario({
        titulo: c ? 'Editar cliente' : 'Novo cliente',
        classe: 'largo',
        corpo: `
          <div class="grid">
            ${UI.campo('Tipo', UI.select('tipo_pessoa', [['F', 'Pessoa física'], ['J', 'Empresa (CNPJ)']], c?.tipo_pessoa || 'F'))}
            ${UI.campo('Nome *', UI.input('nome', c?.nome, 'type="text" maxlength="120" required'))}
            ${UI.campo('CPF / CNPJ', UI.input('cpf_cnpj', c?.cpf_cnpj, 'type="text" inputmode="numeric" maxlength="18"'))}
            ${UI.campo('Telefone', UI.input('telefone', c?.telefone, 'type="tel" maxlength="20" placeholder="(11) 90000-0000"'))}
            ${UI.campo('Telefone 2', UI.input('telefone2', c?.telefone2, 'type="tel" maxlength="20"'))}
            ${UI.campo('E-mail', UI.input('email', c?.email, 'type="email" maxlength="120"'))}
          </div>
          <div class="acoes">${UI.check('whatsapp', 'O telefone principal tem WhatsApp', c ? c.whatsapp : true)}</div>
          <h3>Endereço</h3>
          <div class="grid">
            ${UI.campo('CEP', UI.input('cep', c?.cep, 'type="text" inputmode="numeric" maxlength="9" placeholder="00000-000"'))}
            ${UI.campo('Rua / avenida', UI.input('logradouro', c?.logradouro, 'type="text" maxlength="150"'))}
            ${UI.campo('Número', UI.input('numero', c?.numero, 'type="text" maxlength="10"'))}
            ${UI.campo('Complemento', UI.input('complemento', c?.complemento, 'type="text" maxlength="60"'))}
            ${UI.campo('Bairro', UI.input('bairro', c?.bairro, 'type="text" maxlength="80"'))}
            ${UI.campo('Cidade', UI.input('cidade', c?.cidade, 'type="text" maxlength="80"'))}
            ${UI.campo('UF', UI.input('uf', c?.uf, 'type="text" maxlength="2"'))}
          </div>
          <h3>Outros</h3>
          <div class="grid">
            ${UI.campo('Como conheceu a loja', UI.select('origem', ORIGENS.map((o) => [o, o || '—']), c?.origem || ''))}
            ${UI.campo('Observações', `<textarea name="observacoes" maxlength="2000">${esc(c?.observacoes || '')}</textarea>`, 'full')}
          </div>
          ${c ? `<div class="acoes">${UI.check('ativo', 'Cliente ativo', c.ativo)}</div>` : ''}`
      }, async (d) => {
        if (!d.nome) throw new Error('Informe o nome do cliente.');
        salvo = c ? await Api.put('/api/clientes/' + c.id, d) : await Api.post('/api/clientes', d);
        UI.toast(c ? 'Cliente atualizado.' : 'Cliente cadastrado.');
      });

      // busca o endereço pelo CEP (ViaCEP)
      const cep = $('[name=cep]', m.form);
      cep.addEventListener('blur', async () => {
        const n = cep.value.replace(/\D/g, '');
        if (n.length !== 8) return;
        try {
          const r = await fetch(`https://viacep.com.br/ws/${n}/json/`, { credentials: 'omit' });
          const e = await r.json();
          if (e.erro) return;
          const pre = (nome, valor) => { const el = $(`[name=${nome}]`, m.form); if (!el.value && valor) el.value = valor; };
          pre('logradouro', e.logradouro);
          pre('bairro', e.bairro);
          pre('cidade', e.localidade);
          pre('uf', e.uf);
          $('[name=numero]', m.form).focus();
        } catch (err) { /* sem internet: preenche à mão */ }
      });

      m.dlg.addEventListener('close', () => resolver(salvo));
      new MutationObserver((_, obs) => {
        if (!document.body.contains(m.dlg)) { obs.disconnect(); resolver(salvo); }
      }).observe(document.body, { childList: true });
    });
  }

  function abrirFormEquipamento(clienteId, eq = null) {
    return new Promise((resolver) => {
      let salvo = null;
      const m = UI.formulario({
        titulo: eq ? 'Editar equipamento' : 'Novo equipamento',
        corpo: `
          <div class="grid">
            ${UI.campo('Tipo', UI.input('tipo', eq ? eq.tipo : 'Notebook', 'type="text" maxlength="30" placeholder="Notebook, celular, tablet…"'))}
            ${UI.campo('Fabricante', UI.input('marca', eq?.marca, 'type="text" maxlength="40" placeholder="Dell, Lenovo, Acer…"'))}
            ${UI.campo('Modelo', UI.input('modelo', eq?.modelo, 'type="text" maxlength="80" placeholder="Inspiron 3437"'))}
            ${UI.campo('Nº de série / Service Tag', UI.input('numero_serie', eq?.numero_serie, 'type="text" maxlength="60"'))}
            ${UI.campo('Nº da nota fiscal', UI.input('nota_fiscal', eq?.nota_fiscal, 'type="text" maxlength="60"'))}
            ${UI.campo('Características', `<textarea name="caracteristicas" maxlength="2000" placeholder="Cor, processador, memória, armazenamento…">${esc(eq?.caracteristicas || '')}</textarea>`, 'full')}
            ${UI.campo('Observações', `<textarea name="observacoes" maxlength="2000">${esc(eq?.observacoes || '')}</textarea>`, 'full')}
          </div>
          <p class="suave pequeno">Nenhum campo é obrigatório.</p>`
      }, async (d) => {
        salvo = eq ? await Api.put('/api/equipamentos/' + eq.id, d) : await Api.post(`/api/clientes/${clienteId}/equipamentos`, d);
        UI.toast('Equipamento salvo.');
      });
      new MutationObserver((_, obs) => {
        if (!document.body.contains(m.dlg)) { obs.disconnect(); resolver(salvo); }
      }).observe(document.body, { childList: true });
    });
  }

  return { abrirForm, abrirFormEquipamento };
})();

(() => {
  const { $, $$, esc, moeda } = UI;

  App.registrar('clientes', {
    titulo: 'Clientes',
    icone: '👥',
    async render(el, [acao, id]) {
      if (acao === 'ver') return ver(el, id);
      return lista(el);
    }
  });

  /** Todos os clientes em CSV (abre no Excel). Os títulos das colunas são os mesmos da importação. */
  async function baixarClientes(botao) {
    const texto = botao.textContent;
    botao.disabled = true;
    botao.textContent = 'Gerando…';
    try {
      const lista = await Api.get('/api/clientes/exportar');
      if (!lista.length) {
        UI.toast('Nenhum cliente cadastrado ainda.', 'erro');
        return;
      }
      // com pontuação o Excel não apaga o zero da frente do CPF/CEP
      const doc = (d) => !d ? '' : d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
        : d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
      const cep = (c) => c ? c.replace(/(\d{5})(\d{3})/, '$1-$2') : '';
      const simNao = (b) => b ? 'Sim' : 'Não';
      const linhas = lista.map((c) => ({
        ...c,
        tipo_pessoa: c.tipo_pessoa === 'J' ? 'J' : 'F',
        cpf_cnpj: doc(c.cpf_cnpj),
        cep: cep(c.cep),
        whatsapp: simNao(c.whatsapp),
        ativo: simNao(c.ativo),
        criado_em: c.criado_em ? UI.data(c.criado_em) : '',
        ultimo_atendimento: c.ultimo_atendimento ? UI.data(c.ultimo_atendimento) : ''
      }));
      UI.baixarCSV(`clientes-${UI.hojeIso()}.csv`, [
        ['nome', 'Nome'], ['tipo_pessoa', 'Tipo de pessoa (F/J)'], ['cpf_cnpj', 'CPF/CNPJ'],
        ['telefone', 'Telefone'], ['telefone2', 'Telefone 2'], ['whatsapp', 'Recebe WhatsApp'],
        ['email', 'E-mail'], ['cep', 'CEP'], ['logradouro', 'Endereço'], ['numero', 'Número'],
        ['complemento', 'Complemento'], ['bairro', 'Bairro'], ['cidade', 'Cidade'], ['uf', 'UF'],
        ['origem', 'Como conheceu'], ['observacoes', 'Observações'], ['ativo', 'Ativo'],
        ['criado_em', 'Cadastrado em'], ['equipamentos', 'Equipamentos'], ['orcamentos', 'Orçamentos'],
        ['concluidos', 'Concluídos'], ['total_gasto', 'Total gasto'], ['ultimo_atendimento', 'Último atendimento']
      ], linhas);
      UI.toast(`${lista.length} cliente(s) exportado(s).`);
    } catch (e) {
      UI.erro(e);
    } finally {
      botao.disabled = false;
      botao.textContent = texto;
    }
  }

  async function lista(el) {
    const custos = App.podeVerCustos();
    el.innerHTML = `
      <div class="cab-secao"><h1>Clientes</h1><div class="acoes-cab">${App.pode('ADMIN') ? '<button class="btn ghost" type="button" id="baixarCsv">⬇️ Baixar CSV</button><a class="btn ghost" href="#/importar/clientes">📥 Importar planilha</a>' : ''}<button class="btn" type="button" id="novo">+ Novo cliente</button></div></div>
      <section class="card">
        <form id="filtro" class="linha-filtros">
          ${UI.campo('Buscar', '<input name="busca" type="search" placeholder="Nome, telefone, e-mail ou CPF/CNPJ">')}
          <button class="btn" type="submit">Buscar</button>
        </form>
      </section>
      <section class="card"><div id="resultado"><p class="carregando">Carregando…</p></div></section>`;
    UI.$('#baixarCsv', el)?.addEventListener('click', (ev) => baixarClientes(ev.currentTarget));

    const colunas = [
      { titulo: 'Nome', render: (l) => esc(l.nome) + (l.ativo ? '' : ' <span class="tag">inativo</span>') + (l.tipo_pessoa === 'J' ? ' <span class="tag">PJ</span>' : '') },
      { titulo: 'Telefone', campo: 'telefone' },
      { titulo: 'Cidade', campo: 'cidade' },
      { titulo: 'Orçamentos', campo: 'orcamentos', num: true },
      { titulo: 'Total gasto', campo: 'total_gasto', tipo: 'moeda' },
      { titulo: 'Último atendimento', campo: 'ultimo_atendimento', tipo: 'data' }
    ];
    if (custos) colunas.push({ titulo: 'Lucro gerado', campo: 'lucro_gerado', tipo: 'moeda', interno: true });

    const form = $('#filtro', el);
    const carregar = async () => {
      const alvo = $('#resultado', el);
      try {
        const linhas = await Api.get('/api/clientes', UI.dadosForm(form));
        alvo.innerHTML = UI.tabela(colunas, linhas, { link: (l) => '#/clientes/ver/' + l.id, vazio: 'Nenhum cliente encontrado.' });
      } catch (e) {
        alvo.innerHTML = `<p class="vazio">${esc(e.message)}</p>`;
      }
    };
    form.addEventListener('submit', (e) => { e.preventDefault(); carregar(); });
    $('[name=busca]', form).addEventListener('input', UI.debounce(carregar, 400));
    $('#novo', el).addEventListener('click', async () => {
      const c = await Clientes.abrirForm();
      if (c) location.hash = '#/clientes/ver/' + c.id;
    });
    carregar();
  }

  async function ver(el, id) {
    const c = await Api.get('/api/clientes/' + id);
    const custos = App.podeVerCustos();
    const endereco = [
      [c.logradouro, c.numero].filter(Boolean).join(', '),
      c.complemento, c.bairro, [c.cidade, c.uf].filter(Boolean).join('/'),
      c.cep ? 'CEP ' + c.cep.replace(/(\d{5})(\d{3})/, '$1-$2') : ''
    ].filter(Boolean).join(' – ');

    const colOrc = [
      { titulo: 'Nº', campo: 'numero' },
      { titulo: 'Data', campo: 'data', tipo: 'data' },
      { titulo: 'Equipamento', campo: 'equipamento' },
      { titulo: 'Status', campo: 'status', tipo: 'status' },
      { titulo: 'Total', campo: 'total', tipo: 'moeda' }
    ];
    if (custos) colOrc.push({ titulo: 'Lucro', campo: 'lucro_previsto', tipo: 'moeda', interno: true });

    const podeExcluirEquip = App.pode('ADMIN', 'TECNICO');
    const colEquip = [
      { titulo: 'Equipamento', render: (e) => esc([e.tipo, e.marca, e.modelo].filter(Boolean).join(' ') || 'Sem identificação') },
      { titulo: 'Nº de série', campo: 'numero_serie' },
      { titulo: 'Nota fiscal', campo: 'nota_fiscal' },
      { titulo: 'Características', campo: 'caracteristicas' },
      { titulo: '', render: (e) => `<button type="button" class="btn ghost mini" data-editar-eq="${e.id}">Editar</button>`
        + (podeExcluirEquip ? ` <button type="button" class="btn ghost perigo mini" data-excluir-eq="${e.id}">Excluir</button>` : '') }
    ];

    el.innerHTML = `
      <a class="voltar" href="#/clientes">← Clientes</a>
      <div class="cab-secao">
        <h1>${esc(c.nome)} ${c.ativo ? '' : '<span class="tag">inativo</span>'}</h1>
        <div class="acoes">
          <a class="btn" href="#/os/nova/${c.id}">+ Abrir OS</a>
          ${App.pode('ADMIN', 'TECNICO') ? `<a class="btn ghost" href="#/orcamentos/novo/${c.id}">+ Orçamento avulso</a>` : ''}
          <button type="button" class="btn ghost" id="editar">✏️ Editar</button>
          ${App.pode('ADMIN') ? '<button type="button" class="btn ghost perigo" id="excluir">Excluir</button>' : ''}
        </div>
      </div>
      <section class="card dados">
        <h2>Dados</h2>
        <dl>
          <dt>${c.tipo_pessoa === 'J' ? 'CNPJ' : 'CPF'}</dt><dd>${esc(c.cpf_cnpj || '–')}</dd>
          <dt>Telefone</dt><dd>${esc(c.telefone || '–')} ${c.whatsapp && c.telefone ? '<span class="tag ok">WhatsApp</span>' : ''}${c.telefone2 ? ' · ' + esc(c.telefone2) : ''}</dd>
          <dt>E-mail</dt><dd>${esc(c.email || '–')}</dd>
          <dt>Endereço</dt><dd>${esc(endereco || '–')}</dd>
          <dt>Como conheceu</dt><dd>${esc(c.origem || '–')}</dd>
          <dt>Observações</dt><dd>${esc(c.observacoes || '–')}</dd>
          <dt>Cliente desde</dt><dd>${UI.data(c.criado_em)}</dd>
        </dl>
      </section>
      <section class="card">
        <div class="card-head"><h2>Equipamentos</h2><button type="button" class="btn mini" id="novoEq">+ Equipamento</button></div>
        ${UI.tabela(colEquip, c.equipamentos, { vazio: 'Nenhum equipamento cadastrado.' })}
      </section>
      <section class="card">
        <h2>Ordens de serviço</h2>
        <div id="osCliente"><p class="carregando">Carregando…</p></div>
      </section>
      <section class="card">
        <h2>Orçamentos (${c.orcamentos.length})</h2>
        ${UI.tabela(colOrc, c.orcamentos, { link: (l) => '#/orcamentos/ver/' + l.id, vazio: 'Nenhum orçamento para este cliente.' })}
      </section>`;

    Api.get('/api/os', { cliente_id: c.id, status: '' }).then((lista) => {
      $('#osCliente', el).innerHTML = UI.tabela([
        { titulo: 'Nº', campo: 'numero' },
        { titulo: 'Entrada', campo: 'criado_em', tipo: 'data' },
        { titulo: 'Equipamento', campo: 'equipamento' },
        { titulo: 'Etapa', render: (l) => UI.badgeOs(l.status) }
      ], lista, { link: (l) => '#/os/ver/' + l.id, vazio: 'Nenhuma ordem de serviço para este cliente.' });
    }).catch((e) => { $('#osCliente', el).innerHTML = `<p class="vazio">${esc(e.message)}</p>`; });

    $('#editar', el).addEventListener('click', async () => { if (await Clientes.abrirForm(c)) App.rotear(); });
    $('#novoEq', el).addEventListener('click', async () => { if (await Clientes.abrirFormEquipamento(c.id)) App.rotear(); });
    $$('[data-editar-eq]', el).forEach((b) => b.addEventListener('click', async () => {
      const eq = c.equipamentos.find((e) => String(e.id) === b.dataset.editarEq);
      if (await Clientes.abrirFormEquipamento(c.id, eq)) App.rotear();
    }));
    $$('[data-excluir-eq]', el).forEach((b) => b.addEventListener('click', async () => {
      if (!await UI.confirmar('Excluir este equipamento? Os orçamentos continuam guardados.', 'Excluir')) return;
      try { await Api.del('/api/equipamentos/' + b.dataset.excluirEq); UI.toast('Equipamento excluído.'); App.rotear(); }
      catch (e) { UI.erro(e); }
    }));
    const excluir = $('#excluir', el);
    if (excluir) {
      excluir.addEventListener('click', async () => {
        if (!await UI.confirmar(`Excluir ${c.nome}? Os equipamentos dele serão apagados e os orçamentos ficarão sem cliente. Para só esconder, edite e desmarque "Cliente ativo".`, 'Excluir')) return;
        try { await Api.del('/api/clientes/' + c.id); UI.toast('Cliente excluído.'); location.hash = '#/clientes'; }
        catch (e) { UI.erro(e); }
      });
    }
  }
})();
