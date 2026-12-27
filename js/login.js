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
    saiu: 'Você saiu do sistema.',
    'senha-alterada': 'Senha alterada. Entre com a nova senha.'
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

  // empresa com teste vencido ou assinatura vencida: mostra os botões de assinar
  async function mostrarPlanos() {
    const caixa = document.getElementById('planos');
    if (!caixa) return;
    try {
      const p = await Api.get('/api/planos');
      caixa.replaceChildren();
      const links = [['mensal', 'Assinar plano mensal'], ['anual', 'Assinar plano anual']]
        .filter(([chave]) => p[chave]);
      if (!links.length) return;
      for (const [chave, texto] of links) {
        const a = document.createElement('a');
        a.className = 'btn' + (chave === 'anual' ? ' ghost' : '');
        a.href = p[chave];
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = texto;
        caixa.appendChild(a);
      }
      const dica = document.createElement('p');
      dica.className = 'suave pequeno';
      dica.textContent = 'No pagamento, use o mesmo e-mail do login (' + document.getElementById('email').value.trim()
        + '). A liberação é automática em alguns minutos; depois é só entrar de novo.';
      caixa.appendChild(dica);
      caixa.hidden = false;
    } catch (e) { /* sem links: fica só a mensagem */ }
  }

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
      if (e.status === 402) mostrarPlanos();
      senha.value = '';
      senha.focus();
    } finally {
      clearTimeout(lento);
      botao.disabled = false;
      botao.textContent = 'Entrar';
    }
  });
})();
