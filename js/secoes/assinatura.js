'use strict';

/**
 * Assinatura da assistência: situação atual e botões para assinar ou renovar
 * pela Kiwify. Os links vêm da API (/api/planos), configurados no Render.
 */
App.registrar('assinatura', {
  titulo: 'Assinatura',
  icone: '💳',
  perfis: ['ADMIN'],
  async render(el) {
    const { esc } = UI;
    const [eu, planos] = await Promise.all([
      Api.get('/api/auth/me'),
      Api.get('/api/planos').catch(() => ({}))
    ]);
    const e = eu.empresa || Api.empresa();
    const s = App.situacaoAssinatura(e);
    const pagando = e?.status === 'ativa' && e?.pago_ate && e?.assinatura_status === 'ativa';

    const botao = (link, texto, classe) => link
      ? `<a class="btn ${classe}" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${esc(texto)}</a>`
      : '';
    const algumLink = planos.mensal || planos.anual;
    const P = window.PRECOS || { mensal: 49.9, anual: 499 };
    const preco = (v) => esc(v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));

    el.innerHTML = `
      <div class="cab-secao"><h1>Assinatura</h1></div>
      <section class="card dados">
        <h2>Situação</h2>
        <dl>
          <dt>Assistência</dt><dd>${esc(e?.nome || '')}</dd>
          <dt>Situação</dt><dd>${esc(s.resumo)}</dd>
        </dl>
        ${s.aviso ? `<div class="caixa-alerta">${esc(s.aviso)}</div>` : ''}
      </section>

      <section class="card">
        <h2>${pagando ? 'Mudar de plano' : 'Escolha o seu plano'}</h2>
        ${algumLink ? `
        <div class="planos">
          ${planos.mensal ? `
          <div class="plano">
            <h3>Mensal</h3>
            <p class="plano-valor">${preco(P.mensal)}<small>/mês</small></p>
            <p class="suave">Renova todo mês. Cancele quando quiser.</p>
            ${botao(planos.mensal, 'Assinar plano mensal', '')}
          </div>` : ''}
          ${planos.anual ? `
          <div class="plano destaque">
            <h3>Anual</h3>
            <p class="plano-valor">${preco(P.anual)}<small>/ano</small></p>
            <p class="suave">Equivale a ${preco(Math.floor(P.anual / 12 * 100) / 100)}/mês: economia de ${preco(P.mensal * 12 - P.anual)} em relação ao mensal.</p>
            ${botao(planos.anual, 'Assinar plano anual', '')}
          </div>` : ''}
        </div>
        <p class="pequeno"><strong>Importante:</strong> no pagamento, use o e-mail <strong>${esc(eu.email)}</strong>.
          É por ele que o sistema reconhece a sua assistência e libera o acesso sozinho, em alguns minutos.</p>
        ${e?.status === 'teste' ? '<p class="suave pequeno">Os dias de teste que ainda faltam não se perdem: o plano começa a contar depois deles.</p>' : ''}
        <div class="acoes"><button type="button" class="btn ghost" id="jaPaguei">Já paguei: atualizar situação</button></div>
        ` : `
        <p>Para assinar, fale com o suporte${planos.suporte ? `: <strong>${esc(planos.suporte)}</strong>` : ''}.</p>`}
      </section>
      ${pagando ? `
      <section class="card">
        <h2>Cancelar ou trocar o cartão</h2>
        <p class="suave">A cobrança é feita pela Kiwify. Para cancelar ou atualizar o cartão, use o e-mail de compra
          que a Kiwify enviou${planos.suporte ? ` ou fale com o suporte: ${esc(planos.suporte)}` : ''}.
          Se cancelar, você continua usando o sistema até o fim do período já pago.</p>
      </section>` : ''}`;

    const ja = UI.$('#jaPaguei', el);
    if (ja) {
      ja.addEventListener('click', async () => {
        ja.disabled = true;
        await App.atualizarDados();
        App.rotear();
        const depois = App.situacaoAssinatura(Api.empresa());
        UI.toast(Api.empresa()?.pago_ate
          ? 'Situação atualizada: ' + depois.resumo + '.'
          : 'O pagamento ainda não chegou. Pode levar alguns minutos; tente de novo em seguida.',
        Api.empresa()?.pago_ate ? 'ok' : 'erro');
      });
    }
  }
});
