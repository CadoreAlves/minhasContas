import { NOME } from './config.js';
import { criarBanco, demonstracao } from './banco.js';
import { icone } from './icones.js';
import * as C from './calculo.js';

// ---------- Estado ----------
const hoje = () => new Date();
const $ = s => document.querySelector(s);
const app = $('#app'), janela = $('#janela');
let banco, D, usuario, filtro = 'Todas', mesAnalisado = '', mesAberto = C.mesDe(hoje()), anoAberto;
const tela = () => ['mes', 'ano', 'ajustes'].find(t => location.hash === '#' + t) || 'inicio';

// ---------- Textos ----------
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const R = v => `<span class="num">${moeda.format(v).replace(/\s/g, ' ')}</span>`;
const cheio = v => moeda.format(Math.round(v)).replace(/,00$/, '').replace(/\s/g, ' ');
const campoValor = v => v == null ? '' : v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = p => `${Math.abs(p * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
const dataDe = ym => new Date(+ym.slice(0, 4), +ym.slice(5) - 1, 1);
const nomeMes = (ym, f = { month: 'long', year: 'numeric' }) => dataDe(ym).toLocaleDateString('pt-BR', f).replace('.', '');
const quando = iso => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ' às');
const sinal = (dif, texto) => dif === 0 ? '<span class="suave">sem mudança</span>'
  : `<span class="num ${dif > 0 ? 'subiu' : 'desceu'}">${icone(dif > 0 ? 'up' : 'down')}<span class="so-leitor">${dif > 0 ? 'subiu' : 'desceu'} </span> ${texto}</span>`;
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const CORES = { Fixa: 'tag-neutra', Recorrente: 'arco-tag-checked arco-tag-arcoblue', Novidade: 'arco-tag-checked arco-tag-gold', 'Não veio': 'tag-neutra' };
const etiqueta = t => `<span class="arco-tag ${CORES[t] || 'tag-neutra'}">${t}</span>`;
const novoId = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// ---------- Telas ----------
const menu = [['inicio', 'home', 'Início'], ['mes', 'calendar', 'Mês'], ['ano', 'apps', 'Ano'], ['ajustes', 'settings', 'Ajustes']];

function desenhar() {
  if (!usuario) return desenharEntrada();
  if (!D) { document.body.classList.remove('logado'); app.innerHTML = '<p class="abrindo">Abrindo suas contas...</p>'; return; }
  document.body.classList.add('logado');
  const t = tela();
  const proxima = document.createElement('div');
  proxima.innerHTML = `
    <nav class="nav" aria-label="Principal">
      <div class="marca"><img src="icone.svg" alt="">${esc(NOME)}</div>
      <ul>${menu.map(([id, i, n]) => `<li><a href="#${id}" ${t === id ? 'aria-current="page"' : ''}>${icone(i)}${n}</a></li>`).join('')}</ul>
    </nav>
    <main class="conteudo" data-k="${t}">${{ inicio, mes, ano, ajustes }[t]()}</main>`;
  atualizarFilhos(app, proxima);
  if (t === 'inicio') desenharGrafico();
}

function desenharEntrada() {
  document.body.classList.remove('logado');
  app.innerHTML = `<main class="entrada"><img src="icone.svg" alt=""><h1>${esc(NOME)}</h1>
    <p>Entre com a sua conta Google para ver e organizar suas contas do mês.</p>
    <button class="arco-btn arco-btn-primary" data-acao="entrar">${icone('google')} Entrar com Google</button></main>`;
}

const avisoDemo = () => demonstracao ? `<div class="arco-alert">${icone('warning')}<span>Demonstração com dados fictícios, salvos só neste navegador. Para usar os seus, siga o README ou importe um backup em Ajustes.</span></div>` : '';

function inicio() {
  const ref = mesAnalisado && C.salvos(D).includes(mesAnalisado) ? mesAnalisado : C.mesReferencia(D, hoje());
  if (!ref) return vazio('Ainda não há contas por aqui. Cadastre a primeira ou importe um backup em Ajustes.', true);
  const r = C.resumo(D, ref), atual = C.resumo(D, C.mesDe(hoje())), lista = C.comparacao(D, ref), m = C.porMetodo(D, ref);
  const so = nomeMes(ref, { month: 'long' }), ant = nomeMes(C.somaMes(ref, -1), { month: 'long' });
  const alta = lista.filter(x => x.dif > 0)[0], queda = lista.filter(x => x.dif < 0)[0];
  const titulo = !r.antes ? `${so} somou ${moeda.format(r.total)}` : r.semValor ? `${so} ainda tem ${plural(r.semValor, 'conta', 'contas')} sem valor`
    : r.dif === 0 ? `${so} ficou igual a ${ant}` : `${so} ficou ${moeda.format(Math.abs(r.dif))} ${r.dif > 0 ? 'acima' : 'abaixo'} de ${ant}`;
  const sub = r.antes && !r.semValor ? [queda && `Maior queda: ${esc(queda.nome)}, ${R(-queda.dif)} a menos.`, alta && `Maior alta: ${esc(alta.nome)}, ${R(alta.dif)} a mais.`].filter(Boolean).join(' ') : '';
  const passa = { Todas: () => true, Variáveis: x => !C.ehFixa(D, x.nome), Fixas: x => x.tipo === 'Fixa', Novidades: x => x.tipo === 'Novidade' || x.tipo === 'Não veio' };
  const visiveis = lista.filter(passa[filtro]);
  return `${avisoDemo()}
  <div class="topo"><div><h1 class="maiuscula">${titulo}</h1>${sub ? `<p>${sub}</p>` : ''}</div>
    <label><span class="so-leitor">Mês analisado</span><select class="campo" id="sel-mes" data-muda="mes-analisado">
      <option value="">Último mês encerrado</option>${C.salvos(D).slice().reverse().map(x => `<option value="${x}" ${x === mesAnalisado ? 'selected' : ''}>${nomeMes(x)}</option>`).join('')}</select></label></div>
  <section class="numeros" aria-label="Resumo">
    ${numero(`Total de ${nomeMes(ref)}`, R(r.total), r.pct == null ? '' : sinal(r.dif, `${pct(r.pct)} em relação a ${ant}`), 'largo')}
    ${numero('Variáveis', R(r.variaveis), r.total ? `${pct(r.variaveis / r.total)} do mês` : '')}
    ${numero('Fixas', R(r.fixas), r.total ? `${pct(r.fixas / r.total)} do mês` : '')}
    ${numero(`A pagar em ${nomeMes(atual.ym, { month: 'long' })}`, R(atual.falta), atual.contas ? (atual.abertas ? `${plural(atual.abertas, 'conta em aberto', 'contas em aberto')}` : 'Tudo pago') : 'Sem contas', 'largo')}
  </section>
  <section class="cartao dois"><div class="cartao-topo"><h2>Gasto por mês</h2>
    <div class="legenda"><span><i style="background:rgb(var(--variaveis))"></i>Variáveis</span><span><i style="background:rgb(var(--fixas))"></i>Fixas</span></div></div>
    <svg class="grafico" id="grafico" data-ref="${ref}" role="group" aria-label="Gasto por mês, fixas e variáveis"></svg></section>
  <section class="cartao um"><h2>Por forma de pagamento</h2><ul class="barras">${m.lista.map(x => `<li><div><span>${esc(x.metodo)}</span>${R(x.valor)}</div>
    <div class="trilho"><i style="width:${m.total ? x.valor / m.total * 100 : 0}%"></i></div></li>`).join('')}</ul></section>
  <section class="cartao"><div class="cartao-topo"><h2>O que mudou em cada conta</h2>
    <div class="filtro" role="group" aria-label="Filtrar contas">${Object.keys(passa).map(f => `<button data-acao="filtro" data-v="${f}" data-foco="f-${f}" aria-pressed="${f === filtro}">${f}</button>`).join('')}</div></div>
    ${visiveis.length ? `<ul class="mudancas">${visiveis.map(x => `<li>
      <span class="nome">${esc(x.nome)} ${etiqueta(x.tipo)}</span><span class="valor">${R(x.atual)}</span>
      <span class="antes suave">${r.antes ? `antes ${R(x.antes)}` : ''}</span><span class="dif">${!r.antes ? '' : x.dif === 0 ? '<span class="suave">sem mudança</span>' : sinal(x.dif, `${moeda.format(Math.abs(x.dif))}${x.pct != null && x.atual ? ` (${pct(x.pct)})` : ''}`)}</span></li>`).join('')}</ul>`
    : '<p class="vazio">Nenhuma conta neste filtro.</p>'}</section>`;
}
const numero = (t, v, extra, classe = '') => `<div class="${classe}"><div class="arco-statistic-title">${t}</div><div class="arco-statistic-value">${v}</div><div class="extra">${extra}</div></div>`;
const vazio = (texto, acoes) => `${avisoDemo()}<section class="cartao vazio"><p>${texto}</p>${acoes ? '<a class="arco-btn arco-btn-primary" href="#mes">Cadastrar contas</a>' : ''}</section>`;

function mes() {
  const ym = mesAberto, contas = C.contasDo(D, ym), r = C.resumo(D, ym), agora = C.mesDe(hoje());
  const nota = !contas.length ? '' : r.semValor ? `Faltam ${plural(r.semValor, 'valor', 'valores')} para comparar` : r.dif == null ? 'Sem mês anterior'
    : sinal(r.dif, `${moeda.format(Math.abs(r.dif))} (${pct(r.pct)}) que ${nomeMes(C.somaMes(ym, -1), { month: 'long' })}`);
  return `${avisoDemo()}
  <div class="topo"><div class="troca-mes">
    <button class="redondo" data-acao="mes" data-v="-1" data-foco="m-ant" aria-label="Mês anterior">${icone('left')}</button>
    <h1 aria-live="polite">${nomeMes(ym)}</h1>
    <button class="redondo" data-acao="mes" data-v="1" data-foco="m-prox" aria-label="Próximo mês">${icone('right')}</button></div>
    ${ym !== agora ? '<button class="arco-btn arco-btn-secondary" data-acao="hoje">Ir para o mês atual</button>' : ''}</div>
  <section class="numeros" aria-label="Resumo do mês">
    ${numero('Total devido', R(r.total), nota, 'largo')}
    ${numero('Pago', R(r.pago), r.total ? `${Math.round(r.pago / r.total * 100)}% do total` : '')}
    ${numero('Falta pagar', R(r.falta), plural(r.abertas, 'em aberto', 'em aberto'))}
    <div class="largo"><div class="arco-statistic-title">Andamento</div><div class="trilho pago" style="margin-top:12px"><i style="width:${r.total ? r.pago / r.total * 100 : 0}%"></i></div>
      <div class="extra" style="margin-top:6px">${contas.filter(c => c.pago).length} de ${plural(contas.length, 'conta paga', 'contas pagas')}</div></div>
  </section>
  <section class="cartao contas">
    ${contas.length ? contas.map(c => linhaConta(c, ym, agora)).join('') : '<p class="vazio">Nenhuma conta neste mês. Adicione a primeira abaixo.</p>'}
    <form class="nova-conta" data-envia="nova-conta">
      <input class="campo" name="nome" data-foco="nova-nome" placeholder="Nova conta" aria-label="Nome da nova conta" maxlength="80" autocomplete="off" required>
      <input class="campo valor-campo" name="valor" data-foco="nova-valor" inputmode="decimal" placeholder="Valor" aria-label="Valor da nova conta" autocomplete="off">
      <button class="arco-btn arco-btn-secondary">${icone('plus')} Adicionar</button></form>
  </section>`;
}

function linhaConta(c, ym, agora) {
  const tipo = C.tipoDa(D, ym, c.nome), atrasada = !c.pago && c.valor > 0 && ym < agora;
  const info = c.pago ? [c.metodo || 'Forma não registrada', c.pagoEm && quando(c.pagoEm)].filter(Boolean).map(esc).join(' · ') : c.valor === 0 ? 'Não veio neste mês' : atrasada ? 'Em atraso' : '';
  return `<div data-k="${ym}-${esc(c.id)}" class="conta ${c.pago ? 'paga' : ''} ${atrasada ? 'atrasada' : ''}">
    <button class="marcar" role="checkbox" aria-checked="${c.pago}" aria-label="${esc(c.nome)} paga" data-acao="marcar" data-id="${esc(c.id)}" data-foco="p-${esc(c.id)}"><i>${icone('check')}</i></button>
    <div><div class="nome">${esc(c.nome)} ${etiqueta(tipo)}</div>${info ? `<div class="quando">${info}</div>` : ''}</div>
    <input class="campo valor-campo ${c.valor == null ? 'falta' : ''}" inputmode="decimal" autocomplete="off" placeholder="Valor" value="${campoValor(c.valor)}" aria-label="Valor de ${esc(c.nome)}" data-muda="valor" data-id="${esc(c.id)}" data-foco="v-${esc(c.id)}">
    <button class="redondo" data-acao="editar" data-id="${esc(c.id)}" data-foco="e-${esc(c.id)}" aria-label="Editar ${esc(c.nome)}">${icone('edit')}</button></div>`;
}

function ano() {
  const agora = C.mesDe(hoje());
  anoAberto ||= +(C.mesReferencia(D, hoje()) || agora).slice(0, 4);
  const lista = Array.from({ length: 12 }, (_, i) => `${anoAberto}-${String(i + 1).padStart(2, '0')}`).filter(m => C.contasDo(D, m).length), rs = lista.map(m => C.resumo(D, m));
  const reais = rs.filter(r => !r.previsto), total = C.r2(reais.reduce((t, r) => t + r.total, 0));
  const maior = reais.slice().sort((a, b) => b.total - a.total)[0];
  const nomes = new Map();
  lista.forEach(m => C.contasDo(D, m).forEach(c => { if (!nomes.has(C.chave(c.nome))) nomes.set(C.chave(c.nome), c.nome); }));
  const celula = (k, m, prev) => {
    const cs = C.contasDo(D, m).filter(c => C.chave(c.nome) === k), v = cs.some(c => c.valor != null) ? C.r2(cs.reduce((t, c) => t + (c.valor || 0), 0)) : null;
    return `<td class="num ${prev ? 'previsto' : ''}">${v == null ? '–' : campoValor(v)}</td>`;
  };
  return `${avisoDemo()}
  <div class="topo"><div class="troca-mes">
    <button class="redondo" data-acao="ano" data-v="-1" data-foco="a-ant" aria-label="Ano anterior">${icone('left')}</button><h1 style="min-width:90px">${anoAberto}</h1>
    <button class="redondo" data-acao="ano" data-v="1" data-foco="a-prox" aria-label="Próximo ano">${icone('right')}</button></div></div>
  <section class="numeros" aria-label="Resumo do ano">
    ${numero(`Total em ${anoAberto}`, R(total), reais.length ? plural(reais.length, 'mês registrado', 'meses registrados') : 'Nenhum mês registrado', 'largo')}
    ${numero('Média por mês', R(reais.length ? total / reais.length : 0), '')}
    ${numero('Mês mais caro', maior ? R(maior.total) : '–', maior ? nomeMes(maior.ym, { month: 'long' }) : '')}
    ${numero('Falta pagar', R(C.r2(reais.reduce((t, r) => t + r.falta, 0))), '', 'largo')}
  </section>
  ${rs.length ? '' : `<section class="cartao vazio"><p>Nenhuma conta registrada em ${anoAberto}.</p></section>`}
  <section class="meses" aria-label="Meses">${rs.map(r => {
    const st = !r.contas ? '' : r.previsto ? 'Previsto' : C.encerrado(D, r.ym, hoje()) && !r.falta ? 'Pago' : 'Em aberto';
    return `<a href="#mes" data-acao="abrir-mes" data-v="${r.ym}" class="${r.ym === agora ? 'agora' : ''}">
      <span class="linha"><span class="maiuscula" style="display:inline-block">${nomeMes(r.ym, { month: 'long' })}</span>${st ? `<span class="arco-tag ${st === 'Pago' ? 'arco-tag-checked arco-tag-green' : st === 'Em aberto' ? 'arco-tag-checked arco-tag-arcoblue' : 'tag-neutra'}">${st}</span>` : ''}</span>
      <strong>${r.contas ? R(r.total) : '–'}</strong><small class="suave">${r.dif != null ? sinal(r.dif, pct(r.pct)) : r.previsto && r.contas ? 'só as fixas' : ''}</small>
      <div class="trilho pago"><i style="width:${r.total ? r.pago / r.total * 100 : 0}%"></i></div></a>`;
  }).join('')}</section>
  ${nomes.size ? `<section class="cartao"><h2 style="margin-bottom:12px">Conta a conta</h2><div class="rolagem" tabindex="0" role="region" aria-label="Tabela do ano"><table class="matriz">
    <thead><tr><th scope="col">Conta</th>${lista.map(m => `<th scope="col">${nomeMes(m, { month: 'short' })}</th>`).join('')}</tr></thead>
    <tbody>${[...nomes].map(([k, n]) => `<tr><th scope="row">${esc(n)}</th>${lista.map((m, i) => celula(k, m, rs[i].previsto)).join('')}</tr>`).join('')}</tbody>
    <tfoot><tr><th scope="row">Total</th>${rs.map(r => `<td class="num ${r.previsto ? 'previsto' : ''}">${r.contas ? campoValor(r.total) : '–'}</td>`).join('')}</tr></tfoot></table></div></section>` : ''}`;
}

function ajustes() {
  const a = D.ajustes, tema = lerTema();
  return `${avisoDemo()}<div class="topo"><div><h1>Ajustes</h1></div></div>
  <section class="cartao dois"><h2>Contas fixas</h2><p class="ajuda">Entram sozinhas, já com o valor, em todo mês novo. Mudar o valor aqui atualiza só o que ainda não foi pago, deste mês em diante.</p>
    ${a.fixas.map((f, i) => `<div class="linha-fixa"><input class="campo" value="${esc(f.nome)}" data-muda="fixa-nome" data-id="${i}" data-foco="fn${i}" maxlength="80" aria-label="Nome da conta fixa">
      <input class="campo valor-campo" inputmode="decimal" value="${campoValor(f.valor)}" data-muda="fixa-valor" data-id="${i}" data-foco="fv${i}" placeholder="Valor" aria-label="Valor de ${esc(f.nome)}">
      <button class="redondo" data-acao="tirar-fixa" data-id="${i}" aria-label="Remover ${esc(f.nome)} das fixas">${icone('delete')}</button></div>`).join('')}
    <form class="linha-fixa" data-envia="nova-fixa"><input class="campo" name="nome" data-foco="nfn" placeholder="Nova conta fixa" aria-label="Nome da nova conta fixa" maxlength="80" autocomplete="off" required><input class="campo valor-campo" name="valor" data-foco="nfv" inputmode="decimal" placeholder="Valor" aria-label="Valor da nova conta fixa" autocomplete="off"><button class="redondo" aria-label="Adicionar conta fixa">${icone('plus')}</button></form></section>
  <section class="cartao um"><h2>Formas de pagamento</h2><p class="ajuda">Aparecem quando você marca uma conta como paga.</p>
    ${a.metodos.map((m, i) => `<div class="linha-metodo"><input class="campo" value="${esc(m)}" data-muda="metodo" data-id="${i}" data-foco="mt${i}" maxlength="40" aria-label="Forma de pagamento"><button class="redondo" data-acao="tirar-metodo" data-id="${i}" aria-label="Remover ${esc(m)}">${icone('delete')}</button></div>`).join('')}
    <form class="linha-metodo" data-envia="novo-metodo"><input class="campo" name="nome" data-foco="nmt" placeholder="Nova forma" aria-label="Nova forma de pagamento" maxlength="40" autocomplete="off" required><button class="redondo" aria-label="Adicionar forma de pagamento">${icone('plus')}</button></form></section>
  <section class="cartao metade"><h2>Aparência</h2><div class="filtro" role="group" aria-label="Tema" style="margin-top:12px">${[['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']].map(([v, n]) => `<button data-acao="tema" data-v="${v}" data-foco="t-${v}" aria-pressed="${tema === v}">${n}</button>`).join('')}</div></section>
  <section class="cartao ${demonstracao ? 'dois' : 'metade'}"><h2>Backup</h2><p class="ajuda">O arquivo tem todos os seus valores. Guarde fora do repositório do site.</p>
    <div class="botoes"><button class="arco-btn arco-btn-secondary" data-acao="exportar">${icone('download')} Exportar</button><button class="arco-btn arco-btn-secondary" data-acao="importar">${icone('upload')} Importar</button>
    ${demonstracao ? '<button class="arco-btn arco-btn-secondary" data-acao="recomecar">Voltar aos dados fictícios</button>' : ''}</div><input type="file" id="arquivo" accept="application/json,.json" hidden></section>
  ${demonstracao ? '' : `<section class="cartao metade"><h2>Conta</h2><p class="ajuda">${esc(usuario.email)}</p><button class="arco-btn arco-btn-secondary" data-acao="sair">${icone('exit')} Sair deste aparelho</button></section>`}`;
}

// ---------- Gráfico ----------
function desenharGrafico() {
  const svg = $('#grafico');
  if (!svg) return;
  const W = svg.getBoundingClientRect().width, H = 220, base = H - 26, topo = 26, ref = svg.dataset.ref, n = W < 420 ? 6 : 12;
  if (W < 50) return; // ainda sem layout; o observador chama de novo
  const primeiro = C.salvos(D)[0];
  const ms = Array.from({ length: n }, (_, i) => C.somaMes(ref, i - n + 1)).filter(m => m >= primeiro);
  const rs = ms.map(m => C.resumo(D, m)), max = Math.max(...rs.map(r => r.total), 1);
  const passo = W / Math.max(ms.length, 4), largura = Math.min(40, passo * .5), y = v => base - v / max * (base - topo);
  const col = (x, y0, h, cor, arredonda) => h <= 0 ? '' : arredonda
    ? `<path class="coluna" fill="rgb(var(--${cor}))" d="M${x},${y0 + h}V${y0 + Math.min(4, h)}q0,-${Math.min(4, h)} ${Math.min(4, h)},-${Math.min(4, h)}h${largura - 2 * Math.min(4, h)}q${Math.min(4, h)},0 ${Math.min(4, h)},${Math.min(4, h)}V${y0 + h}Z"/>`
    : `<rect class="coluna" fill="rgb(var(--${cor}))" x="${x}" y="${y0}" width="${largura}" height="${h}"/>`;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = `<line class="grade" x1="0" x2="${W}" y1="${base + .5}" y2="${base + .5}"/>` + rs.map((r, i) => {
    const cx = passo * (i + .5), x = cx - largura / 2, hf = base - y(r.fixas), yt = y(r.total), hv = base - hf - yt - (r.fixas && r.variaveis ? 2 : 0);
    return `<a href="#mes" data-acao="abrir-mes" data-v="${r.ym}" data-dica="${i}" aria-label="${nomeMes(r.ym)}: ${moeda.format(r.total)}, sendo ${moeda.format(r.variaveis)} variáveis e ${moeda.format(r.fixas)} fixas">
      <rect class="alvo" x="${cx - passo / 2 + 1}" y="1" width="${passo - 2}" height="${H - 2}"/>
      ${col(x, base - hf, hf, 'fixas', !r.variaveis)}${col(x, yt, hv, 'variaveis', true)}
      <text class="total" x="${cx}" y="${yt - 8}" text-anchor="middle">${passo < 64 ? (r.total / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : cheio(r.total)}</text>
      <text x="${cx}" y="${H - 8}" text-anchor="middle">${nomeMes(r.ym, { month: 'short' })}${i === 0 || r.ym.endsWith('-01') ? '/' + r.ym.slice(2, 4) : ''}</text></a>`;
  }).join('');
  svg.onpointermove = e => {
    const a = e.target.closest('[data-dica]');
    if (!a || e.pointerType === 'touch') return tirarDica();
    const r = rs[a.dataset.dica], dica = $('.dica') || document.body.appendChild(Object.assign(document.createElement('div'), { className: 'dica' }));
    dica.innerHTML = `<b class="maiuscula">${nomeMes(r.ym)}</b>Variáveis ${R(r.variaveis)}<br>Fixas ${R(r.fixas)}`;
    dica.style.left = Math.min(innerWidth - 100, Math.max(100, e.clientX)) + 'px'; dica.style.top = e.clientY + 'px';
  };
  svg.onpointerleave = tirarDica;
}
const tirarDica = () => $('.dica')?.remove();
let larguraAntes = 0;
const observador = new ResizeObserver(() => { if (app.clientWidth !== larguraAntes) { larguraAntes = app.clientWidth; if (usuario && D) desenharGrafico(); } });
observador.observe(app);

// ---------- Atualização da tela: muda só o que é diferente, sem perder foco, clique ou digitação ----------
const enviados = new Set(); // campos de formulário que já foram salvos e podem ser limpos

function atualizar(velho, novo) {
  if (velho.nodeName !== novo.nodeName || velho.dataset?.k !== novo.dataset?.k) return velho.replaceWith(novo);
  if (velho.nodeType === Node.TEXT_NODE) { if (velho.data !== novo.data) velho.data = novo.data; return; }
  if (velho.nodeType !== Node.ELEMENT_NODE) return;
  for (const { name } of [...velho.attributes]) if (!novo.hasAttribute(name)) velho.removeAttribute(name);
  for (const { name, value } of novo.attributes) if (velho.getAttribute(name) !== value) velho.setAttribute(name, value);
  if (velho.nodeName === 'INPUT' && velho.type !== 'file') {
    const formulario = velho.closest('[data-envia]'), salvo = enviados.delete(velho.dataset.foco);
    if (salvo || (!formulario && velho !== document.activeElement)) velho.value = novo.value;
  }
  atualizarFilhos(velho, novo);
}
function atualizarFilhos(velho, novo) {
  const depois = [...novo.childNodes], chaves = new Set(depois.map(n => n.dataset?.k).filter(Boolean));
  [...velho.childNodes].forEach(n => { if (n.dataset?.k && !chaves.has(n.dataset.k)) n.remove(); });
  const antes = [...velho.childNodes];
  depois.forEach((n, i) => antes[i] ? atualizar(antes[i], n) : velho.append(n));
  antes.slice(depois.length).forEach(n => n.remove());
}

// ---------- Gravação ----------
const salvar = p => Promise.resolve(p).catch(e => { console.error(e); avisar(e.code === 'permission-denied' ? 'Esta conta não tem permissão para salvar.' : 'Não foi possível salvar. Tente de novo.', null, true); });
const limpa = ({ id, prevista, ...c }) => c;

/** Altera uma conta. Se o mês era só previsto, ele passa a existir com todas as contas previstas. */
function alterarConta(ym, id, mudanca) {
  const contas = C.contasDo(D, ym), c = contas.find(x => x.id === id);
  const nova = mudanca && limpa({ ...(c || {}), ...mudanca });
  if (contas.some(x => x.prevista)) {
    const todas = Object.fromEntries(contas.map(x => [x.id, limpa(x)]));
    if (nova) todas[id] = nova; else delete todas[id];
    D.meses[ym] = { contas: todas };
    salvar(banco.salvarMes(ym, todas));
  } else gravarConta(ym, id, nova);
  desenhar();
}

// A tela muda na hora e o banco recebe em seguida, para uma edição rápida não usar dados antigos.
function gravarConta(ym, id, conta) {
  const m = D.meses[ym] ||= { contas: {} };
  if (conta) m.contas[id] = conta; else delete m.contas[id];
  return salvar(banco.salvarConta(ym, id, conta));
}
function gravarAjustes(a) { D.ajustes = a; salvar(banco.salvarAjustes(a)); desenhar(); }

function mudarFixas(fixas) {
  const antes = D.ajustes.fixas, agora = C.mesDe(hoje());
  const mudou = fixas.filter(f => antes.some(a => C.chave(a.nome) === C.chave(f.nome) && a.valor !== f.valor));
  const pendentes = C.salvos(D).filter(m => m >= agora).flatMap(m => C.contasDo(D, m).filter(c => !c.pago).map(c => [m, c]));
  // Sem esperar uma gravação para começar a outra: sem internet, elas ficam na fila do aparelho.
  gravarAjustes({ ...D.ajustes, fixas });
  for (const [m, c] of pendentes) {
    const f = mudou.find(x => C.chave(x.nome) === C.chave(c.nome));
    if (f) gravarConta(m, c.id, { ...limpa(c), valor: f.valor });
  }
  desenhar();
}

function avisar(texto, desfazer, ruim) {
  const a = document.createElement('div');
  a.className = 'aviso' + (ruim ? ' ruim' : '');
  a.innerHTML = `${icone(ruim ? 'warning' : 'ok')}<span></span>${desfazer ? '<button>Desfazer</button>' : ''}`;
  a.querySelector('span').textContent = texto;
  a.querySelector('button')?.addEventListener('click', () => { a.remove(); desfazer(); });
  $('#avisos').replaceChildren(a);
  setTimeout(() => a.remove(), ruim ? 8000 : 6000);
}

// ---------- Janelas ----------
function abrir(titulo, corpo) {
  janela.innerHTML = `<header><h2>${titulo}</h2><button class="redondo" data-acao="fechar" aria-label="Fechar">${icone('close')}</button></header><div class="corpo">${corpo}</div>`;
  janela.setAttribute('aria-label', titulo);
  janela.showModal();
}
janela.addEventListener('click', e => { if (e.target === janela) janela.close(); });

function perguntarMetodo(c, ym) {
  abrir('Como você pagou?', `<p><strong>${esc(c.nome)}</strong>${c.valor != null ? ` · ${R(c.valor)}` : ''}</p>
    ${c.valor == null ? '<label>Valor<input class="campo valor-campo" id="pg-valor" inputmode="decimal" placeholder="0,00" autocomplete="off"></label>' : ''}
    <div class="metodos">${D.ajustes.metodos.map(m => `<button data-metodo="${esc(m)}">${esc(m)}</button>`).join('')}</div>`);
  (janela.querySelector('#pg-valor') || janela.querySelector('[data-metodo]'))?.focus();
  janela.querySelectorAll('[data-metodo]').forEach(b => b.onclick = () => {
    const campo = janela.querySelector('#pg-valor'), valor = campo ? C.lerValor(campo.value) : c.valor;
    if (valor == null) { campo.classList.add('erro'); return campo.focus(); }
    janela.close();
    alterarConta(ym, c.id, { pago: true, metodo: b.dataset.metodo, pagoEm: new Date().toISOString(), valor });
    avisar(`${c.nome}: ${b.dataset.metodo}`, () => alterarConta(ym, c.id, limpa(c)));
  });
}

function editarConta(c, ym) {
  const d = c.pagoEm ? new Date(new Date(c.pagoEm) - new Date(c.pagoEm).getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '';
  const metodos = [...new Set([...D.ajustes.metodos, c.metodo].filter(Boolean))];
  abrir('Editar conta', `<form style="display:grid;gap:16px">
    <label>Nome<input class="campo" name="nome" value="${esc(c.nome)}" maxlength="80" required></label>
    <label>Valor<input class="campo valor-campo" style="text-align:left" name="valor" inputmode="decimal" value="${campoValor(c.valor)}" placeholder="Ainda não chegou"></label>
    ${c.pago ? `<label>Forma de pagamento<select class="campo" name="metodo"><option value="">Não registrada</option>${metodos.map(m => `<option ${m === c.metodo ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label>
    <label>Pago em<input class="campo" type="datetime-local" name="quando" value="${d}"></label>` : ''}
    <div class="rodape"><button type="button" class="arco-btn arco-btn-secondary esquerda" id="excluir">${icone('delete')} Excluir</button><button class="arco-btn arco-btn-primary">Salvar</button></div></form>`);
  const f = janela.querySelector('form');
  f.onsubmit = e => {
    e.preventDefault();
    const valor = C.lerValor(f.valor.value), nome = f.nome.value.trim();
    f.valor.classList.toggle('erro', valor === undefined); f.nome.classList.toggle('erro', !nome);
    if (valor === undefined || !nome) return;
    janela.close();
    alterarConta(ym, c.id, { nome, valor, ...(c.pago ? { metodo: f.metodo.value || null, pagoEm: f.quando.value ? new Date(f.quando.value).toISOString() : null } : {}) });
  };
  janela.querySelector('#excluir').onclick = () => {
    janela.close(); alterarConta(ym, c.id, null);
    avisar(`${c.nome} excluída`, () => { gravarConta(ym, c.id, limpa(c)); desenhar(); });
  };
}

function confirmar(titulo, texto, botao, fazer) {
  abrir(titulo, `<p>${texto}</p><div class="rodape"><button class="arco-btn arco-btn-secondary" data-acao="fechar">Cancelar</button><button class="arco-btn arco-btn-primary" id="sim">${botao}</button></div>`);
  janela.querySelector('#sim').onclick = () => { janela.close(); fazer(); };
}

// ---------- Ações ----------
const acoes = {
  entrar: () => banco.entrar().catch(e => { if (!/popup-closed|cancelled/.test(e.code)) avisar(e.code === 'auth/unauthorized-domain' ? 'Adicione este endereço aos domínios autorizados do Firebase.' : 'Não foi possível entrar. Tente de novo.', null, true); }),
  sair: () => confirmar('Sair deste aparelho?', 'A cópia das suas contas guardada neste navegador será apagada. Tudo continua salvo na sua conta.', 'Sair', () => banco.sair().catch(() => avisar('Há mudanças que ainda não foram enviadas. Conecte-se à internet e tente de novo.', null, true))),
  fechar: () => janela.close(),
  filtro: b => { filtro = b.dataset.v; desenhar(); },
  mes: b => { mesAberto = C.somaMes(mesAberto, +b.dataset.v); desenhar(); },
  hoje: () => { mesAberto = C.mesDe(hoje()); desenhar(); },
  ano: b => { anoAberto += +b.dataset.v; desenhar(); },
  'abrir-mes': b => { tirarDica(); mesAberto = b.dataset.v; },
  marcar: b => {
    const ym = mesAberto, c = C.contasDo(D, ym).find(x => x.id === b.dataset.id);
    const campo = app.querySelector(`[data-foco="v-${CSS.escape(c.id)}"]`), lido = C.lerValor(campo.value);
    if (lido !== undefined) c.valor = lido;
    if (!c.pago) return perguntarMetodo(c, ym);
    alterarConta(ym, c.id, { pago: false, metodo: null, pagoEm: null });
    avisar(`${c.nome} voltou para em aberto`, () => alterarConta(ym, c.id, limpa(c)));
  },
  editar: b => editarConta(C.contasDo(D, mesAberto).find(x => x.id === b.dataset.id), mesAberto),
  'tirar-fixa': b => { const antes = D.ajustes, f = antes.fixas[b.dataset.id]; gravarAjustes({ ...antes, fixas: antes.fixas.filter(x => x !== f) }); avisar(`${f.nome} não é mais fixa`, () => gravarAjustes(antes)); },
  'tirar-metodo': b => {
    if (D.ajustes.metodos.length === 1) return avisar('Mantenha pelo menos uma forma de pagamento.', null, true);
    const antes = D.ajustes; gravarAjustes({ ...antes, metodos: antes.metodos.filter((_, i) => i !== +b.dataset.id) }); avisar('Forma de pagamento removida', () => gravarAjustes(antes));
  },
  tema: b => { try { localStorage.setItem('minhas-contas-tema', b.dataset.v); } catch { /* só nesta visita */ } temaEscolhido = b.dataset.v; aplicarTema(); desenhar(); },
  exportar: () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(D, null, 2)], { type: 'application/json' }));
    a.download = `backup-contas-${C.mesDe(hoje())}-${String(hoje().getDate()).padStart(2, '0')}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
  importar: () => $('#arquivo').click(),
  recomecar: () => confirmar('Voltar aos dados fictícios?', 'O que você mudou nesta demonstração será apagado.', 'Voltar', () => banco.recomecar())
};

const mudancas = {
  'mes-analisado': i => { mesAnalisado = i.value; desenhar(); },
  valor: i => {
    const v = C.lerValor(i.value);
    if (v === undefined) { i.classList.add('erro'); return avisar('Digite um valor como 1.234,56.', null, true); }
    alterarConta(mesAberto, i.dataset.id, { valor: v });
  },
  'fixa-nome': i => { if (!i.value.trim()) return desenhar(); gravarAjustes({ ...D.ajustes, fixas: D.ajustes.fixas.map((f, k) => k === +i.dataset.id ? { ...f, nome: i.value.trim() } : f) }); },
  'fixa-valor': i => {
    const v = C.lerValor(i.value);
    if (v === undefined) return i.classList.add('erro');
    mudarFixas(D.ajustes.fixas.map((f, k) => k === +i.dataset.id ? { ...f, valor: v } : f));
  },
  metodo: i => { if (!i.value.trim()) return desenhar(); gravarAjustes({ ...D.ajustes, metodos: D.ajustes.metodos.map((m, k) => k === +i.dataset.id ? i.value.trim() : m) }); }
};

const envios = {
  'nova-conta': f => {
    const valor = C.lerValor(f.valor.value), nome = f.nome.value.trim();
    if (!nome) return;
    if (valor === undefined) return f.valor.classList.add('erro');
    const ordem = Math.max(-1, ...C.contasDo(D, mesAberto).map(c => c.ordem)) + 1;
    enviados.add('nova-nome').add('nova-valor');
    f.nome.focus();
    alterarConta(mesAberto, novoId(), { nome, valor, pago: false, metodo: null, pagoEm: null, ordem });
  },
  'nova-fixa': f => {
    const valor = C.lerValor(f.valor.value), nome = f.nome.value.trim();
    if (valor === undefined) return f.valor.classList.add('erro');
    if (!nome || C.ehFixa(D, nome)) return avisar('Essa conta já é fixa.', null, true);
    enviados.add('nfn').add('nfv'); gravarAjustes({ ...D.ajustes, fixas: [...D.ajustes.fixas, { nome, valor }] });
  },
  'novo-metodo': f => { const m = f.nome.value.trim(); if (!m || D.ajustes.metodos.includes(m)) return; enviados.add('nmt'); gravarAjustes({ ...D.ajustes, metodos: [...D.ajustes.metodos, m] }); }
};

document.addEventListener('click', e => { const b = e.target.closest('[data-acao]'); if (b) acoes[b.dataset.acao](b); });
document.addEventListener('submit', e => { const f = e.target.closest('[data-envia]'); if (f) { e.preventDefault(); envios[f.dataset.envia](f); } });
document.addEventListener('change', async e => {
  if (e.target.id === 'arquivo') {
    const arq = e.target.files[0]; e.target.value = '';
    if (!arq) return;
    try {
      const novo = C.validar(JSON.parse(await arq.text())), ms = Object.keys(novo.meses).sort();
      if (!novo.ajustes.metodos.length) novo.ajustes.metodos = D.ajustes.metodos;
      confirmar('Importar este backup?', `${plural(ms.length, 'mês', 'meses')}${ms.length ? `, de ${nomeMes(ms[0])} a ${nomeMes(ms.at(-1))}` : ''}. Esses meses e os seus ajustes serão substituídos pelos do arquivo.`, 'Importar',
        () => { demonstracao ? trocarDemo(novo) : salvar(banco.importar(novo)); mesAnalisado = ''; avisar('Backup importado'); });
    } catch (err) { avisar(err instanceof SyntaxError ? 'O arquivo não é um backup deste site.' : err.message, null, true); }
    return;
  }
  const i = e.target.closest('[data-muda]'); if (i) mudancas[i.dataset.muda](i);
});
// Na demonstração, importar troca os dados fictícios pelos do arquivo.
const trocarDemo = async novo => { for (const m of Object.keys(D.meses)) await banco.salvarMes(m, {}); await banco.importar(novo); return true; };
// Enter no valor pula para o próximo campo de valor.
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.target.dataset?.muda !== 'valor') return;
  e.preventDefault();
  const campos = [...app.querySelectorAll('[data-muda="valor"]')], prox = campos[campos.indexOf(e.target) + 1];
  if (prox) { prox.focus(); prox.select(); } else e.target.blur();
});
addEventListener('hashchange', () => { tirarDica(); desenhar(); scrollTo(0, 0); });

// ---------- Tema ----------
let temaEscolhido;
function lerTema() { if (!temaEscolhido) { try { temaEscolhido = localStorage.getItem('minhas-contas-tema'); } catch { /* padrão */ } temaEscolhido ||= 'auto'; } return temaEscolhido; }
const escuro = matchMedia('(prefers-color-scheme: dark)');
function aplicarTema() {
  const t = lerTema(), final = t !== 'auto' ? t : document.documentElement.dataset.theme || (escuro.matches ? 'dark' : 'light');
  document.body.toggleAttribute('arco-theme', false);
  if (final === 'dark') document.body.setAttribute('arco-theme', 'dark');
  document.documentElement.style.colorScheme = final;
  $('meta[name=theme-color]').content = final === 'dark' ? '#232324' : '#ffffff';
}
escuro.addEventListener('change', aplicarTema);
new MutationObserver(aplicarTema).observe(document.documentElement, { attributeFilter: ['data-theme'] });
aplicarTema();

// ---------- Início ----------
try {
  banco = await criarBanco();
  banco.iniciar({
    usuario: u => { usuario = u; if (!u) D = null; desenhar(); },
    dados: d => { D = d; desenhar(); },
    erro: e => { console.error(e); avisar(e.code === 'permission-denied' ? 'Esta conta não tem acesso. Entre com outra ou confira as regras do Firestore.' : 'Não foi possível ler o banco.', null, true); }
  });
} catch (e) {
  console.error(e);
  app.innerHTML = '<p class="abrindo">Não foi possível abrir. Confira a internet e a configuração do Firebase.</p>';
}
