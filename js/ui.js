'use strict';

/** Funções de apoio para montar telas, formatar valores e abrir janelas. */
const UI = (() => {
  const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  /** Escapa texto antes de colocar em HTML (proteção contra XSS). */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  const num = (v) => {
    const n = parseFloat(String(v ?? '').replace(',', '.'));
    return Number.isFinite(n) ? n : 0;
  };
  const r2 = (v) => Math.round((v + Number.EPSILON) * 100) / 100;

  const moeda = (v) => (v === null || v === undefined || v === '') ? '–' : BRL.format(Number(v));
  const pct = (v) => (v === null || v === undefined) ? '–'
    : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%';

  function paraData(v) {
    if (!v) return null;
    const s = String(v);
    const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + 'T12:00:00') : new Date(s);
    return isNaN(d) ? null : d;
  }
  const data = (v) => paraData(v)?.toLocaleDateString('pt-BR') ?? '–';
  const dataHora = (v) => paraData(v)?.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) ?? '–';
  const mes = (v) => {
    const d = paraData(v);
    return d ? d.toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }).replace('.', '') : '–';
  };
  const hojeIso = () => {
    const d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };

  const STATUS = {
    aberto: 'Em aberto', aprovado: 'Aprovado', recusado: 'Recusado',
    concluido: 'Concluído', cancelado: 'Cancelado'
  };
  const PERFIS = { ADMIN: 'Administrador', TECNICO: 'Técnico', ATENDENTE: 'Atendente' };
  const FORMAS = { pix: 'Pix', dinheiro: 'Dinheiro', debito: 'Cartão de débito', credito: 'Cartão de crédito', misto: 'Misto' };
  const CATEGORIAS = {
    teclado: 'Teclado', bateria: 'Bateria', tela: 'Tela', armazenamento: 'SSD / HD', memoria: 'Memória',
    fonte: 'Fonte', cooler: 'Cooler', carcaca: 'Carcaça', placa: 'Placa', componente: 'Componente', outros: 'Outros'
  };

  const badge = (st) => `<span class="badge st-${esc(st)}">${esc(STATUS[st] || st)}</span>`;
  const STATUS_OS = {
    aberta: 'Aberta', em_analise: 'Em análise', aguardando_aprovacao: 'Aguardando aprovação',
    em_reparo: 'Em reparo', pronta: 'Pronta para retirada', entregue: 'Entregue', cancelada: 'Cancelada'
  };
  const badgeOs = (st) => `<span class="badge os-${esc(st)}">${esc(STATUS_OS[st] || st)}</span>`;

  // ---------------------------------------------------------------- campos

  const input = (nome, valor, attrs = 'type="text"') =>
    `<input name="${nome}" value="${esc(valor ?? '')}" ${attrs}>`;

  const select = (nome, opcoes, valor, attrs = '') =>
    `<select name="${nome}" ${attrs}>${opcoes.map(([v, t]) =>
      `<option value="${esc(v)}"${String(v) === String(valor ?? '') ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;

  const campo = (rotulo, html, classe = '') => `<label class="${classe}">${esc(rotulo)}${html}</label>`;

  const check = (nome, rotulo, marcado) =>
    `<label class="check"><input type="checkbox" name="${nome}"${marcado ? ' checked' : ''}> ${esc(rotulo)}</label>`;

  /** Lê os campos de um formulário. Números vazios viram null. */
  function dadosForm(form) {
    const d = {};
    for (const el of form.elements) {
      if (!el.name || el.disabled) continue;
      if (el.type === 'checkbox') d[el.name] = el.checked;
      else if (el.type === 'radio') { if (el.checked) d[el.name] = el.value; }
      else if (el.type === 'number') d[el.name] = el.value === '' ? null : num(el.value);
      else {
        const v = el.value.trim();
        d[el.name] = v === '' ? null : v;
      }
    }
    return d;
  }

  // ---------------------------------------------------------------- tabelas

  /**
   * colunas: [{ titulo, campo, tipo: 'moeda'|'data'|'dataHora'|'pct'|'status', num: true, render: (linha) => html }]
   * opcoes:  { link: (linha) => '#/...', vazio: 'texto', rodape: html }
   */
  function tabela(colunas, linhas, opcoes = {}) {
    if (!linhas || !linhas.length) {
      return `<p class="vazio">${esc(opcoes.vazio || 'Nenhum registro encontrado.')}</p>`;
    }
    const valor = (c, l) => {
      if (c.render) return c.render(l);
      const v = l[c.campo];
      switch (c.tipo) {
        case 'moeda': return moeda(v);
        case 'data': return data(v);
        case 'dataHora': return dataHora(v);
        case 'pct': return pct(v);
        case 'status': return badge(v);
        case 'mes': return mes(v);
        default: return esc(v ?? '–');
      }
    };
    const ehNum = (c) => c.num || ['moeda', 'pct'].includes(c.tipo);
    return `<div class="tabela-wrap"><table class="tabela">
      <thead><tr>${colunas.map((c) => `<th class="${ehNum(c) ? 'num' : ''}">${esc(c.titulo)}</th>`).join('')}</tr></thead>
      <tbody>${linhas.map((l) => {
        const href = opcoes.link ? opcoes.link(l) : null;
        return `<tr${href ? ` data-href="${esc(href)}"` : ''}>${colunas.map((c) =>
          `<td class="${ehNum(c) ? 'num' : ''}${c.interno ? ' col-interno' : ''}">${valor(c, l)}</td>`).join('')}</tr>`;
      }).join('')}</tbody>
      ${opcoes.rodape || ''}
    </table></div>`;
  }

  /** Baixa uma lista como CSV (abre no Excel com acentos e vírgula decimal). */
  function baixarCSV(nomeArquivo, colunas, linhas) {
    const celula = (v) => {
      if (v === null || v === undefined) return '';
      if (typeof v === 'number') return String(v).replace('.', ',');
      const s = String(v);
      if (/^-?\d+(\.\d+)?$/.test(s)) return s.replace('.', ',');
      return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const conteudo = [colunas.map(([, t]) => celula(t)).join(';')]
      .concat(linhas.map((l) => colunas.map(([k]) => celula(l[k])).join(';')))
      .join('\r\n');
    const blob = new Blob(['\ufeff' + conteudo], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nomeArquivo;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  // ---------------------------------------------------------------- avisos

  function toast(mensagem, tipo = 'ok') {
    let caixa = $('#toasts');
    if (!caixa) {
      caixa = document.createElement('div');
      caixa.id = 'toasts';
      caixa.setAttribute('role', 'status');
      document.body.appendChild(caixa);
    }
    const t = document.createElement('div');
    t.className = 'toast ' + tipo;
    t.textContent = mensagem;
    caixa.appendChild(t);
    setTimeout(() => t.remove(), 4500);
  }

  const erro = (e) => toast(e?.message || 'Erro inesperado.', 'erro');

  // ---------------------------------------------------------------- janelas

  function modal({ titulo, corpo, botoes = '<button type="submit" class="btn">Salvar</button>', classe = '' }) {
    const dlg = document.createElement('dialog');
    dlg.className = 'modal ' + classe;
    dlg.innerHTML = `
      <form method="dialog" class="modal-form" novalidate>
        <header><h2>${esc(titulo)}</h2>
          <button type="button" class="btn-x" data-fechar aria-label="Fechar">✕</button></header>
        <div class="modal-corpo">${corpo}</div>
        <p class="modal-erro" role="alert"></p>
        <footer><button type="button" class="btn ghost" data-fechar>Cancelar</button>${botoes}</footer>
      </form>`;
    document.body.appendChild(dlg);
    let fechado = false;
    const fechar = () => {
      if (fechado) return;
      fechado = true;
      if (dlg.open) dlg.close();
      dlg.remove();
    };
    $$('[data-fechar]', dlg).forEach((b) => b.addEventListener('click', fechar));
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); fechar(); });
    dlg.showModal();
    const form = $('form', dlg);
    const primeiro = $('.modal-corpo input:not([type=hidden]), .modal-corpo select, .modal-corpo textarea', dlg);
    if (primeiro) primeiro.focus();
    return {
      dlg, form, fechar,
      mostrarErro: (m) => { $('.modal-erro', dlg).textContent = m || ''; }
    };
  }

  /** Janela com formulário; aoSalvar(dados, janela) pode ser async. Retornar false mantém aberta. */
  function formulario(opcoes, aoSalvar) {
    const m = modal(opcoes);
    m.form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      m.mostrarErro('');
      const botao = $('button[type=submit]', m.form);
      if (botao) botao.disabled = true;
      try {
        const r = await aoSalvar(dadosForm(m.form), m);
        if (r !== false) m.fechar();
      } catch (e) {
        m.mostrarErro(e.message);
      } finally {
        if (botao) botao.disabled = false;
      }
    });
    return m;
  }

  function confirmar(mensagem, textoBotao = 'Confirmar') {
    return new Promise((resolver) => {
      let respondeu = false;
      const m = modal({
        titulo: 'Confirmação',
        corpo: `<p>${esc(mensagem)}</p>`,
        botoes: `<button type="submit" class="btn perigo">${esc(textoBotao)}</button>`
      });
      m.form.addEventListener('submit', (e) => {
        e.preventDefault();
        respondeu = true;
        m.fechar();
        resolver(true);
      });
      m.dlg.addEventListener('close', () => { if (!respondeu) resolver(false); });
      $$('[data-fechar]', m.dlg).forEach((b) => b.addEventListener('click', () => { if (!respondeu) resolver(false); }));
    });
  }

  // ---------------------------------------------------------------- cálculo

  /**
   * Mesma regra da API (o valor oficial é sempre o que a API devolve):
   *   preço da peça = custo x (1 + markup%)
   *   total         = peças + mão de obra (+ arredondamento para múltiplo de 5)
   *   à vista       = total x (1 - desconto%)
   *   cartão        = total / (1 - taxa%)
   */
  function calcular({ itens, markup, maoDeObra, taxa, desconto, arredondar }) {
    const m = Math.max(0, num(markup)) / 100;
    const mo = Math.max(0, num(maoDeObra));
    const tx = Math.min(Math.max(0, num(taxa)), 99) / 100;
    const ds = Math.min(Math.max(0, num(desconto)), 100) / 100;
    let custoPecas = 0;
    let precoPecas = 0;
    const linhas = itens.map((it) => {
      const qtd = Math.max(0, num(it.quantidade));
      const custo = Math.max(0, num(it.custo_unitario));
      // preco_fixo: preço ao cliente já conhecido (tela do técnico, que não vê o custo)
      const precoUnit = it.preco_fixo != null && it.preco_fixo !== '' ? r2(Math.max(0, num(it.preco_fixo))) : r2(custo * (1 + m));
      const subtotal = r2(precoUnit * qtd);
      custoPecas += custo * qtd;
      precoPecas += subtotal;
      return { ...it, preco_unitario: precoUnit, subtotal };
    });
    custoPecas = r2(custoPecas);
    precoPecas = r2(precoPecas);
    let total = r2(precoPecas + mo);
    let ajuste = 0;
    if (arredondar && total > 0) {
      const arred = Math.ceil(total / 5 - 1e-9) * 5;
      ajuste = r2(arred - total);
      total = arred;
    }
    return {
      linhas, custoPecas, precoPecas, ajuste, total,
      maoDeObraCliente: r2(mo + ajuste),
      aVista: r2(total * (1 - ds)),
      cartao: r2(tx > 0 ? total / (1 - tx) : total),
      lucroPecas: r2(precoPecas - custoPecas),
      lucroTotal: r2(total - custoPecas),
      margemPecas: precoPecas > 0 ? (precoPecas - custoPecas) / precoPecas : 0,
      taxa: tx, desconto: ds, markup: m
    };
  }

  /** Senha aleatória com letras e números (para senhas temporárias). */
  function gerarSenha(tamanho = 10) {
    const letras = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
    const digitos = '23456789';
    const todos = letras + digitos;
    const aleatorio = new Uint32Array(tamanho);
    crypto.getRandomValues(aleatorio);
    let s = Array.from(aleatorio, (n) => todos[n % todos.length]).join('');
    s = letras[aleatorio[0] % letras.length] + digitos[aleatorio[1] % digitos.length] + s.slice(2);
    return s;
  }

  async function copiar(texto) {
    try {
      await navigator.clipboard.writeText(texto);
      return true;
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = texto;
      ta.setAttribute('readonly', '');
      ta.className = 'oculto-copia';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
      ta.remove();
      return ok;
    }
  }

  const debounce = (fn, ms = 300) => {
    let t;
    return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  };

  return {
    $, $$, esc, num, r2, moeda, pct, data, dataHora, mes, hojeIso,
    STATUS, PERFIS, FORMAS, CATEGORIAS, badge, STATUS_OS, badgeOs,
    input, select, campo, check, dadosForm, tabela, baixarCSV,
    toast, erro, modal, formulario, confirmar,
    calcular, gerarSenha, copiar, debounce
  };
})();
