'use strict';

/**
 * Telas de entrada (login, cadastro, senha): acorda o servidor assim que a página
 * abre e mostra o andamento. No plano gratuito do Render a API "dorme" depois de
 * 15 minutos sem uso e leva até 1 minuto para voltar.
 *
 * Servidor.pronto: promessa resolvida quando a API responder (ou desistir).
 */
window.Servidor = (() => {
  const base = String(window.APP_CONFIG.API_URL).replace(/\/+$/, '');
  const caixa = document.getElementById('statusServidor');
  const LIMITE_MS = 120000;
  const inicio = Date.now();
  let terminou = false;

  function mostrar(estado, texto) {
    if (!caixa) return;
    caixa.className = 'status-servidor ' + estado;
    caixa.replaceChildren();
    if (estado === 'esperando') {
      const s = document.createElement('span');
      s.className = 'spinner';
      s.setAttribute('aria-hidden', 'true');
      caixa.appendChild(s);
    }
    const t = document.createElement('span');
    t.textContent = texto;
    caixa.appendChild(t);
    caixa.hidden = false;
  }

  // só aparece se demorar: com o servidor acordado a pessoa nem vê
  const aviso1 = setTimeout(() => {
    if (!terminou) mostrar('esperando', 'Conectando ao servidor…');
  }, 700);
  const aviso2 = setTimeout(() => {
    if (!terminou) {
      mostrar('esperando', 'O servidor está acordando. Na primeira vez do dia isso leva até 1 minuto. '
        + 'Pode ir preenchendo enquanto isso.');
    }
  }, 4000);

  async function tentar() {
    for (;;) {
      try {
        const r = await fetch(base + '/api/health', { credentials: 'omit', cache: 'no-store' });
        if (r.ok) return true;
      } catch (e) { /* ainda iniciando ou sem internet */ }
      if (Date.now() - inicio > LIMITE_MS) return false;
      await new Promise((ok) => setTimeout(ok, 3000));
    }
  }

  const pronto = tentar().then((ok) => {
    terminou = true;
    clearTimeout(aviso1);
    clearTimeout(aviso2);
    if (!caixa || caixa.hidden) return ok;
    if (ok) {
      mostrar('ok', '✓ Servidor pronto.');
      setTimeout(() => { caixa.hidden = true; }, 2500);
    } else {
      mostrar('erro', 'Não foi possível falar com o servidor. Verifique a internet e recarregue a página.');
    }
    return ok;
  });

  return { pronto };
})();
