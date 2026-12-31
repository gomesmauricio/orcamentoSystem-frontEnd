'use strict';

/** Página pública de planos: preços de js/precos.js e links de pagamento da API. */
(() => {
  const P = window.PRECOS;
  const brl = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const todos = (sel) => document.querySelectorAll(sel);

  todos('[data-preco="mensal"]').forEach((el) => { el.textContent = brl(P.mensal); });
  todos('[data-preco="anual"]').forEach((el) => { el.textContent = brl(P.anual); });
  todos('[data-dias]').forEach((el) => { el.textContent = String(P.diasTeste); });
  const mensalAno = P.mensal * 12;
  todos('[data-equivale]').forEach((el) => { el.textContent = brl(Math.floor(P.anual / 12 * 100) / 100) + '/mês'; });
  todos('[data-economia]').forEach((el) => { el.textContent = brl(mensalAno - P.anual); });
  const meses = Math.round((mensalAno - P.anual) / P.mensal);
  const selo = document.querySelector('.plano-selo');
  if (selo) {
    if (meses >= 1) selo.textContent = meses === 1 ? '1 mês grátis' : meses + ' meses grátis';
    else selo.hidden = true;
  }

  // links "assinar agora" (configurados no Render); sem eles, fica só o teste grátis.
  // Também acorda o servidor para quem seguir para o cadastro.
  const base = String(window.APP_CONFIG.API_URL).replace(/\/+$/, '');
  fetch(base + '/api/planos', { credentials: 'omit', cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : {}))
    .then((dados) => {
      for (const chave of ['mensal', 'anual']) {
        const url = dados[chave];
        const a = document.querySelector(`[data-link="${chave}"]`);
        if (a && typeof url === 'string' && url.startsWith('https://')) {
          a.href = url;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.hidden = false;
        }
      }
      const sup = document.getElementById('suporte');
      if (sup && dados.suporte) {
        sup.textContent = 'Outra dúvida? Fale com a gente: ' + dados.suporte;
        sup.hidden = false;
      }
    })
    .catch(() => { /* servidor indisponível: o teste grátis continua funcionando */ });
})();
