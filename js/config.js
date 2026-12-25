// Endereço da API Java (sem barra no final).
// No seu computador usa a API local; publicado (Vercel), usa a API no Render.
// Depois de criar o serviço no Render, troque API_PRODUCAO pelo endereço que ele mostrar.
(() => {
  const API_LOCAL = 'http://localhost:8080';
  const API_PRODUCAO = 'https://orcamento-api-yjlz.onrender.com';

  const local = ['localhost', '127.0.0.1', ''].includes(location.hostname);
  window.APP_CONFIG = {
    API_URL: local ? API_LOCAL : API_PRODUCAO
  };
})();
