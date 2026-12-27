'use strict';

(() => {
  const form = document.getElementById('formRedefinir');
  const aviso = document.getElementById('aviso');
  const botao = document.getElementById('btnSalvar');
  const conta = document.getElementById('conta');
  const pedirOutro = document.getElementById('pedirOutro');

  // o código vem depois do "#" do link: essa parte não vai para servidores nem para o histórico de acessos
  const codigo = new URLSearchParams(location.hash.slice(1)).get('codigo') || '';
  // tira o código da barra de endereço (não fica no histórico nem em prints)
  history.replaceState(null, '', location.pathname);

  function linkInvalido(mensagem) {
    form.hidden = true;
    conta.textContent = mensagem;
    conta.classList.add('aviso-login');
    pedirOutro.hidden = false;
  }

  async function conferir() {
    if (!/^[A-Za-z0-9_-]{43}$/.test(codigo)) {
      linkInvalido('Este link está incompleto. Abra de novo o link do e-mail ou peça um novo.');
      return;
    }
    const lento = setTimeout(() => {
      conta.textContent = 'O servidor está iniciando. Isso pode levar até 1 minuto…';
    }, 5000);
    try {
      const r = await Api.post('/api/auth/redefinir-senha/verificar', { codigo });
      conta.textContent = 'Nova senha para a conta ' + r.email + '.';
      form.hidden = false;
      form.elements.senha.focus();
    } catch (e) {
      linkInvalido(e.message);
    } finally {
      clearTimeout(lento);
    }
  }

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const senha = form.elements.senha.value;
    if (senha.length < 8 || !/\d/.test(senha) || !/\p{L}/u.test(senha)) {
      aviso.textContent = 'A senha precisa ter 8 caracteres ou mais, com letras e números.';
      return;
    }
    if (senha !== form.elements.confirmacao.value) {
      aviso.textContent = 'As senhas não conferem.';
      return;
    }
    botao.disabled = true;
    botao.textContent = 'Salvando…';
    aviso.textContent = '';
    try {
      await Api.post('/api/auth/redefinir-senha', { codigo, senha });
      form.reset();
      // todas as sessões foram encerradas: limpa a deste navegador e vai para o login
      Api.sair('senha-alterada');
    } catch (e) {
      aviso.textContent = e.message;
      if (e.status === 400 || e.status === 422) {
        // senha recusada: deixa tentar de novo; link vencido: mostra o botão de pedir outro
        if (/link/i.test(e.message)) linkInvalido(e.message);
      }
    } finally {
      botao.disabled = false;
      botao.textContent = 'Salvar nova senha';
    }
  });

  conferir();
})();
