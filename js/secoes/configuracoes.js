'use strict';

App.registrar('configuracoes', {
  titulo: 'Configurações',
  icone: '⚙️',
  perfis: ['ADMIN'],
  async render(el) {
    const c = await App.carregarConfig(true);
    el.innerHTML = `
      <div class="cab-secao"><h1>Configurações</h1></div>
      <form id="formConfig" class="card" novalidate>
        <h2>Dados da assistência (saem no orçamento impresso)</h2>
        <div class="grid">
          ${UI.campo('Nome da assistência *', UI.input('loja', c.loja, 'type="text" maxlength="120" required'))}
          ${UI.campo('Contato (telefone / WhatsApp)', UI.input('contato', c.contato, 'type="text" maxlength="60"'))}
          ${UI.campo('Endereço', UI.input('endereco', c.endereco, 'type="text" maxlength="200"'), 'full')}
          ${UI.campo('Validade do orçamento (dias)', UI.input('validade_dias', c.validade_dias, 'type="number" min="1" max="365" step="1"'))}
          ${UI.campo('Garantia (dias)', UI.input('garantia_dias', c.garantia_dias, 'type="number" min="0" step="1"'))}
        </div>
        <h3>Valores padrão para novos orçamentos</h3>
        <div class="grid">
          ${UI.campo('Markup (%)', UI.input('markup_padrao', c.markup_padrao, 'type="number" min="0" step="1"'))}
          ${UI.campo('Mão de obra (R$)', UI.input('mao_de_obra_padrao', c.mao_de_obra_padrao, 'type="number" min="0" step="0.01"'))}
          ${UI.campo('Taxa da maquininha (%)', UI.input('taxa_cartao_padrao', c.taxa_cartao_padrao, 'type="number" min="0" max="99" step="0.01"'))}
          ${UI.campo('Desconto à vista (%)', UI.input('desconto_vista_padrao', c.desconto_vista_padrao, 'type="number" min="0" max="100" step="0.5"'))}
        </div>
        <div class="acoes"><button class="btn" type="submit">Salvar configurações</button></div>
      </form>`;

    const form = UI.$('#formConfig', el);
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const d = UI.dadosForm(form);
      ['validade_dias', 'garantia_dias', 'markup_padrao', 'mao_de_obra_padrao', 'taxa_cartao_padrao', 'desconto_vista_padrao']
        .forEach((k) => { if (d[k] == null) d[k] = 0; });
      try {
        await Api.put('/api/configuracoes', d);
        await App.carregarConfig(true);
        UI.toast('Configurações salvas.');
      } catch (e) { UI.erro(e); }
    });
  }
});
