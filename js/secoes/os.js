'use strict';

/**
 * Ordens de serviço: entrada do equipamento na assistência.
 * Rotas: #/os, #/os/nova[/clienteId], #/os/ver/ID, #/os/editar/ID
 */
(() => {
  const { $, $$, esc } = UI;

  const ETAPAS = UI.STATUS_OS;
  // próximas etapas oferecidas em cada situação (a API confere de novo)
  const PROXIMAS = {
    aberta: ['em_analise', 'cancelada'],
    em_analise: ['aguardando_aprovacao', 'em_reparo', 'pronta', 'cancelada'],
    aguardando_aprovacao: ['em_reparo', 'pronta', 'em_analise', 'cancelada'],
    em_reparo: ['pronta', 'em_analise', 'cancelada'],
    pronta: ['entregue', 'em_reparo'],
    entregue: ['pronta'],
    cancelada: ['aberta']
  };
  const ROTULO_ACAO = {
    em_analise: '🔍 Iniciar análise', aguardando_aprovacao: '⏳ Aguardando aprovação', em_reparo: '🔧 Em reparo',
    pronta: '✅ Pronta para retirada', entregue: '📦 Entregar ao cliente', cancelada: 'Cancelar OS', aberta: 'Reabrir'
  };
  const FINALIZADAS = ['entregue', 'cancelada'];
  const MAX_FOTOS = 8;

  App.registrar('os', {
    titulo: 'Ordens de serviço',
    icone: '🧾',
    perfis: ['ADMIN', 'TECNICO', 'ATENDENTE'],
    async render(el, [acao, arg]) {
      if (acao === 'nova') return editor(el, null, arg);
      if (acao === 'editar') return editor(el, arg);
      if (acao === 'ver') return ver(el, arg);
      return lista(el);
    }
  });

  // ================================================================ lista

  async function lista(el) {
    el.innerHTML = `
      <div class="cab-secao"><h1>Ordens de serviço</h1><a class="btn" href="#/os/nova">+ Nova OS</a></div>
      <section class="card">
        <form id="filtro" class="linha-filtros">
          ${UI.campo('Buscar', '<input name="busca" type="search" placeholder="Nº da OS, cliente, marca, modelo ou nº de série">')}
          ${UI.campo('Etapa', UI.select('status', [['ativas', 'Em andamento'], ['', 'Todas'],
            ...Object.entries(ETAPAS)], 'ativas'))}
          <button class="btn" type="submit">Buscar</button>
        </form>
      </section>
      <section class="card"><div id="resultado"><p class="carregando">Carregando…</p></div></section>`;
    const colunas = [
      { titulo: 'Nº', campo: 'numero' },
      { titulo: 'Entrada', campo: 'criado_em', tipo: 'data' },
      { titulo: 'Cliente', render: (l) => `${esc(l.cliente)}${l.telefone ? `<br><span class="suave pequeno">${esc(l.telefone)}</span>` : ''}` },
      { titulo: 'Equipamento', render: (l) => `${esc(l.equipamento || '–')}${l.numero_serie ? `<br><span class="suave pequeno">S/N ${esc(l.numero_serie)}</span>` : ''}` },
      { titulo: 'Etapa', render: (l) => UI.badgeOs(l.status) },
      { titulo: 'Previsão', campo: 'previsao_entrega', tipo: 'data' },
      { titulo: 'Orçamento', campo: 'orcamento' }
    ];
    const form = $('#filtro', el);
    const carregar = async () => {
      const alvo = $('#resultado', el);
      try {
        const linhas = await Api.get('/api/os', UI.dadosForm(form));
        alvo.innerHTML = UI.tabela(colunas, linhas, { link: (l) => '#/os/ver/' + l.id, vazio: 'Nenhuma ordem de serviço encontrada.' });
      } catch (e) { alvo.innerHTML = `<p class="vazio">${esc(e.message)}</p>`; }
    };
    form.addEventListener('submit', (e) => { e.preventDefault(); carregar(); });
    $('[name=status]', form).addEventListener('change', carregar);
    $('[name=busca]', form).addEventListener('input', UI.debounce(carregar, 400));
    carregar();
  }

  // ================================================================ formulário

  async function editor(el, id, clienteInicial) {
    const [clientes, atual] = await Promise.all([
      Api.get('/api/clientes'),
      id ? Api.get('/api/os/' + id) : Promise.resolve(null)
    ]);
    if (atual && FINALIZADAS.includes(atual.status)) {
      UI.toast('Ordem de serviço ' + ETAPAS[atual.status].toLowerCase() + ' não pode ser editada.', 'erro');
      location.hash = '#/os/ver/' + id;
      return;
    }
    const v = atual || { cliente_id: clienteInicial ? Number(clienteInicial) : '' };
    const opcoesClientes = [['', '— selecione o cliente —'],
      ...clientes.filter((c) => c.ativo || c.id === v.cliente_id)
        .map((c) => [c.id, c.nome + (c.telefone ? ' · ' + c.telefone : '')])];
    const voltar = id ? '#/os/ver/' + esc(id) : '#/os';

    el.innerHTML = `
      <a class="voltar" href="${voltar}">← Voltar</a>
      <div class="cab-secao"><h1>${id ? 'Editar ' + esc(atual.numero) : 'Nova ordem de serviço'}</h1></div>
      <form id="formOs" novalidate>
        <section class="card">
          <h2>Cliente</h2>
          <div class="grid">
            ${UI.campo('Cliente', UI.select('cliente_id', opcoesClientes, v.cliente_id))}
          </div>
          <div class="acoes"><button type="button" class="btn ghost mini" id="novoCliente">+ Cadastrar cliente</button></div>
        </section>

        <section class="card">
          <h2>Equipamento</h2>
          <div class="grid">
            ${UI.campo('Buscar nos equipamentos do cliente', '<input name="busca_equip" type="search" placeholder="Marca, modelo ou nº de série" autocomplete="off">', 'full')}
          </div>
          <div id="equipsCliente" class="equip-lista"></div>
          <input type="hidden" name="equipamento_id" value="${esc(v.equipamento_id ?? '')}">
          <p id="equipEscolhido" class="pequeno"></p>
          <div class="grid">
            ${UI.campo('Tipo', UI.input('tipo', v.equip_tipo, 'type="text" maxlength="30" placeholder="Notebook, celular, tablet…"'))}
            ${UI.campo('Fabricante', UI.input('marca', v.equip_marca, 'type="text" maxlength="40" placeholder="Dell, Lenovo, Samsung…"'))}
            ${UI.campo('Modelo', UI.input('modelo', v.equip_modelo, 'type="text" maxlength="80" placeholder="Inspiron 3437"'))}
            ${UI.campo('Nº de série / Service Tag', UI.input('numero_serie', v.equip_numero_serie, 'type="text" maxlength="60"'))}
            ${UI.campo('Nº da nota fiscal', UI.input('nota_fiscal', v.equip_nota_fiscal, 'type="text" maxlength="60"'))}
            ${UI.campo('Características', `<textarea name="caracteristicas" maxlength="2000" placeholder="Cor, processador, memória, armazenamento…">${esc(v.equip_caracteristicas || '')}</textarea>`, 'full')}
          </div>
          <p class="suave pequeno">Nenhum campo é obrigatório. Um equipamento novo é salvo no cadastro do cliente e aparece na próxima OS.</p>
        </section>

        <section class="card">
          <h2>Entrada do equipamento</h2>
          <div class="grid">
            ${UI.campo('Defeito relatado pelo cliente', `<textarea name="defeito_relatado" maxlength="2000">${esc(v.defeito_relatado || '')}</textarea>`, 'full')}
            ${UI.campo('Estado físico / danos', `<textarea name="estado_fisico" maxlength="2000" placeholder="Riscos, trincas, amassados, teclas faltando…">${esc(v.estado_fisico || '')}</textarea>`, 'full')}
            ${UI.campo('Acessórios deixados', UI.input('acessorios', v.acessorios, 'type="text" maxlength="1000" placeholder="Carregador, bolsa, mouse…"'))}
            ${UI.campo('Previsão de entrega', UI.input('previsao_entrega', v.previsao_entrega, 'type="date"'))}
            ${UI.campo('Observações', `<textarea name="observacoes" maxlength="2000">${esc(v.observacoes || '')}</textarea>`, 'full')}
          </div>
        </section>

        ${id ? '' : `
        <section class="card">
          <h2>Fotos</h2>
          <p class="suave pequeno">Fotos dos danos e do estado do aparelho (até ${MAX_FOTOS}). Elas são reduzidas antes de enviar.</p>
          <input type="file" id="fotosNovas" accept="image/*" multiple>
          <div id="previas" class="fotos-grade"></div>
        </section>`}

        <section class="card">
          <div class="acoes">
            <button class="btn" type="submit" id="btnSalvar">💾 ${id ? 'Salvar alterações' : 'Abrir ordem de serviço'}</button>
            <a class="btn ghost" href="${voltar}">Cancelar</a>
          </div>
        </section>
      </form>`;

    const form = $('#formOs', el);
    const selCliente = $('[name=cliente_id]', form);
    const campoId = $('[name=equipamento_id]', form);
    const busca = $('[name=busca_equip]', form);
    const camposEquip = ['tipo', 'marca', 'modelo', 'numero_serie', 'nota_fiscal', 'caracteristicas'];
    let equipamentos = [];

    function mostrarEscolhido() {
      const eq = equipamentos.find((x) => String(x.id) === campoId.value);
      $('#equipEscolhido', el).innerHTML = campoId.value
        ? `Equipamento do cadastro: <strong>${esc(eq ? descreverEquip(eq) : 'escolhido')}</strong>
           <button type="button" class="btn ghost mini" id="trocarEquip">Usar outro / digitar</button>`
        : '';
      const b = $('#trocarEquip', el);
      if (b) b.addEventListener('click', () => {
        campoId.value = '';
        camposEquip.forEach((c) => { $(`[name=${c}]`, form).value = ''; });
        mostrarEscolhido();
        $('[name=tipo]', form).focus();
      });
    }

    function renderEquipamentos() {
      const alvo = $('#equipsCliente', el);
      if (!selCliente.value) { alvo.innerHTML = '<p class="suave pequeno">Escolha o cliente para ver os equipamentos dele.</p>'; return; }
      if (!equipamentos.length) {
        alvo.innerHTML = `<p class="suave pequeno">${busca.value.trim() ? 'Nenhum equipamento encontrado.' : 'Este cliente ainda não tem equipamentos: preencha os dados abaixo.'}</p>`;
        return;
      }
      alvo.innerHTML = equipamentos.map((eq) => `
        <button type="button" class="equip-item${String(eq.id) === campoId.value ? ' ativo' : ''}" data-equip="${eq.id}">
          <strong>${esc(descreverEquip(eq))}</strong>
          ${eq.numero_serie ? `<span class="suave pequeno">S/N ${esc(eq.numero_serie)}</span>` : ''}
        </button>`).join('');
    }

    async function carregarEquipamentos() {
      equipamentos = [];
      if (selCliente.value) {
        try {
          equipamentos = await Api.get(`/api/clientes/${selCliente.value}/equipamentos`, { busca: busca.value.trim() || null });
        } catch (e) { UI.erro(e); }
      }
      renderEquipamentos();
      mostrarEscolhido();
    }

    selCliente.addEventListener('change', () => {
      // outro cliente: o equipamento escolhido não vale mais
      campoId.value = '';
      busca.value = '';
      carregarEquipamentos();
    });
    busca.addEventListener('input', UI.debounce(carregarEquipamentos, 300));
    $('#equipsCliente', el).addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-equip]');
      if (!b) return;
      const eq = equipamentos.find((x) => String(x.id) === b.dataset.equip);
      campoId.value = eq.id;
      camposEquip.forEach((c) => { $(`[name=${c}]`, form).value = eq[c] || ''; });
      renderEquipamentos();
      mostrarEscolhido();
    });
    await carregarEquipamentos();

    $('#novoCliente', el).addEventListener('click', async () => {
      const novo = await Clientes.abrirForm();
      if (!novo) return;
      const opt = document.createElement('option');
      opt.value = novo.id;
      opt.textContent = novo.nome + (novo.telefone ? ' · ' + novo.telefone : '');
      selCliente.appendChild(opt);
      selCliente.value = novo.id;
      selCliente.dispatchEvent(new Event('change'));
    });

    // fotos escolhidas antes de abrir a OS (enviadas depois de salvar)
    let fotosNovas = [];
    const inputFotos = $('#fotosNovas', el);
    if (inputFotos) {
      inputFotos.addEventListener('change', async () => {
        for (const arq of inputFotos.files) {
          if (fotosNovas.length >= MAX_FOTOS) { UI.toast(`No máximo ${MAX_FOTOS} fotos.`, 'erro'); break; }
          try { fotosNovas.push({ nome: arq.name, dados: await reduzirFoto(arq) }); } catch (e) { UI.toast(e.message, 'erro'); }
        }
        inputFotos.value = '';
        renderPrevias();
      });
    }
    function renderPrevias() {
      $('#previas', el).innerHTML = fotosNovas.map((f, i) => `
        <figure class="foto"><img src="${f.dados}" alt="${esc(f.nome)}">
          <button type="button" class="btn-x" data-tirar="${i}" aria-label="Tirar foto">✕</button></figure>`).join('');
      $$('[data-tirar]', el).forEach((b) => b.addEventListener('click', () => {
        fotosNovas.splice(Number(b.dataset.tirar), 1);
        renderPrevias();
      }));
    }

    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const d = UI.dadosForm(form);
      if (!d.cliente_id) {
        UI.toast('Escolha o cliente. Se ele não tiver cadastro, use "+ Cadastrar cliente".', 'erro');
        selCliente.focus();
        return;
      }
      const corpo = {
        cliente_id: Number(d.cliente_id),
        equipamento_id: d.equipamento_id ? Number(d.equipamento_id) : null,
        equipamento: Object.fromEntries(camposEquip.map((c) => [c, d[c] || null])),
        defeito_relatado: d.defeito_relatado,
        estado_fisico: d.estado_fisico,
        acessorios: d.acessorios,
        observacoes: d.observacoes,
        previsao_entrega: d.previsao_entrega || null
      };
      const botao = $('#btnSalvar', el);
      botao.disabled = true;
      try {
        const salva = id ? await Api.put('/api/os/' + id, corpo) : await Api.post('/api/os', corpo);
        let falhas = 0;
        for (const f of fotosNovas) {
          try { await Api.post(`/api/os/${salva.id}/fotos`, f); } catch (e) { falhas++; }
        }
        UI.toast(id ? 'Ordem de serviço salva.' : `${salva.numero} aberta.` + (falhas ? ` ${falhas} foto(s) não foram enviadas.` : ''), falhas ? 'erro' : 'ok');
        location.hash = '#/os/ver/' + salva.id;
      } catch (e) {
        UI.erro(e);
        botao.disabled = false;
      }
    });
  }

  // ================================================================ detalhe

  async function ver(el, id) {
    const [os, cfg] = await Promise.all([Api.get('/api/os/' + id), App.carregarConfig().catch(() => ({}))]);
    const finalizada = FINALIZADAS.includes(os.status);
    const proximas = (PROXIMAS[os.status] || []).filter((s) => !(FINALIZADAS.includes(os.status) && !App.pode('ADMIN')));
    const podeOrcar = App.pode('ADMIN', 'TECNICO') && !finalizada;
    // laudo: técnico e administrador (em OS entregue ou cancelada, só o administrador)
    const podeLaudo = App.pode('ADMIN') || (App.pode('TECNICO') && !finalizada);
    const temLaudo = Boolean(os.problema_encontrado || os.solucao);
    const linha = (rotulo, valor) => valor ? `<dt>${rotulo}</dt><dd>${esc(valor)}</dd>` : '';

    el.innerHTML = `
      <a class="voltar" href="#/os">← Ordens de serviço</a>
      <div class="cab-secao">
        <h1>${esc(os.numero)} ${UI.badgeOs(os.status)}</h1>
        <div class="acoes">
          <button type="button" class="btn ghost" id="btnImprimir">🖨 Comprovante</button>
          ${finalizada ? '' : `<a class="btn ghost" href="#/os/editar/${os.id}">✏️ Editar</a>`}
          ${podeOrcar ? `<a class="btn" href="#/orcamentos/da-os/${os.id}">+ Criar orçamento</a>` : ''}
        </div>
      </div>

      ${proximas.length ? `
      <section class="card">
        <h2>Etapa</h2>
        <div class="acoes">${proximas.map((s) =>
          `<button type="button" class="btn ${['cancelada'].includes(s) ? 'ghost perigo' : (s === 'entregue' ? '' : 'ghost')}" data-etapa="${s}">${esc(ROTULO_ACAO[s] || ETAPAS[s])}</button>`).join('')}</div>
      </section>` : ''}

      <div class="duas-colunas">
        <section class="card dados">
          <h2>Cliente</h2>
          <dl>
            <dt>Nome</dt><dd><a href="#/clientes/ver/${os.cliente_id}">${esc(os.cliente_nome)}</a></dd>
            ${linha('Telefone', os.cliente_telefone)}
            ${linha('WhatsApp', os.cliente_whatsapp)}
            ${linha('E-mail', os.cliente_email)}
            ${linha('CPF/CNPJ', os.cliente_documento)}
            ${linha('Endereço', os.cliente_endereco)}
          </dl>
        </section>
        <section class="card dados">
          <h2>Equipamento</h2>
          <dl>
            ${linha('Tipo', os.equip_tipo)}
            ${linha('Fabricante', os.equip_marca)}
            ${linha('Modelo', os.equip_modelo)}
            ${linha('Nº de série', os.equip_numero_serie)}
            ${linha('Nota fiscal', os.equip_nota_fiscal)}
            ${linha('Características', os.equip_caracteristicas)}
          </dl>
          ${[os.equip_tipo, os.equip_marca, os.equip_modelo, os.equip_numero_serie].some(Boolean) ? '' : '<p class="suave">Sem dados do equipamento.</p>'}
        </section>
      </div>

      <section class="card dados">
        <h2>Entrada</h2>
        <dl>
          <dt>Data de entrada</dt><dd>${UI.dataHora(os.criado_em)}${os.criado_por_nome ? ' · por ' + esc(os.criado_por_nome) : ''}</dd>
          ${linha('Defeito relatado', os.defeito_relatado)}
          ${linha('Estado físico / danos', os.estado_fisico)}
          ${linha('Acessórios deixados', os.acessorios)}
          ${os.previsao_entrega ? `<dt>Previsão de entrega</dt><dd>${UI.data(os.previsao_entrega)}</dd>` : ''}
          ${linha('Observações', os.observacoes)}
          ${os.entregue_em ? `<dt>Entregue em</dt><dd>${UI.dataHora(os.entregue_em)}</dd>` : ''}
          ${os.importado ? `<dt>Origem</dt><dd>Importada do sistema anterior${os.numero_anterior ? ' · nº ' + esc(os.numero_anterior) : ''}</dd>` : ''}
          ${os.valor_cobrado != null ? `<dt>Valor cobrado</dt><dd>${UI.moeda(os.valor_cobrado)}</dd>` : ''}
        </dl>
      </section>

      <section class="card dados">
        <div class="card-head"><h2>Laudo técnico</h2>
          ${podeLaudo ? `<button type="button" class="btn${temLaudo ? ' ghost' : ''} mini" id="btnLaudo">${temLaudo ? '✏️ Editar laudo' : '🩺 Registrar laudo'}</button>` : ''}</div>
        ${temLaudo ? `
        <dl>
          ${linha('Problema encontrado', os.problema_encontrado)}
          ${linha('Solução', os.solucao)}
          ${os.tecnico_nome ? `<dt>Laudo por</dt><dd>${esc(os.tecnico_nome)} · ${UI.dataHora(os.laudo_em)}</dd>` : ''}
        </dl>` : `<p class="suave">${podeLaudo ? 'Depois de analisar o equipamento, registre o problema encontrado e a solução.' : 'O técnico ainda não registrou o laudo.'}</p>`}
      </section>

      <section class="card">
        <div class="card-head"><h2>Fotos (${os.fotos.length}/${MAX_FOTOS})</h2>
          ${os.status !== 'cancelada' && os.fotos.length < MAX_FOTOS
            ? '<label class="btn mini">+ Adicionar fotos<input type="file" id="maisFotos" accept="image/*" multiple hidden></label>' : ''}</div>
        <div id="fotos" class="fotos-grade">${os.fotos.length ? '' : '<p class="suave">Nenhuma foto.</p>'}</div>
      </section>

      <section class="card">
        <h2>Orçamentos</h2>
        ${UI.tabela([
          { titulo: 'Nº', campo: 'numero' },
          { titulo: 'Data', campo: 'criado_em', tipo: 'data' },
          { titulo: 'Status', campo: 'status', tipo: 'status' },
          { titulo: 'Total', campo: 'total', tipo: 'moeda' }
        ], os.orcamentos, {
          link: App.pode('ADMIN', 'TECNICO', 'ATENDENTE') ? (o) => '#/orcamentos/ver/' + o.id : null,
          vazio: podeOrcar ? 'Nenhum orçamento ainda. Use "+ Criar orçamento".' : 'Nenhum orçamento ainda.'
        })}
      </section>

      <section class="card">
        <h2>Histórico</h2>
        <ul class="historico">${os.historico.map((h) => `
          <li><span class="suave pequeno">${UI.dataHora(h.criado_em)}</span>
            ${h.status_anterior ? `${esc(ETAPAS[h.status_anterior] || h.status_anterior)} → ` : ''}<strong>${esc(ETAPAS[h.status_novo] || h.status_novo)}</strong>
            ${h.usuario ? `<span class="suave pequeno">· ${esc(h.usuario)}</span>` : ''}
            ${h.observacao ? `<br><span class="pequeno">${esc(h.observacao)}</span>` : ''}</li>`).join('')}</ul>
      </section>`;

    // fotos: baixadas com o login e mostradas como imagem local
    const urls = [];
    const grade = $('#fotos', el);
    for (const f of os.fotos) {
      const fig = document.createElement('figure');
      fig.className = 'foto';
      fig.innerHTML = `<div class="foto-carregando">…</div>
        ${f.legenda ? `<figcaption>${esc(f.legenda)}</figcaption>` : ''}
        ${os.status !== 'cancelada' ? `<button type="button" class="btn-x" data-excluir-foto="${f.id}" aria-label="Excluir foto">✕</button>` : ''}`;
      grade.appendChild(fig);
      Api.imagem('/api/os/fotos/' + f.id).then((url) => {
        urls.push(url);
        const img = document.createElement('img');
        img.src = url;
        img.alt = f.legenda || f.nome || 'Foto da OS';
        img.addEventListener('click', () => ampliar(url, f.legenda));
        fig.querySelector('.foto-carregando').replaceWith(img);
      }).catch(() => { fig.querySelector('.foto-carregando').textContent = 'Não carregou'; });
    }
    window.addEventListener('hashchange', () => urls.forEach((u) => URL.revokeObjectURL(u)), { once: true });

    grade.addEventListener('click', async (ev) => {
      const b = ev.target.closest('[data-excluir-foto]');
      if (!b) return;
      if (!await UI.confirmar('Excluir esta foto?', 'Excluir')) return;
      try { await Api.del('/api/os/fotos/' + b.dataset.excluirFoto); UI.toast('Foto excluída.'); App.rotear(); } catch (e) { UI.erro(e); }
    });

    const mais = $('#maisFotos', el);
    if (mais) {
      mais.addEventListener('change', async () => {
        const livres = MAX_FOTOS - os.fotos.length;
        const arquivos = [...mais.files].slice(0, livres);
        if (mais.files.length > livres) UI.toast(`Só cabem mais ${livres} foto(s).`, 'erro');
        let enviadas = 0;
        for (const arq of arquivos) {
          try {
            await Api.post(`/api/os/${os.id}/fotos`, { nome: arq.name, dados: await reduzirFoto(arq) });
            enviadas++;
          } catch (e) { UI.erro(e); }
        }
        if (enviadas) UI.toast(`${enviadas} foto(s) adicionada(s).`);
        App.rotear();
      });
    }

    $$('[data-etapa]', el).forEach((b) => b.addEventListener('click', () => mudarEtapa(os, b.dataset.etapa)));
    const btnLaudo = $('#btnLaudo', el);
    if (btnLaudo) btnLaudo.addEventListener('click', () => abrirLaudo(os, podeOrcar));
    $('#btnImprimir', el).addEventListener('click', () => { montarComprovante(os, cfg); window.print(); });
  }

  function abrirLaudo(os, podeOrcar) {
    const semOrcamento = !os.orcamentos.length;
    UI.formulario({
      titulo: 'Laudo técnico · ' + os.numero,
      corpo: `
        ${os.defeito_relatado ? `<p class="suave pequeno"><strong>Defeito relatado pelo cliente:</strong> ${esc(os.defeito_relatado)}</p>` : ''}
        ${UI.campo('Problema encontrado', `<textarea name="problema_encontrado" maxlength="4000" rows="4" placeholder="Ex.: conector de carga com solda fria; bateria estufada">${esc(os.problema_encontrado || '')}</textarea>`, 'full')}
        ${UI.campo('Solução', `<textarea name="solucao" maxlength="4000" rows="4" placeholder="Ex.: ressoldar o conector e trocar a bateria">${esc(os.solucao || '')}</textarea>`, 'full')}
        ${podeOrcar && semOrcamento ? '<label class="check"><input type="checkbox" name="criar_orcamento" checked> Criar o orçamento em seguida</label>' : ''}`,
      botoes: '<button type="submit" class="btn">Salvar laudo</button>',
      classe: 'largo'
    }, async (d) => {
      if (!String(d.problema_encontrado || '').trim() && !String(d.solucao || '').trim()) {
        throw new Error('Escreva o problema encontrado ou a solução.');
      }
      await Api.patch(`/api/os/${os.id}/laudo`, { problema_encontrado: d.problema_encontrado, solucao: d.solucao });
      UI.toast('Laudo registrado.');
      if (d.criar_orcamento) {
        location.hash = '#/orcamentos/da-os/' + os.id;
      } else {
        App.rotear();
      }
    });
  }

  function mudarEtapa(os, para) {
    const pedeObs = ['cancelada', 'entregue', 'aberta', 'pronta'].includes(para);
    if (!pedeObs) {
      return enviarEtapa(os, para, null);
    }
    UI.formulario({
      titulo: `${ROTULO_ACAO[para] || ETAPAS[para]} · ${os.numero}`,
      corpo: `${para === 'cancelada' ? '<p>A OS fica guardada, mas não pode mais ser editada.</p>' : ''}
        ${UI.campo('Observação (opcional)', '<textarea name="observacao" maxlength="500"></textarea>')}`,
      botoes: `<button type="submit" class="btn${para === 'cancelada' ? ' perigo' : ''}">Confirmar</button>`
    }, async (d) => {
      await Api.patch(`/api/os/${os.id}/status`, { status: para, observacao: d.observacao || null });
      UI.toast('Etapa atualizada: ' + ETAPAS[para] + '.');
      App.rotear();
    });
  }

  async function enviarEtapa(os, para, observacao) {
    try {
      await Api.patch(`/api/os/${os.id}/status`, { status: para, observacao });
      UI.toast('Etapa atualizada: ' + ETAPAS[para] + '.');
      App.rotear();
    } catch (e) { UI.erro(e); }
  }

  function ampliar(url, legenda) {
    const m = UI.modal({
      titulo: legenda || 'Foto',
      corpo: `<img class="foto-ampliada" src="${url}" alt="${esc(legenda || 'Foto da OS')}">`,
      botoes: '',
      classe: 'largo'
    });
    return m;
  }

  // ================================================================ comprovante

  function montarComprovante(os, cfg) {
    const linha = (rotulo, valor) => valor ? `<p><strong>${rotulo}:</strong> ${esc(valor)}</p>` : '';
    $('#printArea').innerHTML = `
      <div class="doc-cab">
        <div>
          <h1>${esc(cfg.loja || Api.empresa()?.nome || '')}</h1>
          ${cfg.endereco ? `<p>${esc(cfg.endereco)}</p>` : ''}
          ${cfg.contato ? `<p>${esc(cfg.contato)}</p>` : ''}
        </div>
        <div class="doc-num">
          <h1>Ordem de serviço</h1>
          <p><strong>${esc(os.numero)}</strong></p>
          <p>Entrada: ${UI.dataHora(os.criado_em)}</p>
          ${os.previsao_entrega ? `<p>Previsão: ${UI.data(os.previsao_entrega)}</p>` : ''}
        </div>
      </div>
      <div class="doc-cliente">
        <h3>Cliente</h3>
        ${linha('Nome', os.cliente_nome)}
        ${linha('Telefone', os.cliente_telefone || os.cliente_whatsapp)}
        ${linha('CPF/CNPJ', os.cliente_documento)}
        ${linha('Endereço', os.cliente_endereco)}
      </div>
      <div class="doc-cliente">
        <h3>Equipamento</h3>
        ${linha('Tipo', os.equip_tipo)}
        ${linha('Fabricante', os.equip_marca)}
        ${linha('Modelo', os.equip_modelo)}
        ${linha('Nº de série', os.equip_numero_serie)}
        ${linha('Nota fiscal', os.equip_nota_fiscal)}
        ${linha('Características', os.equip_caracteristicas)}
      </div>
      <div class="doc-cliente">
        <h3>Entrada</h3>
        ${linha('Defeito relatado', os.defeito_relatado)}
        ${linha('Estado físico / danos', os.estado_fisico)}
        ${linha('Acessórios deixados', os.acessorios)}
        ${linha('Observações', os.observacoes)}
        ${os.fotos.length ? `<p>${os.fotos.length} foto(s) do estado do aparelho registradas no sistema.</p>` : ''}
      </div>
      ${os.problema_encontrado || os.solucao ? `
      <div class="doc-cliente">
        <h3>Laudo técnico</h3>
        ${linha('Problema encontrado', os.problema_encontrado)}
        ${linha('Solução', os.solucao)}
        ${os.tecnico_nome ? `<p><strong>Técnico:</strong> ${esc(os.tecnico_nome)} · ${UI.dataHora(os.laudo_em)}</p>` : ''}
      </div>` : ''}
      <p class="doc-obs">O cliente declara que as informações acima conferem com o equipamento entregue.
        Guarde este comprovante: ele é necessário para retirar o equipamento.</p>
      <div class="doc-ass">
        <div>Assinatura do cliente</div>
        <div>${esc(cfg.loja || Api.empresa()?.nome || 'Assistência')}</div>
      </div>`;
  }

  // ================================================================ apoio

  function descreverEquip(eq) {
    return [eq.tipo, eq.marca, eq.modelo].filter(Boolean).join(' ') || 'Equipamento sem identificação';
  }

  /** Reduz a foto para no máximo 1600 px e JPEG (cabe no limite de 1 MB da API). */
  function reduzirFoto(arquivo) {
    return new Promise((resolver, rejeitar) => {
      if (!/^image\//.test(arquivo.type)) { rejeitar(new Error(`"${arquivo.name}" não é uma imagem.`)); return; }
      const url = URL.createObjectURL(arquivo);
      const img = new Image();
      img.onload = () => {
        const max = 1600;
        const escala = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * escala);
        canvas.height = Math.round(img.height * escala);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        let qualidade = 0.8;
        let dados = canvas.toDataURL('image/jpeg', qualidade);
        while (dados.length > 1300000 && qualidade > 0.4) { // ~1 MB em base64
          qualidade -= 0.1;
          dados = canvas.toDataURL('image/jpeg', qualidade);
        }
        resolver(dados);
      };
      img.onerror = () => { URL.revokeObjectURL(url); rejeitar(new Error(`Não foi possível ler "${arquivo.name}".`)); };
      img.src = url;
    });
  }
})();
