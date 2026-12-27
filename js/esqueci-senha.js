'use strict';

(() => {
  const form = document.getElementById('formEsqueci');
  const aviso = document.getElementById('aviso');
  const botao = document.getElementById('btnEnviar');
  const email = document.getElementById('email');

  // acorda a API do plano gratuito enquanto a pessoa digita
  fetch(String(window.APP_CONFIG.API_URL).replace(/\/+$/, '') + '/api/health',
    { credentials: 'omit', cache: 'no-store' }).catch(() => {});

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    aviso.classList.remove('info');
    const valor = email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor)) {
      aviso.textContent = 'Informe um e-mail válido.';
      return;
    }
    botao.disabled = true;
    botao.textContent = 'Enviando…';
    aviso.textContent = '';
    const lento = setTimeout(() => {
      aviso.textContent = 'O servidor está iniciando. Na primeira vez isso pode levar até 1 minuto…';
      aviso.classList.add('info');
    }, 5000);
    try {
      const resposta = await Api.post('/api/auth/esqueci-senha', { email: valor });
      aviso.textContent = resposta.mensagem;
      aviso.classList.add('info');
      form.reset();
      botao.textContent = 'Link enviado';
      // evita vários pedidos seguidos; libera de novo depois de 1 minuto
      setTimeout(() => {
        botao.disabled = false;
        botao.textContent = 'Enviar de novo';
      }, 60000);
    } catch (e) {
      aviso.classList.remove('info');
      aviso.textContent = e.message;
      botao.disabled = false;
      botao.textContent = 'Enviar link';
    } finally {
      clearTimeout(lento);
    }
  });
})();
