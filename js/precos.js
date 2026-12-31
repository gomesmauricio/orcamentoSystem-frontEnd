'use strict';

/**
 * Preços dos planos, mostrados na página de planos e na tela Assinatura.
 * Se mudar o preço na Kiwify, mude aqui também. Os links de pagamento vêm da API
 * (variáveis KIWIFY_LINK_MENSAL e KIWIFY_LINK_ANUAL no Render).
 */
window.PRECOS = Object.freeze({
  mensal: 49.90,
  anual: 499.00,
  diasTeste: 14
});
