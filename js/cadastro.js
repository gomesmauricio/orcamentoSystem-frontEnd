'use strict';

(() => {
  const form = document.getElementById('formCadastro');
  const aviso = document.getElementById('aviso');
  const botao = document.getElementById('btnCriar');

  if (Api.sessao()) {
    location.replace('index.html');
    return;
  }

  // acorda a API do plano gratuito enquanto a pessoa preenche
  fetch(String(window.APP_CONFIG.API_URL).replace(/\/+$/, '') + '/api/health',
    { credentials: 'omit', cache: 'no-store' }).catch(() => {});

  const valor = (nome) => form.elements[nome].value.trim();

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    aviso.classList.remove('info');

    const dados = {
      empresa: valor('empresa'),
      cnpj: valor('cnpj') || null,
      telefone: valor('telefone') || null,
      nome: valor('nome'),
      email: valor('email'),
      senha: form.elements.senha.value,
      aceite_termos: form.elements.aceite_termos.checked
    };

    const erro = (() => {
      if (!dados.empresa) return 'Informe o nome da assistência.';
      if (!dados.nome) return 'Informe o seu nome.';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dados.email)) return 'Informe um e-mail válido.';
      if (dados.cnpj && dados.cnpj.replace(/\D/g, '').length !== 14) return 'CNPJ deve ter 14 números (ou deixe em branco).';
      if (dados.senha.length < 8 || !/\d/.test(dados.senha) || !/\p{L}/u.test(dados.senha)) {
        return 'A senha precisa ter 8 caracteres ou mais, com letras e números.';
      }
      if (dados.senha !== form.elements.confirmacao.value) return 'As senhas não conferem.';
      if (!dados.aceite_termos) return 'É preciso aceitar os termos de uso.';
      return null;
    })();
    if (erro) {
      aviso.textContent = erro;
      return;
    }

    botao.disabled = true;
    botao.textContent = 'Criando sua conta…';
    aviso.textContent = '';
    const lento = setTimeout(() => {
      aviso.textContent = 'O servidor está iniciando. Na primeira vez isso pode levar até 1 minuto…';
      aviso.classList.add('info');
    }, 5000);
    try {
      const resposta = await Api.post('/api/auth/cadastro', dados);
      Api.salvarSessao(resposta);
      form.reset();
      location.replace('index.html#/configuracoes');
    } catch (e) {
      aviso.classList.remove('info');
      aviso.textContent = e.message;
    } finally {
      clearTimeout(lento);
      botao.disabled = false;
      botao.textContent = 'Criar conta e começar o teste';
    }
  });
})();
