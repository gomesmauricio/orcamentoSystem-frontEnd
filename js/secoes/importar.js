'use strict';

/**
 * Importar dados de planilha (Excel .xlsx ou CSV): clientes, peças, fornecedores e
 * histórico de serviços. Só o administrador.
 *
 * 1. (opcional) baixa o modelo;  2. escolhe o arquivo;  3. confere a prévia e as
 * colunas reconhecidas;  4. importa. Repetidos e linhas com erro são pulados e listados.
 */
(function () {
  const MAX_MB = 5;

  const TIPOS = [
    {
      id: 'clientes', titulo: 'Clientes', destino: '#/clientes',
      dica: 'Um cliente por linha. Só o nome é obrigatório. Clientes com o mesmo CPF/CNPJ ou telefone de alguém já cadastrado são pulados.',
      modelo: {
        colunas: ['Nome', 'CPF/CNPJ', 'Telefone', 'Telefone 2', 'E-mail', 'CEP', 'Endereço', 'Número',
          'Complemento', 'Bairro', 'Cidade', 'UF', 'Como conheceu', 'Observações'],
        linhas: [
          ['Maria Souza', '529.982.247-25', '(11) 98888-7777', '', 'maria@email.com', '01310-100', 'Av. Paulista', '1000',
            'Apto 12', 'Bela Vista', 'São Paulo', 'SP', 'Instagram', 'Cliente desde 2020'],
          ['Escritório Exemplo Ltda', '11.222.333/0001-81', '(11) 3333-4444', '(11) 97777-6666', 'contato@exemplo.com.br',
            '', 'Rua das Flores', '25', '', 'Centro', 'Campinas', 'SP', 'Indicação', '']
        ]
      }
    },
    {
      id: 'pecas', titulo: 'Peças', destino: '#/pecas',
      dica: 'Uma peça por linha. Só a descrição é obrigatória. Com custo, a peça já entra com o último custo; o fornecedor que não existir é cadastrado. Peças com o mesmo código ou descrição de uma já cadastrada são puladas.',
      modelo: {
        colunas: ['Descrição', 'Categoria', 'Marca', 'Código', 'Compatibilidade', 'Custo', 'Fornecedor', 'Data da compra'],
        linhas: [
          ['Teclado Dell Inspiron 15 3000', 'Teclado', 'Dell', 'KB-3000', 'Inspiron 15 3000 / 3500', '89,90', 'Distribuidora Exemplo', '15/10/2025'],
          ['SSD 480GB SATA', 'Armazenamento', 'Kingston', 'SA400S37/480G', 'Notebooks com SATA 2,5"', '189,00', 'Distribuidora Exemplo', '02/11/2025']
        ]
      }
    },
    {
      id: 'fornecedores', titulo: 'Fornecedores', destino: '#/pecas/fornecedores',
      dica: 'Um fornecedor por linha. Só o nome é obrigatório. Fornecedores com o mesmo nome de um já cadastrado são pulados.',
      modelo: {
        colunas: ['Nome', 'Contato', 'Telefone', 'Site', 'Observações'],
        linhas: [
          ['Distribuidora Exemplo', 'João', '(11) 95555-4444', 'www.exemplo.com.br', 'Entrega em 2 dias'],
          ['Peças Online', '', '(21) 3222-1111', '', '']
        ]
      }
    },
    {
      id: 'servicos', titulo: 'Histórico de serviços', destino: '#/os',
      dica: 'Um serviço (OS antiga) por linha. Só o cliente é obrigatório. Cada serviço vira uma OS já entregue, só para consulta: não entra no faturamento. Cliente que não existir é cadastrado. OS com o mesmo número já importado são puladas.',
      modelo: {
        colunas: ['Nº da OS antiga', 'Data de entrada', 'Data de entrega', 'Cliente', 'CPF/CNPJ do cliente',
          'Telefone do cliente', 'Equipamento', 'Marca', 'Modelo', 'Nº de série', 'Defeito relatado',
          'Serviço realizado', 'Valor cobrado', 'Observações'],
        linhas: [
          ['1520', '03/02/2025', '07/02/2025', 'Maria Souza', '529.982.247-25', '(11) 98888-7777', 'Notebook', 'Dell',
            'Inspiron 15 3000', 'ABC1234', 'Não liga', 'Troca do conector de carga', '250,00', ''],
          ['1521', '05/02/2025', '06/02/2025', 'Escritório Exemplo Ltda', '11.222.333/0001-81', '', 'Notebook', 'Lenovo',
            'IdeaPad 3', '', 'Lento', 'Troca de HD por SSD e formatação', '420,00', 'Cliente levou o HD antigo']
        ]
      }
    }
  ];

  const SITUACAO = {
    aviso: ['Entra com aviso', 'tag'],
    repetido: ['Repetido: pulado', 'tag alerta'],
    erro: ['Erro: pulado', 'tag alerta']
  };
  const NOME_TIPO = { clientes: 'Clientes', pecas: 'Peças', fornecedores: 'Fornecedores', servicos: 'Histórico de serviços' };

  function lerArquivo(arquivo) {
    return new Promise((ok, falha) => {
      const r = new FileReader();
      r.onload = () => ok(r.result);
      r.onerror = () => falha(new Error('Não consegui ler o arquivo.'));
      r.readAsDataURL(arquivo);
    });
  }

  App.registrar('importar', {
    titulo: 'Importar dados',
    icone: '📥',
    perfis: ['ADMIN'],
    async render(el, [aba]) {
      const { esc } = UI;
      const tipo = TIPOS.find((t) => t.id === aba) || TIPOS[0];
      let estado = null; // { arquivo, nome, mapeamento, previa }

      el.innerHTML = `
        <div class="cab-secao"><h1>Importar dados</h1></div>
        <p class="suave">Traga os dados da planilha ou do sistema que você usava. Aceita Excel (.xlsx) e CSV.
          Nada é gravado antes de você conferir a prévia.</p>
        <nav class="abas">${TIPOS.map((t) =>
          `<a href="#/importar/${t.id}" class="${t === tipo ? 'ativo' : ''}">${esc(t.titulo)}</a>`).join('')}</nav>

        <section class="card">
          <h2>1. Prepare a planilha</h2>
          <p>${esc(tipo.dica)}</p>
          <p class="suave">Já tem a planilha? Não precisa mudar nada: reconhecemos as colunas pelo nome do cabeçalho
            (a primeira linha) e você confere na próxima etapa. Do Google Planilhas: Arquivo › Fazer download › .xlsx.
            De outro sistema: procure a opção "Exportar" em Excel ou CSV.</p>
          <div class="acoes"><button type="button" class="btn ghost" id="btnModelo">⬇️ Baixar modelo de ${esc(tipo.titulo.toLowerCase())}</button></div>
        </section>

        <section class="card">
          <h2>2. Escolha o arquivo</h2>
          <label class="arquivo-importar">
            <input type="file" id="arquivo" accept=".xlsx,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet">
          </label>
          <p class="suave">Até ${MAX_MB} MB e 5.000 linhas por arquivo.</p>
        </section>

        <div id="previa"></div>

        <section class="card">
          <h2>Últimas importações</h2>
          <div id="historico"><p class="carregando">Carregando…</p></div>
        </section>`;

      UI.$('#btnModelo', el).addEventListener('click', () => {
        const cols = tipo.modelo.colunas.map((c, i) => [String(i), c]);
        const linhas = tipo.modelo.linhas.map((l) => Object.fromEntries(l.map((v, i) => [String(i), v])));
        UI.baixarCSV(`modelo-${tipo.id}.csv`, cols, linhas);
      });

      UI.$('#arquivo', el).addEventListener('change', async (ev) => {
        const f = ev.target.files[0];
        if (!f) return;
        if (f.size > MAX_MB * 1024 * 1024) {
          UI.toast(`Arquivo grande demais (máximo ${MAX_MB} MB). Divida a planilha em partes.`, 'erro');
          ev.target.value = '';
          return;
        }
        try {
          estado = { arquivo: await lerArquivo(f), nome: f.name, mapeamento: null, previa: null };
          await conferir();
        } catch (e) {
          estado = null;
          UI.$('#previa', el).innerHTML = '';
          UI.erro(e);
        }
      });

      async function conferir() {
        const area = UI.$('#previa', el);
        area.innerHTML = '<section class="card"><p class="carregando">Conferindo a planilha…</p></section>';
        estado.previa = await Api.post(`/api/importacao/${tipo.id}/previa`, {
          arquivo: estado.arquivo, nome: estado.nome, mapeamento: estado.mapeamento
        });
        estado.mapeamento = { ...estado.previa.mapeamento };
        desenharPrevia();
      }

      function desenharPrevia() {
        const p = estado.previa;
        const area = UI.$('#previa', el);
        const r = p.resumo;
        const entram = r.novos + r.avisos;
        const opcoes = (campo) => `<option value="">— não importar —</option>` + p.colunas.map((c, i) =>
          `<option value="${i}"${p.mapeamento[campo] === i ? ' selected' : ''}>${esc(c || `(coluna ${i + 1} sem nome)`)}</option>`).join('');
        const mapeados = p.campos.filter((c) => p.mapeamento[c.chave] !== undefined);

        area.innerHTML = `
          <section class="card">
            <h2>3. Confira as colunas</h2>
            <p class="suave">Arquivo <strong>${esc(p.arquivo || '')}</strong> · ${p.total} linha(s).
              Ajuste se alguma coluna foi reconhecida errado. Campos com * são obrigatórios.</p>
            <div class="mapeamento">
              ${p.campos.map((c) => `
                <label><span>${esc(c.rotulo)}${c.obrigatorio ? ' *' : ''}</span>
                  <select data-campo="${esc(c.chave)}">${opcoes(c.chave)}</select></label>`).join('')}
            </div>
            ${p.faltando.length ? `<div class="caixa-alerta">Escolha a coluna da planilha para: ${esc(p.faltando.join(', '))}.</div>` : ''}
          </section>

          ${p.faltando.length ? '' : `
          <section class="card">
            <h2>4. Resultado da conferência</h2>
            <div class="indicadores">
              <div class="indicador"><div class="rotulo">Novos</div><div class="valor">${r.novos}</div></div>
              <div class="indicador"><div class="rotulo">Entram com aviso</div><div class="valor">${r.avisos}</div></div>
              <div class="indicador"><div class="rotulo">Repetidos (pulados)</div><div class="valor">${r.repetidos}</div></div>
              <div class="indicador"><div class="rotulo">Com erro (pulados)</div><div class="valor">${r.erros}</div></div>
            </div>

            ${p.amostra.length ? `
            <h3>Como vão entrar (primeiras linhas)</h3>
            ${UI.tabela(
              [{ titulo: 'Linha', campo: 'linha', num: true }].concat(mapeados.map((c) => ({
                titulo: c.rotulo, render: (l) => esc(l.valores[c.chave] ?? '')
              }))),
              p.amostra)}` : ''}

            ${p.problemas.length ? `
            <h3>Linhas com observação</h3>
            ${UI.tabela([
              { titulo: 'Linha', campo: 'linha', num: true },
              { titulo: 'Situação', render: (l) => `<span class="${SITUACAO[l.status][1]}">${SITUACAO[l.status][0]}</span>` },
              { titulo: 'Nome', campo: 'nome' },
              { titulo: 'Detalhe', render: (l) => esc(l.mensagens.join(' ')) }
            ], p.problemas)}
            ${p.problemas.length >= 1000 ? '<p class="suave">Mostrando as primeiras 1.000.</p>' : ''}` : ''}

            <div class="acoes">
              ${entram ? `<button type="button" class="btn verde" id="btnImportar">Importar ${entram} registro(s)</button>` : ''}
              ${p.problemas.length ? '<button type="button" class="btn ghost" id="btnRelatorio">⬇️ Baixar lista de observações</button>' : ''}
            </div>
            ${entram ? '' : '<p class="suave">Nenhuma linha nova para importar.</p>'}
          </section>`}`;

        UI.$$('select[data-campo]', area).forEach((s) => s.addEventListener('change', async () => {
          // a coluna escolhida sai do campo que a usava antes
          if (s.value !== '') {
            UI.$$('select[data-campo]', area).forEach((x) => { if (x !== s && x.value === s.value) x.value = ''; });
          }
          const m = {};
          UI.$$('select[data-campo]', area).forEach((x) => { if (x.value !== '') m[x.dataset.campo] = Number(x.value); });
          estado.mapeamento = m;
          try { await conferir(); } catch (e) { UI.erro(e); desenharPrevia(); }
        }));

        UI.$('#btnRelatorio', area)?.addEventListener('click', () => relatorio(p.problemas));
        UI.$('#btnImportar', area)?.addEventListener('click', importar);
      }

      function relatorio(problemas) {
        UI.baixarCSV(`observacoes-importacao-${tipo.id}.csv`,
          [['linha', 'Linha'], ['situacao', 'Situação'], ['nome', 'Nome'], ['detalhe', 'Detalhe']],
          problemas.map((l) => ({ linha: l.linha, situacao: SITUACAO[l.status][0], nome: l.nome, detalhe: l.mensagens.join(' ') })));
      }

      async function importar() {
        const r = estado.previa.resumo;
        const entram = r.novos + r.avisos;
        const pulados = r.repetidos + r.erros;
        const ok = await UI.confirmar(`Importar ${entram} registro(s) de ${tipo.titulo.toLowerCase()}?`
          + (pulados ? ` ${pulados} linha(s) repetida(s) ou com erro serão puladas.` : ''));
        if (!ok) return;
        const btn = UI.$('#btnImportar', el);
        btn.disabled = true;
        btn.textContent = 'Importando… (pode levar alguns segundos)';
        try {
          const res = await Api.post(`/api/importacao/${tipo.id}`, {
            arquivo: estado.arquivo, nome: estado.nome, mapeamento: estado.mapeamento
          });
          const s = res.resumo;
          UI.$('#arquivo', el).value = '';
          UI.$('#previa', el).innerHTML = `
            <section class="card">
              <h2>✅ Importação concluída</h2>
              <div class="indicadores">
                <div class="indicador"><div class="rotulo">Importados</div><div class="valor">${res.importados}</div></div>
                <div class="indicador"><div class="rotulo">Repetidos (pulados)</div><div class="valor">${s.repetidos}</div></div>
                <div class="indicador"><div class="rotulo">Com erro (pulados)</div><div class="valor">${s.erros}</div></div>
              </div>
              <div class="acoes">
                <a class="btn" href="${tipo.destino}">Ver ${esc(tipo.titulo.toLowerCase())}</a>
                ${res.problemas.length ? '<button type="button" class="btn ghost" id="btnRelatorioFinal">⬇️ Baixar lista de observações</button>' : ''}
              </div>
            </section>`;
          UI.$('#btnRelatorioFinal', el)?.addEventListener('click', () => relatorio(res.problemas));
          estado = null;
          UI.toast(`${res.importados} registro(s) importado(s).`);
          carregarHistorico();
        } catch (e) {
          btn.disabled = false;
          btn.textContent = `Importar ${entram} registro(s)`;
          UI.erro(e);
        }
      }

      async function carregarHistorico() {
        const alvo = UI.$('#historico', el);
        if (!alvo) return;
        try {
          const lista = await Api.get('/api/importacao');
          alvo.innerHTML = UI.tabela([
            { titulo: 'Quando', campo: 'criado_em', tipo: 'dataHora' },
            { titulo: 'O quê', render: (l) => esc(NOME_TIPO[l.tipo] || l.tipo) },
            { titulo: 'Arquivo', campo: 'arquivo' },
            { titulo: 'Importados', campo: 'criados', num: true },
            { titulo: 'Repetidos', campo: 'repetidos', num: true },
            { titulo: 'Com erro', campo: 'com_erro', num: true },
            { titulo: 'Por', campo: 'usuario' }
          ], lista, { vazio: 'Nenhuma importação feita ainda.' });
        } catch (e) {
          alvo.innerHTML = `<p class="suave">${esc(e.message)}</p>`;
        }
      }
      carregarHistorico();
    }
  });
})();
