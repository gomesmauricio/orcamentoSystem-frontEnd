'use strict';

(() => {
  const form = document.getElementById('formLogin');
  const aviso = document.getElementById('aviso');
  const botao = document.getElementById('btnEntrar');
  const senha = document.getElementById('senha');

  // já está logado? vai direto para o sistema
  if (Api.sessao()) {
    location.replace('index.html');
    return;
  }

  const motivos = {
    expirada: 'Sua sessão expirou. Entre novamente.',
    saiu: 'Você saiu do sistema.'
  };
  const motivo = new URLSearchParams(location.search).get('motivo');
  if (motivos[motivo]) {
    aviso.textContent = motivos[motivo];
    aviso.classList.add('info');
  }

  // No plano gratuito do Render a API "dorme" após 15 min sem uso e leva cerca de
  // 1 minuto para acordar. Já cutuca a API ao abrir a tela, enquanto a pessoa digita.
  const acordar = () => fetch(String(window.APP_CONFIG.API_URL).replace(/\/+$/, '') + '/api/health',
    { credentials: 'omit', cache: 'no-store' }).catch(() => {});
  acordar();

  document.getElementById('verSenha').addEventListener('click', (e) => {
    const mostrar = senha.type === 'password';
    senha.type = mostrar ? 'text' : 'password';
    e.currentTarget.textContent = mostrar ? 'Ocultar' : 'Mostrar';
  });

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    aviso.classList.remove('info');
    const email = form.email.value.trim();
    if (!email || !senha.value) {
      aviso.textContent = 'Informe o e-mail e a senha.';
      return;
    }
    botao.disabled = true;
    botao.textContent = 'Entrando…';
    aviso.textContent = '';
    const lento = setTimeout(() => {
      aviso.textContent = 'O servidor está iniciando. Na primeira vez do dia isso pode levar até 1 minuto…';
      aviso.classList.add('info');
    }, 5000);
    try {
      const resposta = await Api.post('/api/auth/login', { email, senha: senha.value });
      Api.salvarSessao(resposta);
      senha.value = '';
      location.replace(resposta.usuario.deve_trocar_senha ? 'index.html#/conta' : 'index.html');
    } catch (e) {
      aviso.classList.remove('info');
      aviso.textContent = e.message;
      senha.value = '';
      senha.focus();
    } finally {
      clearTimeout(lento);
      botao.disabled = false;
      botao.textContent = 'Entrar';
    }
  });
})();
