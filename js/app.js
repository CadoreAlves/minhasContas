import { NOME } from './config.js';
import { criarBanco, demonstracao } from './banco.js';
import { icone } from './icones.js';
import * as C from './calculo.js';
import * as G from './gastos.js';
import * as T from './tetos.js';
import { DESENHOS, desenho } from './desenhos.js';

// ---------- Estado ----------
const hoje = () => new Date();
const $ = s => document.querySelector(s);
const app = $('#app'), janela = $('#janela');
let banco, D, usuario, filtro = 'Todas', inicioYm = C.mesDe(hoje()), ordemTeto = 'data', mesAberto = C.mesDe(hoje()), anoAberto;
const gasto = { modo: 'mes', ym: null, cat: null, busca: '', mostrar: 30 };
const tetoAberto = () => location.hash.match(/^#teto-([a-z0-9-]+)$/)?.[1];
const movAberto = () => location.hash.match(/^#mov-(entrou|saiu)$/)?.[1];
const tela = () => tetoAberto() ? 'teto' : movAberto() ? 'mov' : ['fixas', 'revisar', 'mes', 'gastos', 'ano', 'ajustes'].find(t => location.hash === '#' + t) || 'inicio';

// ---------- Textos ----------
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const R = v => `<span class="num">${moeda.format(v).replace(/\s/g, ' ')}</span>`;
const cheio = v => moeda.format(Math.round(v)).replace(/,00$/, '').replace(/\s/g, ' ');
const campoValor = v => v == null ? '' : v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = p => `${Math.abs(p * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
const dataDe = ym => new Date(+ym.slice(0, 4), +ym.slice(5) - 1, 1);
const nomeMes = (ym, f = { month: 'long', year: 'numeric' }) => dataDe(ym).toLocaleDateString('pt-BR', f).replace('.', '');
const diaMes = d => `${d.slice(8)}/${d.slice(5, 7)}`;
const quando = iso => iso.length === 10 ? diaMes(iso) : new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ' às');
const sinal = (dif, texto) => dif === 0 ? '<span class="suave">sem mudança</span>'
  : `<span class="num ${dif > 0 ? 'subiu' : 'desceu'}">${icone(dif > 0 ? 'up' : 'down')}<span class="so-leitor">${dif > 0 ? 'subiu' : 'desceu'} </span> ${texto}</span>`;
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const CORES = { Fixa: 'tag-neutra', Recorrente: 'arco-tag-checked arco-tag-arcoblue', Novidade: 'arco-tag-checked arco-tag-gold', 'Não veio': 'tag-neutra' };
const etiqueta = t => `<span class="arco-tag ${CORES[t] || 'tag-neutra'}">${t}</span>`;
const novoId = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// ---------- Telas ----------
const menu = [['inicio', 'home', 'Início'], ['mes', 'calendar', 'Contas'], ['gastos', 'gastos', 'Gastos'], ['ano', 'apps', 'Ano'], ['ajustes', 'settings', 'Ajustes']];

function desenhar() {
  if (!usuario) return desenharEntrada();
  if (D) T.carregarCategorias(D.ajustes.categorias);
  if (!D) { document.body.classList.remove('logado'); app.innerHTML = '<p class="abrindo">Abrindo suas contas...</p>'; return; }
  document.body.classList.add('logado');
  const t = tela();
  const proxima = document.createElement('div');
  proxima.innerHTML = `
    <nav class="nav" aria-label="Principal">
      <div class="marca"><img src="icone.svg" alt="">${esc(NOME)}</div>
      <ul>${menu.map(([id, i, n]) => `<li><a href="#${id}" ${t === id || (['teto', 'mov', 'fixas', 'revisar'].includes(t) && id === 'inicio') ? 'aria-current="page"' : ''}>${icone(i)}${n}</a></li>`).join('')}</ul>
    </nav>
    <main class="conteudo" data-k="${t}${tetoAberto() || movAberto() || ''}">${{ inicio, teto, mov, fixas, revisar, mes, gastos, ano, ajustes }[t]()}</main>`;
  atualizarFilhos(app, proxima);
  if (t === 'ano' || t === 'gastos') desenharGrafico();
  if (t === 'teto') desenharTeto();
}

function desenharEntrada() {
  document.body.classList.remove('logado');
  app.innerHTML = `<main class="entrada"><img src="icone.svg" alt=""><h1>${esc(NOME)}</h1>
    <p>Entre com a sua conta Google para ver e organizar suas contas do mês.</p>
    <button class="arco-btn arco-btn-primary" data-acao="entrar">${icone('google')} Entrar com Google</button></main>`;
}

const avisoDemo = () => demonstracao ? `<div class="arco-alert">${icone('warning')}<span>Demonstração com dados fictícios, salvos só neste navegador. Para usar os seus, siga o README ou importe um arquivo em Ajustes.</span></div>` : '';

// Início: uma frase, o que pede atenção e um número por categoria
const trocaMes = (ym, f) => `<div class="troca-mes pequena">
    <button class="redondo" data-acao="inicio-mes" data-v="-1" data-foco="i-ant" aria-label="Mês anterior">${icone('left')}</button>
    <span class="mes-nome ${f ? '' : 'maiuscula'}" aria-live="polite">${nomeMes(ym, f)}</span>
    <button class="redondo" data-acao="inicio-mes" data-v="1" data-foco="i-prox" aria-label="Próximo mês" ${ym >= C.mesDe(hoje()) ? 'disabled' : ''}>${icone('right')}</button></div>`;
function inicio() {
  const ym = inicioYm, atual = ym === C.mesDe(hoje()), p = T.painel(D, ym, hoje()), nome = nomeMes(ym, { month: 'long' });
  const tetos = p.lista.filter(s => s.teto.ritmo !== 'fixo'), fixas = p.lista.filter(s => s.teto.ritmo === 'fixo'), com = tetos.filter(s => s.teto.valor);
  const resta = C.r2(com.reduce((t, s) => t + s.teto.valor - s.gasto, 0)), faltam = T.faltamFaturas(D, ym, hoje()), rever = atual ? T.paraRevisar(D, hoje()).length : 0;
  const frase = !com.length ? 'Quanto cada área pode gastar?' : resta < 0 ? `${nome} passou ${cheio(-resta)} dos tetos` : atual ? `Ainda cabem ${cheio(resta)} em ${nome}` : `${nome} fechou ${cheio(resta)} abaixo dos tetos`;
  const pior = p.estouradas.slice().sort((a, b) => (b.gasto - b.teto.valor) - (a.gasto - a.teto.valor))[0], fixaAlta = fixas.filter(s => s.estado === 'atencao');
  const pontos = [
    faltam.length && ['data-acao="importar" data-foco="p-imp"', 'upload', `Faltam as compras do cartão desde ${diaMes(faltam.map(x => x[1]).sort()[0])}`, 'Importe a fatura para completar o mês'],
    pior && [`data-ir="teto-${pior.teto.id}" data-acao="ir" data-foco="p-pior"`, 'warning', `${esc(pior.teto.nome)} passou ${cheio(pior.gasto - pior.teto.valor)} do teto`, p.estouradas.length > 1 ? `e mais ${plural(p.estouradas.length - 1, 'categoria passou', 'categorias passaram')}` : 'Veja quando e com o quê'],
    rever && ['data-ir="revisar" data-acao="ir" data-foco="p-rev"', 'gastos', `${plural(rever, 'compra', 'compras')} para revisar`, 'Diga o que foi lazer e o que foi dia a dia'],
    !com.length && ['data-ir="ajustes" data-acao="ir" data-foco="p-aj"', 'settings', 'Defina os tetos', 'Eles aparecem aqui com o que resta'],
    fixaAlta.length && ['data-ir="fixas" data-acao="ir" data-foco="p-fix"', 'warning', `${esc(fixaAlta[0].teto.nome)} veio acima do previsto`, `${cheio(fixaAlta[0].gasto - fixaAlta[0].teto.valor)} a mais`]
  ].filter(Boolean).slice(0, 3);
  const quadro = s => {
    const t = s.teto, sem = T.semDados(D, s, faltam, hoje()), acima = s.estado === 'estourou';
    return `<a class="quadro ${sem ? 'livre' : s.estado}" data-k="q-${t.id}" href="#teto-${t.id}"><span class="teto-icone">${desenho(t.icone)}</span><span class="quadro-nome">${esc(t.nome)}</span>
      <span class="quadro-valor">${sem ? 'sem dados' : !t.valor ? cheio(s.gasto) : acima ? `+${cheio(s.gasto - t.valor)}` : cheio(t.valor - s.gasto)}</span><small>${sem ? 'falta a fatura' : !t.valor ? 'gastos' : acima ? 'acima' : atual ? 'restam' : 'sobraram'}</small></a>`;
  };
  const somaF = C.r2(fixas.reduce((t, s) => t + s.gasto, 0));
  return `${avisoDemo()}
  ${trocaMes(ym)}
  <h1 class="frase maiuscula">${frase}</h1>
  <section class="fluxo" aria-label="Dinheiro do mês"><a href="#mov-entrou"><span>Entrou</span><b>${cheio(p.salario + p.extra)}</b>${icone('right')}</a><a href="#mov-saiu"><span>Saiu</span><b>${cheio(p.saiu)}</b>${icone('right')}</a></section>
  ${pontos.length ? `<section class="cartao pontos" aria-label="Pontos de atenção"><ul>${pontos.map(([attr, i, t, d]) => `<li><button ${attr}><span class="ponto-icone">${icone(i)}</span><span><b>${t}</b><small class="suave">${d}</small></span>${icone('right')}</button></li>`).join('')}</ul></section>` : ''}
  <section class="quadros" aria-label="Categorias">${tetos.map(quadro).join('')}</section>
  <a class="cartao linha-fixas fixa" href="#fixas"><span class="teto-icone">${desenho('casa')}</span><span><b>Contas fixas</b><small class="suave">${plural(fixas.length, 'conta', 'contas')}</small></span><span class="num">${cheio(somaF)}</span>${icone('right')}</a>`;
}
const voltar = '<a class="voltar" href="#inicio">' + icone('left') + ' Início</a>';

// Contas fixas do mês
function fixas() {
  const p = T.painel(D, inicioYm, hoje()), l = p.lista.filter(s => s.teto.ritmo === 'fixo');
  return `${avisoDemo()}<div class="topo junto">${voltar}${trocaMes(inicioYm, { month: 'short', year: 'numeric' })}</div><h1>Contas fixas</h1>
  <section class="tetos">${l.map(cartaoTeto).join('') || '<p class="vazio">Nenhuma conta fixa.</p>'}</section>`;
}

// De onde veio e para onde foi o dinheiro do mês
let movGrupo = '';
function mov() {
  const entrou = movAberto() === 'entrou', ym = inicioYm, itens = G.itensDo(D, [ym]).filter(x => (entrou ? ['renda'] : ['dia', 'contas', 'pontual']).includes(G.grupoCat(x.categoria)));
  const soma = l => C.r2(l.reduce((t, x) => t + x.valor, 0) * (entrou ? 1 : -1)), chaveDe = x => entrou ? x.categoria : x.conta || 'Sem conta', nomeDe = k => entrou ? G.nomeCat(k) : k.startsWith('Cartão') ? k : `Conta ${k}`;
  const grupos = [...new Set(itens.map(chaveDe))].map(k => [k, itens.filter(x => chaveDe(x) === k)]).sort((a, b) => soma(b[1]) - soma(a[1]));
  if (!grupos.some(g => g[0] === movGrupo)) movGrupo = '';
  const lista = itens.filter(x => !movGrupo || chaveDe(x) === movGrupo), faltam = entrou ? [] : T.faltamFaturas(D, ym, hoje());
  const dias = itens.map(x => x.data).sort();
  return `${avisoDemo()}<div class="topo junto">${voltar}${trocaMes(ym, { month: 'short', year: 'numeric' })}</div>
  <section class="cartao"><h1>${entrou ? 'Entrou' : 'Saiu'}</h1><p class="teto-grande"><b>${R(soma(itens))}</b></p>
    <p class="suave">${dias.length ? `Entre ${diaMes(dias[0])} e ${diaMes(dias.at(-1))}.` : 'Nada neste mês.'}${faltam.length ? ` Ainda faltam as compras de ${faltam.map(([c, d]) => `${esc(c)} desde ${diaMes(d)}`).join(' e ')}.` : ''}</p>
    ${grupos.length ? `<ul class="simples grupos-mov">${grupos.map(([k, l]) => `<li><button data-acao="mov-grupo" data-v="${esc(k)}" data-foco="mg-${esc(k)}" aria-pressed="${k === movGrupo}"><span>${esc(nomeDe(k))}<small class="suave">${plural(l.length, 'lançamento', 'lançamentos')}</small></span>${R(soma(l))}</button></li>`).join('')}</ul>` : ''}</section>
  ${lista.length ? `<section class="cartao"><div class="cartao-topo"><h2>${movGrupo ? esc(nomeDe(movGrupo)) : 'Todos'}</h2>${movGrupo ? '<button class="arco-btn arco-btn-secondary" data-acao="mov-grupo" data-v="">Ver todos</button>' : ''}</div><ul class="lancamentos">${lista.map(x => `<li data-k="${esc(x.id)}"><button data-acao="classificar" data-ym="${x.ym}" data-id="${esc(x.id)}" data-foco="m-${esc(x.id)}">
    <span class="num suave">${diaMes(x.data)}</span><span><b>${esc(x.desc)}</b><small class="suave">${esc([semana(x.data), G.nomeCat(x.categoria), x.conta].filter(Boolean).join(' · '))}</small></span><span class="direita"><span class="num">${moeda.format(Math.abs(x.valor))}</span></span></button></li>`).join('')}</ul></section>` : ''}`;
}

// Compras que só a pessoa sabe dizer o que foram
function revisar() {
  const l = T.paraRevisar(D, hoje()), dono = c => T.tetosDe(D).find(t => t.cats.includes(c))?.nome || G.nomeCat(c), comida = x => ['restaurantes', 'delivery'].includes(x.categoria);
  return `${avisoDemo()}<div class="topo junto">${voltar}</div>
  <div><h1>${l.length ? `${plural(l.length, 'compra', 'compras')} para revisar` : 'Tudo revisado'}</h1><p class="suave">${l.length ? 'Compras acima de R$ 50 que o extrato não explica. Em Outra, dá para ensinar o lugar de uma vez.' : 'Volte aqui depois de importar o próximo extrato.'}</p></div>
  ${l.length ? `<ul class="revisao">${l.map(x => `<li class="cartao" data-k="r-${esc(x.id)}"><div class="linha"><span><b>${esc(x.desc)}</b><small class="suave">${semana(x.data, 'long')}, ${diaMes(x.data)}</small></span>${R(-x.valor)}</div>
    <div class="escolhas-rev">${comida(x) ? `<button class="arco-btn arco-btn-secondary" data-acao="rever" data-ym="${x.ym}" data-id="${esc(x.id)}" data-v="lazer">${esc(dono('lazer'))}</button><button class="arco-btn arco-btn-secondary" data-acao="rever" data-ym="${x.ym}" data-id="${esc(x.id)}" data-v="${x.categoria}">${esc(dono(x.categoria))}</button>`
      : `<button class="arco-btn arco-btn-secondary" data-acao="rever" data-ym="${x.ym}" data-id="${esc(x.id)}" data-v="${x.categoria}">Deixar em ${esc(dono(x.categoria))}</button>`}<button class="arco-btn arco-btn-secondary" data-acao="classificar" data-ym="${x.ym}" data-id="${esc(x.id)}">Outra</button></div></li>`).join('')}</ul>` : ''}`;
}

const ESTADO = { estourou: 'Estourou', atencao: 'Atenção', ok: '', livre: '' };
function notaTeto(s) {
  const t = s.teto, atual = s.ym === C.mesDe(hoje());
  if (s.estado === 'livre') return 'sem teto';
  if (s.estado === 'estourou') return `${R(s.gasto - t.valor)} acima`;
  if (s.motivo === 'semana') return `${R(-s.resta)} acima da semana`;
  if (t.ritmo === 'fixo') return s.estado === 'atencao' ? `${R(s.gasto - t.valor)} acima do previsto` : s.gasto ? 'dentro do previsto' : 'nada ainda';
  if (t.ritmo === 'bimestre') return `${atual ? 'restam' : 'sobraram'} ${R(s.resta)} ${+s.ym.slice(5) % 2 ? 'para dois meses' : 'até o fim do mês'}`;
  return `${atual ? 'restam' : 'sobraram'} ${R(s.resta)}${t.ritmo === 'semana' && atual && T.semanaDe(hoje().getDate()) < 4 ? ' até agora' : ''}`;
}
function barraTeto(s) {
  const v = s.teto.valor;
  if (!v) return '';
  const marca = s.teto.ritmo === 'semana' && s.liberado < v ? `<b style="left:${s.liberado / v * 100}%" title="Liberado até esta semana"></b>` : '';
  return `<span class="teto-barra"><i style="width:${Math.max(0, Math.min(100, s.gasto / v * 100))}%"></i>${marca}</span>`;
}
function cartaoTeto(s) {
  const t = s.teto;
  return `<a class="teto ${s.estado} ${t.ritmo === 'fixo' ? 'fixa' : ''}" data-k="${t.id}" href="#teto-${t.id}"><span class="teto-icone">${desenho(t.icone)}</span><span class="teto-nome">${esc(t.nome)}</span>
    <span class="teto-nota">${ESTADO[s.estado] ? `${icone('warning')}<span class="so-leitor">${ESTADO[s.estado]}: </span>` : ''}${notaTeto(s)}</span>
    <span class="teto-valor"><b>${R(s.gasto)}</b></span>${t.valor ? `<span class="teto-de suave">de ${cheio(t.valor)}</span>` : ''}${barraTeto(s)}</a>`;
}

// Página de um teto: quando estourou e quais foram os gastos
function acharTeto() {
  const id = tetoAberto();
  if (id === 'sem-teto') return { id, nome: 'Sem teto', icone: 'recibo', cats: T.painel(D, inicioYm, hoje()).catsFora, valor: null, ritmo: 'mes' };
  return T.completos(D, inicioYm, hoje()).find(t => t.id === id);
}
function teto() {
  const t = acharTeto();
  if (!t) return `<section class="cartao vazio"><p>Este teto não existe mais.</p><a class="arco-btn arco-btn-primary" href="#inicio">Voltar ao início</a></section>`;
  const ym = inicioYm, s = T.situacao(D, t, ym, hoje()), e = s.estouro, n = s.itens.length, h = T.historico(D, t, ym, hoje()), maxH = Math.max(...h.map(x => x.gasto), t.valor || 0, 1);
  const antes = T.mesmaConta(D, ym), mesAntes = nomeMes(C.somaMes(ym, -1), { month: 'long' });
  const comparar = x => {
    if (!(x.id in antes)) return '';
    const dif = C.r2(-x.valor - antes[x.id]);
    return `<small class="compara">${dif === 0 ? `<span class="suave">igual<span class="so-leitor"> a ${mesAntes}</span></span>` : sinal(dif, `${moeda.format(Math.abs(dif))}<span class="so-leitor"> em relação a ${mesAntes}</span>`)}</small>`;
  };
  const item = x => `<li data-k="${esc(x.id)}"><button data-acao="classificar" data-ym="${x.ym}" data-id="${esc(x.id)}" data-foco="t-${esc(x.id)}" class="${e && x.id === e.id ? 'passou-aqui' : ''}">
    <span class="num suave">${diaMes(x.data)}</span><span><b>${esc(x.desc)}</b><small class="suave">${e && x.id === e.id ? '<span class="subiu">Passou do teto aqui</span> · ' : ''}${esc([semana(x.data), G.nomeCat(x.categoria), x.parcela && `parcela ${x.parcela}`].filter(Boolean).join(' · '))}</small></span>
    <span class="direita"><span class="num ${x.valor > 0 ? 'desceu' : ''}">${x.valor > 0 ? '+' : ''}${moeda.format(Math.abs(x.valor))}</span>${comparar(x)}</span></button></li>`;
  const ordenados = ordemTeto === 'data' ? s.itens.slice().reverse() : s.itens.slice().sort((a, b) => a.valor - b.valor);
  return `${avisoDemo()}
  <div class="topo"><a class="voltar" href="#inicio">${icone('left')} Início</a>${t.id === 'sem-teto' || t.auto ? '' : `<button class="arco-btn arco-btn-secondary" data-acao="editar-teto" data-v="${t.id}">${t.ritmo === 'fixo' ? 'Editar conta fixa' : t.valor ? 'Editar teto' : 'Definir teto'}</button>`}</div>
  <section class="cartao teto-topo ${s.estado} ${t.ritmo === 'fixo' ? 'fixa' : ''}"><div class="teto-titulo"><span class="teto-icone">${desenho(t.icone)}</span><h1>${esc(t.nome)}</h1>
      <div class="troca-mes pequena"><button class="redondo" data-acao="inicio-mes" data-v="-1" data-foco="i-ant" aria-label="Mês anterior">${icone('left')}</button><span class="mes-nome" aria-live="polite">${nomeMes(ym, { month: 'short', year: 'numeric' })}</span>
      <button class="redondo" data-acao="inicio-mes" data-v="1" data-foco="i-prox" aria-label="Próximo mês" ${ym >= C.mesDe(hoje()) ? 'disabled' : ''}>${icone('right')}</button></div></div>
    <p class="teto-grande"><b>${R(s.gasto)}</b>${t.valor ? ` <span class="suave">de ${R(t.valor)}</span>` : ''}</p>${barraTeto(s)}
    <p class="teto-nota">${ESTADO[s.estado] ? icone('warning') : ''}${notaTeto(s)}</p>
    ${e ? `<p class="teto-aviso">Passou do teto em <b>${semana(e.data, 'long')}, ${diaMes(e.data)}</b>, com <b>${esc(e.desc)}</b> (${R(-e.valor)}).</p>` : ''}
    ${t.ritmo === 'semana' && t.valor ? `<p class="suave">${R(t.valor / 4)} por semana, liberados nos dias 1, 8, 15 e 22.</p>` : ''}
    ${t.auto ? '<p class="suave">Compras que você já parcelou. Elas não contam nos tetos.</p>' : t.previsto ? '<p class="suave">Previsto pelos últimos três meses.</p>' : ''}
    ${t.ritmo === 'bimestre' && t.valor ? `<p class="suave">${R(t.total)} a cada dois meses.${t.ja > 0 ? ` ${R(t.ja)} já saíram em ${mesAntes}.` : ''}</p>` : ''}${t.base != null && t.ritmo !== 'fixo' ? `<p class="suave">O mínimo é ${R(t.base)}. A renda extra de ${mesAntes} pode levar até ${R(T.tetosDe(D).find(x => x.id === t.id).valor)}.</p>` : ''}
    ${T.semDados(D, s, T.faltamFaturas(D, ym, hoje()), hoje()) ? '<p class="suave">Estas compras costumam ir no cartão, e a fatura deste mês ainda não entrou.</p>' : ''}
    ${t.auto ? botaoSeparar(t.id) : ''}</section>
  ${n ? `<section class="cartao dois"><div class="cartao-topo"><h2>Como o gasto cresceu</h2>${t.valor ? `<span class="legenda"><span><i class="traco"></i>${t.ritmo === 'fixo' ? 'Previsto' : 'Teto'}</span></span>` : ''}</div><svg class="grafico" id="grafico-teto" role="img" aria-label="Gasto acumulado ao longo do mês"></svg></section>` : ''}
  ${h.length > 1 ? `<section class="cartao um"><h2>Últimos meses</h2><ul class="barras curtas">${h.map(x => `<li><span class="suave">${nomeMes(x.ym, { month: 'short' })}/${x.ym.slice(2, 4)}</span><span class="trilho ${x.estado === 'estourou' ? 'passou' : ''}"><i style="width:${Math.max(0, x.gasto / maxH * 100)}%"></i></span>${R(x.gasto)}</li>`).join('')}</ul></section>` : ''}
  <section class="cartao"><div class="cartao-topo"><div><h2>${plural(n, 'gasto', 'gastos')}</h2>${s.itens.some(x => x.id in antes) ? `<p class="suave nota-compara">Setas comparam com ${mesAntes}</p>` : ''}</div>${n > 1 ? `<div class="filtro" role="group" aria-label="Ordenar">${[['data', 'Por data'], ['maiores', 'Maiores']].map(([v, x]) => `<button data-acao="ordem-teto" data-v="${v}" data-foco="o-${v}" aria-pressed="${ordemTeto === v}">${x}</button>`).join('')}</div>` : ''}</div>
    ${n ? `<ul class="lancamentos">${ordenados.map(item).join('')}</ul>` : '<p class="vazio">Nada gasto aqui neste mês.</p>'}</section>`;
}
const semana = (d, f = 'short') => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8)).toLocaleDateString('pt-BR', { weekday: f }).replace('.', '');

// Soma do mês dia a dia, com a linha do teto
function desenharTeto() {
  const svg = $('#grafico-teto'), t = acharTeto();
  if (!svg || !t) return;
  const W = svg.getBoundingClientRect().width, H = 220;
  if (W < 50) return;
  const s = T.situacao(D, t, inicioYm, hoje()), [a, m] = inicioYm.split('-').map(Number), dias = new Date(a, m, 0).getDate();
  const ult = inicioYm === C.mesDe(hoje()) ? hoje().getDate() : dias, porDia = [];
  let v = 0;
  for (let d = 1; d <= ult; d++) { const l = s.itens.filter(x => +x.data.slice(8) === d); if (l.length) v = l.at(-1).soma; porDia.push({ d, v, l }); }
  const max = Math.max(t.valor || 0, ...porDia.map(x => x.v), 1) * 1.15, x = d => 8 + (d - .5) / dias * (W - 16), y = n => 190 - Math.max(0, n) / max * 168, meio = (W - 16) / dias / 2;
  const linha = l => l.map((p, i) => `${i ? 'H' : 'M'}${x(p.d) - meio}${i ? `V${y(p.v)}` : `,${y(0)}V${y(p.v)}`}`).join('') + `H${x(l.at(-1).d) + meio}`;
  const tetoD = !t.valor ? '' : t.ritmo === 'semana' ? [1, 8, 15, 22].map((d, i) => `${i ? 'H' : 'M'}${x(d) - meio}${i ? 'V' : ','}${y(t.valor / 4 * (i + 1))}`).join('') + `H${W - 8}` : `M8,${y(t.valor)}H${W - 8}`;
  const e = s.estouro, ed = e && +e.data.slice(8), depois = e && porDia.filter(p => p.d >= ed), lado = e && x(ed) > 60;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = `<line class="grade" x1="8" x2="${W - 8}" y1="190.5" y2="190.5"/>${[1, 8, 15, 22, dias].map(d => `<text x="${x(d)}" y="210" text-anchor="${d === 1 ? 'start' : d === dias ? 'end' : 'middle'}">${d}</text>`).join('')}
    <path class="area" d="${linha(porDia)}V190H${x(1) - meio}Z"/><path class="curva" d="${linha(porDia)}"/>
    ${depois ? `<path class="curva passou" d="M${x(ed) - meio},${y(t.valor)}${depois.map((p, i) => `${i ? `H${x(p.d) - meio}` : ''}V${y(p.v)}`).join('')}H${x(depois.at(-1).d) + meio}"/>` : ''}
    ${tetoD ? `<path class="linha-teto" d="${tetoD}"/><text x="${W - 8}" y="${y(t.valor) + (e ? 18 : -8)}" text-anchor="end">${cheio(t.valor)}</text>` : ''}
    ${e ? `<circle class="ponto" cx="${x(ed) - meio}" cy="${y(t.valor)}" r="5"/><text class="total" x="${Math.max(8, x(ed) - meio - (lado ? 10 : 0))}" y="${y(t.valor) - 12}" text-anchor="${lado ? 'end' : 'middle'}">${diaMes(e.data)}</text>` : ''}
    ${porDia.map(p => `<rect class="alvo" data-dia="${p.d}" x="${x(p.d) - meio}" y="0" width="${meio * 2}" height="190"/>`).join('')}`;
  svg.onpointermove = ev => {
    const p = porDia[ev.target.dataset?.dia - 1];
    if (!p) return tirarDica();
    mostrarDica(`<b>${p.d} de ${nomeMes(inicioYm, { month: 'long' })}</b>Total ${R(p.v)}${p.l.slice(0, 4).map(i => `<br>${esc(i.desc)} ${R(-i.valor)}`).join('')}${p.l.length > 4 ? `<br>e mais ${p.l.length - 4}` : ''}`, ev);
  };
  svg.onpointerleave = tirarDica;
}
function mostrarDica(html, e) {
  const dica = $('.dica') || document.body.appendChild(Object.assign(document.createElement('div'), { className: 'dica' }));
  dica.innerHTML = html; dica.style.left = Math.min(innerWidth - 110, Math.max(110, e.clientX)) + 'px'; dica.style.top = Math.max(120, e.clientY) + 'px';
}

// Comparação das contas cadastradas com o mês anterior (aba Contas)
function mudancasDoMes(ref) {
  const r = C.resumo(D, ref), lista = C.comparacao(D, ref), m = C.porMetodo(D, ref);
  if (r.previsto) return '';
  const passa = { Todas: () => true, Variáveis: x => !C.ehFixa(D, x.nome), Fixas: x => x.tipo === 'Fixa', Novidades: x => x.tipo === 'Novidade' || x.tipo === 'Não veio' };
  const visiveis = lista.filter(passa[filtro]);
  return `<section class="cartao dois"><div class="cartao-topo"><h2>O que mudou em cada conta</h2>
    <div class="filtro" role="group" aria-label="Filtrar contas">${Object.keys(passa).map(f => `<button data-acao="filtro" data-v="${f}" data-foco="f-${f}" aria-pressed="${f === filtro}">${f}</button>`).join('')}</div></div>
    ${visiveis.length ? `<ul class="mudancas">${visiveis.map(x => `<li>
      <span class="nome">${esc(x.nome)} ${etiqueta(x.tipo)}</span><span class="valor">${R(x.atual)}</span>
      <span class="antes suave">${r.antes ? `antes ${R(x.antes)}` : ''}</span><span class="dif">${!r.antes ? '' : x.dif === 0 ? '<span class="suave">sem mudança</span>' : sinal(x.dif, `${moeda.format(Math.abs(x.dif))}${x.pct != null && x.atual ? ` (${pct(x.pct)})` : ''}`)}</span></li>`).join('')}</ul>`
    : '<p class="vazio">Nenhuma conta neste filtro.</p>'}</section>
  <section class="cartao um"><h2>Por forma de pagamento</h2><ul class="barras">${m.lista.map(x => `<li><div><span>${esc(x.metodo)}</span>${R(x.valor)}</div>
    <div class="trilho"><i style="width:${m.total ? x.valor / m.total * 100 : 0}%"></i></div></li>`).join('')}</ul></section>`;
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
  </section>${contas.length ? mudancasDoMes(ym) : ''}`;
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

// Gastos: o que saiu da conta, por categoria
function gastos() {
  const ms = G.mesesExtrato(D);
  const importar = `<button class="arco-btn ${ms.length ? 'arco-btn-secondary' : 'arco-btn-primary'}" data-acao="importar">${icone('upload')} Importar extrato ou fatura</button>`;
  if (!ms.length) return `${avisoDemo()}<div class="topo"><div><h1>Gastos</h1></div></div><section class="cartao vazio"><p>Importe o extrato da conta e as faturas do cartão para ver para onde vai o dinheiro.</p>${importar}</section>`;
  if (!ms.includes(gasto.ym)) gasto.ym = ms.at(-1);
  const anual = gasto.modo === 'ano', a = gasto.ym.slice(0, 4), periodo = anual ? ms.filter(m => m.startsWith(a)) : [gasto.ym];
  const itens = G.itensDo(D, periodo), s = G.somar(itens), n = periodo.length, i = ms.indexOf(gasto.ym);
  const antes = anual ? [] : ms.slice(Math.max(0, i - 3), i), media = antes.map(m => G.somar(G.itensDo(D, [m])));
  const mediaCat = c => media.length ? media.reduce((t, x) => t + (x.cats[c]?.valor || 0), 0) / media.length : null;
  const ultimo = itens[0].data, parcial = !anual && ultimo.slice(0, 7) === C.mesDe(hoje());
  const gastoCats = Object.entries(s.cats).filter(([c, x]) => ['contas', 'dia', 'pontual'].includes(G.grupoCat(c)) && x.valor !== 0).sort((x, y) => y[1].valor - x[1].valor);
  const maior = Math.max(...gastoCats.filter(([c]) => G.grupoCat(c) !== 'pontual').map(x => x[1].valor), 1);
  const outras = Object.entries(s.cats).filter(([c]) => ['renda', 'fora'].includes(G.grupoCat(c)));
  if (gasto.cat && !s.cats[gasto.cat]) gasto.cat = null;
  const busca = G.simples(gasto.busca);
  const lista = itens.filter(x => (!gasto.cat || x.categoria === gasto.cat) && (!busca || G.simples(`${x.desc} ${x.local || ''} ${G.nomeCat(x.categoria)}`).includes(busca)));
  const linhaCat = ([c, x]) => {
    const m = mediaCat(c);
    const nota = anual ? `${R(x.valor / n)} por mês` : m ? `média ${R(m)}` : '';
    return `<li><button data-acao="cat" data-v="${c}" data-foco="c-${c}" aria-pressed="${c === gasto.cat}"><span class="linha"><span>${G.nomeCat(c)}</span>${R(x.valor)}</span>
      <span class="trilho"><i style="width:${Math.max(0, Math.min(100, x.valor / maior * 100))}%"></i></span><span class="linha suave"><span>${plural(x.n, 'lançamento', 'lançamentos')}</span><span>${nota}</span></span></button></li>`;
  };
  const bloco = (g, titulo) => { const l = gastoCats.filter(([c]) => G.grupoCat(c) === g); return l.length ? `<h3>${titulo}<span>${R(s[g])}</span></h3><ul class="categorias">${l.map(linhaCat).join('')}</ul>` : ''; };
  const tops = G.lugares(itens), prox = C.somaMes(C.mesDe(hoje()), 1), pc = G.parcelas(D, prox), maxP = Math.max(...pc.porMes.map(x => x.valor), 1);
  return `${avisoDemo()}
  <div class="topo"><div class="troca-mes">
    <button class="redondo" data-acao="gasto-periodo" data-v="-1" data-foco="g-ant" aria-label="Período anterior" ${(anual ? ms[0] < a : i > 0) ? '' : 'disabled'}>${icone('left')}</button>
    <h1 aria-live="polite">${anual ? a : nomeMes(gasto.ym)}</h1>
    <button class="redondo" data-acao="gasto-periodo" data-v="1" data-foco="g-prox" aria-label="Próximo período" ${(anual ? ms.at(-1).slice(0, 4) > a : i < ms.length - 1) ? '' : 'disabled'}>${icone('right')}</button></div>
    <div class="botoes"><div class="filtro" role="group" aria-label="Período">${[['mes', 'Mês'], ['ano', 'Ano']].map(([v, t]) => `<button data-acao="gasto-modo" data-v="${v}" data-foco="gm-${v}" aria-pressed="${gasto.modo === v}">${t}</button>`).join('')}</div>${importar}</div></div>
  <section class="numeros" aria-label="Resumo dos gastos">
    ${numero(anual ? 'Gasto do ano' : 'Gasto do mês', R(s.gasto), anual ? `${R(s.gasto / n)} por mês, em média` : parcial ? `até ${diaMes(ultimo)}` : media.length ? (d => sinal(C.r2(d), `${moeda.format(Math.abs(d))} que a média dos ${media.length === 1 ? 'mês anterior' : `${media.length} meses anteriores`}`))(s.gasto - media.reduce((t, x) => t + x.gasto, 0) / media.length) : '', 'largo')}
    ${numero('Entrou', R(s.renda), 'salário, trabalhos e Pix')}
    ${numero('Gastos pontuais', R(s.pontual), 'fora do gasto do mês')}
    ${numero('Sobrou', `<span class="${s.sobra < 0 ? 'subiu' : ''}">${R(s.sobra)}</span>`, 'entrou menos tudo que saiu', 'largo')}
  </section>
  <section class="cartao dois"><div class="cartao-topo"><h2>Por categoria</h2><span class="suave">Toque para ver os lançamentos</span></div>
    ${bloco('dia', 'Dia a dia')}${bloco('contas', 'Contas do mês')}${bloco('pontual', 'Pontuais')}
    ${outras.length ? `<h3>Entradas e movimentações</h3><ul class="simples">${outras.map(([c, x]) => `<li><button data-acao="cat" data-v="${c}" data-foco="c-${c}" aria-pressed="${c === gasto.cat}"><span>${G.nomeCat(c)}</span>${R(x.valor)}</button></li>`).join('')}</ul>` : ''}</section>
  <div class="um pilha"><section class="cartao"><div class="cartao-topo"><h2>Mês a mês</h2>
    <div class="legenda"><span><i style="background:rgb(var(--variaveis))"></i>Dia a dia</span><span><i style="background:rgb(var(--fixas))"></i>Contas</span></div></div>
    <svg class="grafico" id="grafico" data-modo="gastos" data-ref="${anual ? ms.filter(m => m.startsWith(a)).at(-1) : gasto.ym}" role="group" aria-label="Gasto por mês, dia a dia e contas"></svg></section>
  ${tops.length ? `<section class="cartao"><h2>Onde mais saiu no dia a dia</h2><ul class="simples">${tops.map(x => `<li><button data-acao="buscar" data-v="${esc(x.nome)}"><span>${esc(x.nome)}<small class="suave">${plural(x.n, 'vez', 'vezes')}, ${R(x.valor / x.n)} cada</small></span>${R(x.valor)}</button></li>`).join('')}</ul></section>` : ''}</div>
  <section class="cartao" id="parcelas"><div class="cartao-topo"><div><h2>Parcelas que ainda vão cair</h2>${pc.lista.length ? `<p class="suave">${R(pc.porMes[0].valor)} já comprometidos em ${nomeMes(prox, { month: 'long' })}, ${R(pc.total)} no total</p>` : ''}</div>
    <button class="arco-btn arco-btn-secondary" data-acao="parcela">${icone('plus')} Adicionar</button></div>
    ${pc.lista.length ? `<div class="parcelas"><ul class="simples">${pc.lista.map(p => `<li><${p.manual == null ? 'div' : `button data-acao="parcela" data-v="${p.manual}"`} class="parcela"><span>${esc(p.nome)}<small class="suave">${esc(p.onde)} · ${p.faltam === 1 ? 'falta 1, em' : `faltam ${p.faltam}, até`} ${nomeMes(p.ultima, { month: 'short' })}/${p.ultima.slice(0, 4)}</small></span>${R(p.valor)}</${p.manual == null ? 'div' : 'button'}></li>`).join('')}</ul>
      <ul class="barras curtas" aria-label="Comprometido por mês">${pc.porMes.slice(0, 12).map(x => `<li><span class="suave">${nomeMes(x.ym, { month: 'short' })}/${x.ym.slice(2, 4)}</span><span class="trilho"><i style="width:${x.valor / maxP * 100}%"></i></span>${R(x.valor)}</li>`).join('')}</ul></div>`
    : '<p class="ajuda" style="margin:0">As compras parceladas aparecem aqui quando você importa as faturas. Dá para cadastrar as que não são de cartão.</p>'}</section>
  <section class="cartao" id="lancamentos"><div class="cartao-topo"><h2>${gasto.cat ? G.nomeCat(gasto.cat) : 'Lançamentos'}</h2>
    <div class="botoes">${gasto.cat ? '<button class="arco-btn arco-btn-secondary" data-acao="cat" data-v="">Ver todos</button>' : ''}</div></div>
    <input class="campo" type="search" data-busca data-foco="busca" value="${esc(gasto.busca)}" placeholder="Buscar lugar, pessoa ou categoria" aria-label="Buscar lançamentos">
    ${lista.length ? `<p class="ajuda" style="margin:12px 0 0">${plural(lista.length, 'lançamento', 'lançamentos')}, saldo de ${R(C.r2(lista.reduce((t, x) => t + x.valor, 0)))}</p>
    <ul class="lancamentos">${lista.slice(0, gasto.mostrar).map(x => `<li data-k="${esc(x.id)}"><button data-acao="classificar" data-ym="${x.ym}" data-id="${esc(x.id)}" data-foco="l-${esc(x.id)}">
      <span class="num suave">${diaMes(x.data)}</span><span><b>${esc(x.desc)}</b><small class="suave">${esc([x.tipo, x.parcela && `parcela ${x.parcela}`, x.local].filter(Boolean).join(' · '))}</small></span>
      <span class="direita"><span class="num ${x.valor > 0 ? 'desceu' : ''}">${x.valor > 0 ? '+' : ''}${moeda.format(x.valor)}</span><span class="arco-tag ${x.categoria === 'outros' ? 'arco-tag-checked arco-tag-gold' : 'tag-neutra'}">${G.nomeCat(x.categoria)}</span></span></button></li>`).join('')}</ul>
    ${lista.length > gasto.mostrar ? `<button class="arco-btn arco-btn-secondary cheio" data-acao="mais">Mostrar mais ${Math.min(60, lista.length - gasto.mostrar)}</button>` : ''}` : '<p class="vazio">Nada encontrado.</p>'}</section>`;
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
  ${reais.length ? `<section class="cartao"><div class="cartao-topo"><h2>Contas por mês</h2><div class="legenda"><span><i style="background:rgb(var(--variaveis))"></i>Variáveis</span><span><i style="background:rgb(var(--fixas))"></i>Fixas</span></div></div>
    <svg class="grafico" id="grafico" data-ref="${reais.at(-1).ym}" role="group" aria-label="Contas por mês, fixas e variáveis"></svg></section>` : ''}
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

// Plano do mês: o salário paga as fixas e o mínimo dos tetos; a renda extra que já caiu dá a folga
const botaoSeparar = id => `<button class="arco-btn arco-btn-secondary separar" data-acao="separar" data-v="${id}" data-foco="sep-${id}">${D.ajustes.separadas?.[id] ? 'Voltar a pagar com o salário' : 'Já separei esse dinheiro'}</button>`;
function planoDoMes() {
  const p = T.plano(D, hoje()), gasto = p.somaFixas + p.aporte + p.somaTetos, max = Math.max(p.salario, gasto, 1), mes = nomeMes(p.ym, { month: 'long' }), f = p.folga, fa = D.ajustes.folga;
  const linha = t => {
    const u = t.auto ? null : T.ultimosMeses(D, t, hoje()), bi = t.ritmo === 'bimestre';
    const notas = t.ritmo === 'fixo' ? [t.separado && (t.separado < t.valor ? `${cheio(t.separado)} separados` : 'separado'), t.previsto && !t.separado && 'previsto']
      : [bi && 'a cada 2 meses', t.base != null && `mínimo ${cheio(t.base)}`, u?.media > 0 && `média ${cheio(u.media)}${bi ? '/mês' : ''}`];
    const dentro = `<span class="teto-linha"><span class="teto-icone">${desenho(t.icone)}</span><span>${esc(t.nome)}${t.auto ? '<small class="suave">Calculadas pelas faturas</small>' : t.cats.length === 1 && G.nomeCat(t.cats[0]) === t.nome ? '' : `<small class="suave">${esc(t.cats.map(G.nomeCat).join(', ')) || 'nenhuma categoria'}</small>`}</span></span>
      <span class="direita">${t.valor ? `<span class="${t.separado && t.separado >= t.valor ? 'suave' : ''}">${R(t.valor)}</span>` : '<span class="definir">Definir</span>'}${notas.filter(Boolean).map(n => `<small class="suave">${n}</small>`).join('')}</span>`;
    return `<li data-k="pl-${t.id}">${t.auto ? `<a class="linha-plano" href="#teto-parcelas">${dentro}</a>` : `<button data-acao="editar-teto" data-v="${t.id}" data-foco="et-${t.id}">${dentro}</button>`}</li>`;
  };
  return `<section class="cartao plano"><div class="cartao-topo"><h2>Plano de ${mes}</h2><label class="salario">Salário esperado<input class="campo valor-campo" inputmode="decimal" autocomplete="off" data-muda="salario" data-foco="sal" value="${campoValor(D.ajustes.salario)}" placeholder="0,00"></label></div>
    <dl class="conta-plano ${p.aporte ? 'cinco' : ''}"><div><dt>Salário</dt><dd>${R(p.salario)}</dd></div><div class="fixa"><dt><i></i>Contas fixas</dt><dd>− ${R(p.somaFixas)}</dd></div>${p.aporte ? `<div class="investir"><dt><i></i>Investir</dt><dd>− ${R(p.aporte)}</dd></div>` : ''}<div class="dos-tetos"><dt><i></i>${f.dif > 0 ? 'Mínimo dos tetos' : 'Tetos'}</dt><dd>− ${R(p.somaTetos)}</dd></div>
      <div class="resultado"><dt>${p.sobra < 0 ? 'Falta' : 'Sobra'}</dt><dd class="${p.sobra < 0 ? 'subiu' : 'desceu'}">${R(Math.abs(p.sobra))}</dd></div></dl>
    <div class="barra-plano" role="img" aria-label="Fixas ${esc(moeda.format(p.somaFixas))} e tetos ${esc(moeda.format(p.somaTetos))}, para um salário de ${esc(moeda.format(p.salario))}"><i class="parte-fixa" style="width:${p.somaFixas / max * 100}%"></i>${p.aporte ? `<i class="parte-investir" style="width:${p.aporte / max * 100}%"></i>` : ''}<i class="parte-teto" style="width:${p.somaTetos / max * 100}%"></i>${p.salario && gasto > p.salario ? `<b style="left:${p.salario / max * 100}%"></b>` : ''}</div>
    <p class="suave">${!p.salario ? 'Preencha o salário para ver quanto cabe nos tetos.' : p.livre <= 0 ? 'As contas fixas já passam do salário.' : `Depois das fixas${p.aporte ? ' e do investimento' : ''}, cabem ${R(p.livre)} nos tetos.${gasto > p.salario ? ' O traço na barra marca o salário.' : ''}`}${p.semValor ? ` ${p.semValor === 1 ? '1 categoria ainda está sem teto' : `${p.semValor} categorias ainda estão sem teto`}.` : ''}${p.reserva.total > 0 ? ` Deixe ${R(p.reserva.total)} guardados para as parcelas separadas.` : ''}</p></section>
${fa ? `<section class="cartao"><div class="cartao-topo"><div><h2>Renda extra</h2><p class="suave">${fa ? `Só entra no plano o que já caiu: até ${fa.parte}% do mês anterior, no máximo ${R(fa.max)}.` : 'Use uma parte do que caiu no mês anterior para dar folga aos tetos. O resto fica para investir.'}</p></div><button class="arco-btn arco-btn-secondary" data-acao="folga">${fa ? 'Editar' : 'Configurar'}</button></div>
    ${fa ? `<dl class="conta-plano tres"><div><dt>Caiu em ${nomeMes(f.antes, { month: 'long' })}</dt><dd>${R(f.veio)}</dd></div><div><dt>Folga em ${mes}</dt><dd>${R(f.usa)}</dd></div><div class="resultado"><dt>Para investir</dt><dd class="desceu">${R(f.investe)}</dd></div></dl>${f.dif <= 0 ? '<p class="suave">Falta definir o mínimo em pelo menos um teto.</p>' : ''}` : ''}</section>` : `<section class="cartao"><h2>Renda extra</h2><p class="suave">Não entra no salário. Tudo o que cai vai para as metas e os investimentos.</p>
    <dl class="conta-plano tres">${T.rendaExtra(D, hoje()).map(x => `<div><dt class="maiuscula">${nomeMes(x.ym, { month: 'long' })}</dt><dd>${cheio(x.valor)}</dd></div>`).join('')}</dl></section>`}
  ${metasDoPlano()}
  ${livrePorMes(p)}
  <section class="cartao fixa"><div class="cartao-topo"><div><h2>Contas fixas</h2><p class="suave">${R(p.somaFixas)} por mês saem do salário</p></div><button class="arco-btn arco-btn-secondary" data-acao="editar-teto" data-v="" data-tipo="fixo">${icone('plus')} Nova fixa</button></div><ul class="simples">${p.fixas.map(linha).join('')}</ul></section>
  <section class="cartao"><div class="cartao-topo"><div><h2>Tetos</h2><p class="suave">${R(p.somaTetos)} por mês${f.dif > 0 ? `, ou ${R(p.somaTetos + f.dif)} com a folga inteira` : ''}. A média é dos últimos três meses, sem as parcelas.</p></div><button class="arco-btn arco-btn-secondary" data-acao="editar-teto" data-v="" data-tipo="mes">${icone('plus')} Novo teto</button></div><ul class="simples">${p.tetos.map(linha).join('')}</ul></section>`;
}
function metasDoPlano() {
  const l = D.ajustes.objetivos || [];
  return `<section class="cartao"><div class="cartao-topo"><div><h2>Metas</h2><p class="suave">${l.length ? `Faltam ${cheio(l.reduce((t, o) => t + Math.max(0, o.valor - o.guardado), 0))} no total` : 'Junte para algo específico com a renda extra.'}</p></div><button class="arco-btn arco-btn-secondary" data-acao="meta" data-v="">${icone('plus')} Nova meta</button></div>
    ${l.length ? `<ul class="simples metas">${l.map(o => { const pc = Math.min(100, o.guardado / o.valor * 100); return `<li><button data-acao="meta" data-v="${o.id}" data-foco="mt-${o.id}"><span class="teto-icone">${desenho(o.icone)}</span><span class="meta-corpo"><span class="linha"><b>${esc(o.nome)}</b><span class="num">${cheio(o.guardado)} <span class="suave">de ${cheio(o.valor)}</span></span></span>
      <span class="teto-barra"><i style="width:${pc}%"></i></span><small class="suave">${o.guardado >= o.valor ? 'Pronta' : `Faltam ${cheio(o.valor - o.guardado)}`}</small></span></button></li>`; }).join('')}</ul>` : ''}</section>`;
}
function livrePorMes(p) {
  if (!p.salario) return '';
  const l = T.projecao(D, hoje()), max = Math.max(...l.map(x => x.livre), 1);
  return `<section class="cartao"><h2>Livre para gastar por mês</h2><p class="suave">O que sobra do salário depois das contas fixas. Muda quando uma parcela acaba ou um gasto novo começa.</p>
    <ul class="barras curtas livres">${l.map(x => `<li><span class="suave">${nomeMes(x.ym, { month: 'short' })}/${x.ym.slice(2, 4)}</span><span class="trilho ${x.livre < 0 ? 'passou' : ''}"><i style="width:${Math.max(0, x.livre / max * 100)}%"></i></span><span class="num">${cheio(x.livre)}</span></li>`).join('')}</ul>
    ${p.futuras.length ? `<h3>Começam depois</h3><ul class="simples">${p.futuras.map(t => `<li class="${t.ritmo === 'fixo' ? 'fixa' : ''}"><button data-acao="editar-teto" data-v="${t.id}" data-foco="et-${t.id}"><span class="teto-linha"><span class="teto-icone">${desenho(t.icone)}</span><span>${esc(t.nome)}<small class="suave">a partir de ${nomeMes(t.inicio)}</small></span></span><span class="direita">${R(t.valor || 0)}</span></button></li>`).join('')}</ul>` : ''}</section>`;
}
function editarMeta(id) {
  const l = D.ajustes.objetivos || [], o = l.find(x => x.id === id);
  abrir(o ? 'Editar meta' : 'Nova meta', `<form style="display:grid;gap:16px"><label>Nome<input class="campo" name="nome" maxlength="40" required value="${esc(o?.nome)}"></label>
    <label>Quanto custa<input class="campo valor-campo" style="text-align:left" name="valor" inputmode="decimal" autocomplete="off" required value="${campoValor(o?.valor)}" placeholder="0,00"></label>
    <label>Quanto já guardei<input class="campo valor-campo" style="text-align:left" name="guardado" inputmode="decimal" autocomplete="off" value="${campoValor(o?.guardado || null)}" placeholder="0,00"></label>
    <fieldset><legend>Ícone</legend><div class="icones">${Object.keys(DESENHOS).map(i => `<label><input type="radio" name="icone" value="${i}" ${(o?.icone || 'cofre') === i ? 'checked' : ''}><span class="teto-icone">${desenho(i)}</span><span class="so-leitor">${i}</span></label>`).join('')}</div></fieldset>
    <div class="rodape">${o ? '<button type="button" class="arco-btn arco-btn-secondary esquerda" id="tirar">Excluir</button>' : ''}<button class="arco-btn arco-btn-primary">Salvar</button></div></form>`);
  const f = janela.querySelector('form'), gravar = n => { janela.close(); gravarAjustes({ ...D.ajustes, objetivos: n }); };
  f.onsubmit = e => {
    e.preventDefault();
    const valor = C.lerValor(f.valor.value), guardado = C.lerValor(f.guardado.value), nome = f.nome.value.trim();
    if (!nome) return f.nome.classList.add('erro');
    if (!(valor > 0)) return f.valor.classList.add('erro');
    if (guardado === undefined || guardado < 0) return f.guardado.classList.add('erro');
    const n = { id: o?.id || T.novoIdTeto(nome, l.map(x => x.id)), nome, valor, guardado: guardado || 0, icone: f.icone.value };
    gravar(o ? l.map(x => x === o ? n : x) : [...l, n]);
  };
  janela.querySelector('#tirar')?.addEventListener('click', () => { const antes = D.ajustes; gravar(l.filter(x => x !== o)); avisar(`${o.nome} excluída`, () => gravarAjustes(antes)); });
}
function editarFolga() {
  const a = D.ajustes.folga;
  abrir('Renda extra', `<form style="display:grid;gap:16px"><p class="suave">Conta só o que já caiu no mês anterior. Se não cair nada, os tetos ficam no mínimo.</p>
    <label>No máximo por mês<input class="campo valor-campo" style="text-align:left" name="max" inputmode="decimal" autocomplete="off" required value="${campoValor(a?.max)}" placeholder="0,00"></label>
    <label>Até quantos % do que caiu<input class="campo valor-campo" style="text-align:left" name="parte" inputmode="numeric" autocomplete="off" required value="${a?.parte ?? 30}"></label>
    <div class="rodape">${a ? '<button type="button" class="arco-btn arco-btn-secondary esquerda" id="tirar">Não usar</button>' : ''}<button class="arco-btn arco-btn-primary">Salvar</button></div></form>`);
  const f = janela.querySelector('form');
  f.onsubmit = e => {
    e.preventDefault();
    const nova = T.validarFolga({ max: C.lerValor(f.max.value), parte: C.lerValor(f.parte.value) });
    if (!nova) return (C.lerValor(f.max.value) > 0 ? f.parte : f.max).classList.add('erro');
    janela.close(); gravarAjustes({ ...D.ajustes, folga: nova });
  };
  janela.querySelector('#tirar')?.addEventListener('click', () => { janela.close(); gravarAjustes({ ...D.ajustes, folga: null }); });
}

function ajustes() {
  const a = D.ajustes, tema = lerTema();
  return `${avisoDemo()}<div class="topo"><div><h1>Ajustes</h1></div></div>
  ${planoDoMes()}
  <section class="cartao dois"><h2>Lista da aba Contas</h2><p class="ajuda">Estas contas entram sozinhas, já com o valor, em todo mês novo. Mudar o valor aqui atualiza só o que ainda não foi pago, deste mês em diante.</p>
    ${a.fixas.map((f, i) => `<div class="linha-fixa"><input class="campo" value="${esc(f.nome)}" data-muda="fixa-nome" data-id="${i}" data-foco="fn${i}" maxlength="80" aria-label="Nome da conta fixa">
      <input class="campo valor-campo" inputmode="decimal" value="${campoValor(f.valor)}" data-muda="fixa-valor" data-id="${i}" data-foco="fv${i}" placeholder="Valor" aria-label="Valor de ${esc(f.nome)}">
      <button class="redondo" data-acao="tirar-fixa" data-id="${i}" aria-label="Remover ${esc(f.nome)} das fixas">${icone('delete')}</button></div>`).join('')}
    <form class="linha-fixa" data-envia="nova-fixa"><input class="campo" name="nome" data-foco="nfn" placeholder="Nova conta fixa" aria-label="Nome da nova conta fixa" maxlength="80" autocomplete="off" required><input class="campo valor-campo" name="valor" data-foco="nfv" inputmode="decimal" placeholder="Valor" aria-label="Valor da nova conta fixa" autocomplete="off"><button class="redondo" aria-label="Adicionar conta fixa">${icone('plus')}</button></form></section>
  <section class="cartao um"><h2>Formas de pagamento</h2><p class="ajuda">Aparecem quando você marca uma conta como paga.</p>
    ${a.metodos.map((m, i) => `<div class="linha-metodo"><input class="campo" value="${esc(m)}" data-muda="metodo" data-id="${i}" data-foco="mt${i}" maxlength="40" aria-label="Forma de pagamento"><button class="redondo" data-acao="tirar-metodo" data-id="${i}" aria-label="Remover ${esc(m)}">${icone('delete')}</button></div>`).join('')}
    <form class="linha-metodo" data-envia="novo-metodo"><input class="campo" name="nome" data-foco="nmt" placeholder="Nova forma" aria-label="Nova forma de pagamento" maxlength="40" autocomplete="off" required><button class="redondo" aria-label="Adicionar forma de pagamento">${icone('plus')}</button></form></section>
  <section class="cartao metade"><h2>Aparência</h2><div class="filtro" role="group" aria-label="Tema" style="margin-top:12px">${[['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']].map(([v, n]) => `<button data-acao="tema" data-v="${v}" data-foco="t-${v}" aria-pressed="${tema === v}">${n}</button>`).join('')}</div></section>
  <section class="cartao ${demonstracao ? 'dois' : 'metade'}"><h2>Arquivos</h2><p class="ajuda">Importe extratos e faturas (OFX de qualquer banco, CSV e fatura em PDF do Inter) ou um backup. O backup tem todos os seus valores: guarde fora do repositório.</p>
    <div class="botoes"><button class="arco-btn arco-btn-secondary" data-acao="exportar">${icone('download')} Exportar</button><button class="arco-btn arco-btn-secondary" data-acao="importar">${icone('upload')} Importar</button>
    ${demonstracao ? '<button class="arco-btn arco-btn-secondary" data-acao="recomecar">Voltar aos dados fictícios</button>' : ''}</div></section>
  ${demonstracao ? '' : `<section class="cartao metade"><h2>Conta</h2><p class="ajuda">${esc(usuario.email)}</p><button class="arco-btn arco-btn-secondary" data-acao="sair">${icone('exit')} Sair deste aparelho</button></section>`}`;
}

// ---------- Gráfico ----------
function desenharGrafico() {
  const svg = $('#grafico');
  if (!svg) return;
  const deGastos = svg.dataset.modo === 'gastos';
  const W = svg.getBoundingClientRect().width, H = 220, base = H - 26, topo = 26, ref = svg.dataset.ref, n = W < 420 ? 6 : 12;
  if (W < 50) return; // ainda sem layout; o observador chama de novo
  const primeiro = (deGastos ? G.mesesExtrato(D) : C.salvos(D))[0];
  const ms = Array.from({ length: n }, (_, i) => C.somaMes(ref, i - n + 1)).filter(m => m >= primeiro);
  const rs = ms.map(m => deGastos ? (s => ({ ym: m, total: Math.max(0, s.gasto), fixas: Math.max(0, s.contas), variaveis: Math.max(0, s.dia) }))(G.somar(G.itensDo(D, [m]))) : C.resumo(D, m)),
    [nomeA, nomeB] = deGastos ? ['dia a dia', 'contas'] : ['variáveis', 'fixas'], max = Math.max(...rs.map(r => r.total), 1);
  const passo = W / Math.max(ms.length, 4), largura = Math.min(40, passo * .5), y = v => base - v / max * (base - topo);
  const col = (x, y0, h, cor, arredonda) => h <= 0 ? '' : arredonda
    ? `<path class="coluna" fill="rgb(var(--${cor}))" d="M${x},${y0 + h}V${y0 + Math.min(4, h)}q0,-${Math.min(4, h)} ${Math.min(4, h)},-${Math.min(4, h)}h${largura - 2 * Math.min(4, h)}q${Math.min(4, h)},0 ${Math.min(4, h)},${Math.min(4, h)}V${y0 + h}Z"/>`
    : `<rect class="coluna" fill="rgb(var(--${cor}))" x="${x}" y="${y0}" width="${largura}" height="${h}"/>`;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = `<line class="grade" x1="0" x2="${W}" y1="${base + .5}" y2="${base + .5}"/>` + rs.map((r, i) => {
    const cx = passo * (i + .5), x = cx - largura / 2, hf = base - y(r.fixas), yt = y(r.total), hv = base - hf - yt - (r.fixas && r.variaveis ? 2 : 0);
    return `<a href="#${deGastos ? 'gastos' : 'mes'}" data-acao="${deGastos ? 'gasto-mes' : 'abrir-mes'}" data-v="${r.ym}" data-dica="${i}" aria-label="${nomeMes(r.ym)}: ${moeda.format(r.total)}, sendo ${moeda.format(r.variaveis)} ${nomeA} e ${moeda.format(r.fixas)} ${nomeB}">
      <rect class="alvo" x="${cx - passo / 2 + 1}" y="1" width="${passo - 2}" height="${H - 2}"/>
      ${col(x, base - hf, hf, 'fixas', !r.variaveis)}${col(x, yt, hv, 'variaveis', true)}
      <text class="total" x="${cx}" y="${yt - 8}" text-anchor="middle">${passo < 64 ? (r.total / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : cheio(r.total)}</text>
      <text x="${cx}" y="${H - 8}" text-anchor="middle">${nomeMes(r.ym, { month: 'short' })}${i === 0 || r.ym.endsWith('-01') ? '/' + r.ym.slice(2, 4) : ''}</text></a>`;
  }).join('');
  svg.onpointermove = e => {
    const a = e.target.closest('[data-dica]');
    if (!a || e.pointerType === 'touch') return tirarDica();
    const r = rs[a.dataset.dica], dica = $('.dica') || document.body.appendChild(Object.assign(document.createElement('div'), { className: 'dica' }));
    dica.innerHTML = `<b class="maiuscula">${nomeMes(r.ym)}</b><span class="maiuscula">${nomeA}</span> ${R(r.variaveis)}<br><span class="maiuscula">${nomeB}</span> ${R(r.fixas)}`;
    dica.style.left = Math.min(innerWidth - 100, Math.max(100, e.clientX)) + 'px'; dica.style.top = e.clientY + 'px';
  };
  svg.onpointerleave = tirarDica;
}
const tirarDica = () => $('.dica')?.remove();
let larguraAntes = 0;
const observador = new ResizeObserver(() => { if (app.clientWidth !== larguraAntes) { larguraAntes = app.clientWidth; if (usuario && D) { desenharGrafico(); desenharTeto(); } } });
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
  const pago = c.pagoEm?.length === 10 ? c.pagoEm + 'T12:00' : c.pagoEm;
  const d = pago ? new Date(new Date(pago) - new Date(pago).getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '';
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
    alterarConta(ym, c.id, { nome, valor, ...(c.pago ? { metodo: f.metodo.value || null, pagoEm: f.quando.value === d ? c.pagoEm : f.quando.value ? new Date(f.quando.value).toISOString() : null } : {}) });
  };
  janela.querySelector('#excluir').onclick = () => {
    janela.close(); alterarConta(ym, c.id, null);
    avisar(`${c.nome} excluída`, () => { gravarConta(ym, c.id, limpa(c)); desenhar(); });
  };
}

// Categoria de um lançamento: vale para todos do mesmo lugar ou só para ele.
function classificar(ym, id) {
  const x = G.itensDo(D, [ym]).find(i => i.id === id), texto = G.simples(x.desc);
  const iguais = G.itensDo(D, G.mesesExtrato(D)).filter(i => G.simples(i.desc) === texto && i.valor > 0 === x.valor > 0);
  if (x.categoria === 'faturapaga') return abrir('Pagamento de fatura', `<p><strong>${esc(x.desc)}</strong><br><span class="suave">${diaMes(x.data)} · ${R(x.valor)}</span></p><p>Este valor pagou uma fatura que você já importou. Ele não conta como gasto porque as compras dela já contam, uma a uma.</p>`);
  const grupos = [['dia', 'Dia a dia'], ['contas', 'Contas do mês'], ['pontual', 'Pontuais'], ['renda', 'Entradas'], ['fora', 'Não é gasto']];
  abrir('Qual é a categoria?', `<p><strong>${esc(x.desc)}</strong><br><span class="suave">${diaMes(x.data)} · ${esc(x.tipo)} · ${R(x.valor)}</span></p>
    ${iguais.length > 1 ? `<label class="marcado"><input type="checkbox" id="todos" ${x.cat ? '' : 'checked'}> Usar nos ${iguais.length} lançamentos com esse nome e nos próximos</label>` : '<label class="marcado"><input type="checkbox" id="todos" checked> Usar também nos próximos com esse nome</label>'}
    ${grupos.map(([g, t]) => `<div><h3>${t}</h3><div class="escolhas">${Object.keys(G.CATEGORIAS).filter(c => G.grupoCat(c) === g && c !== 'faturapaga').map(c => `<button data-cat="${c}" aria-pressed="${c === x.categoria}">${esc(G.nomeCat(c))}</button>`).join('')}</div></div>`).join('')}`);
  janela.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => {
    const cat = b.dataset.cat, todos = janela.querySelector('#todos').checked;
    janela.close();
    if (todos) {
      const lado = x.valor > 0 ? '+' : '-';
      gravarCategorias(ym, { [id]: null });
      gravarAjustes({ ...D.ajustes, regras: [{ texto, cat, lado }, ...(D.ajustes.regras || []).filter(r => r.texto !== texto || (r.lado && r.lado !== lado))] });
    } else { gravarCategorias(ym, { [id]: cat }); desenhar(); }
    avisar(`${x.desc}: ${G.nomeCat(cat)}`);
  });
}
function gravarCategorias(ym, cats) {
  for (const id in cats) D.extratos[ym].itens[id].cat = cats[id];
  salvar(banco.salvarCategorias(ym, cats));
}
function editarParcela(i) {
  const ps = D.ajustes.parcelamentos || [], p = ps[i], prox = C.somaMes(C.mesDe(hoje()), 1);
  const faltam = p ? (p.ultima.slice(0, 4) - prox.slice(0, 4)) * 12 + (p.ultima.slice(5) - prox.slice(5)) + 1 : '';
  abrir(p ? 'Editar parcelas' : 'Adicionar parcelas', `<form style="display:grid;gap:16px"><label>Nome<input class="campo" name="nome" maxlength="80" required value="${esc(p?.nome)}" placeholder="Ex.: ITBI"></label>
    <label>Valor da parcela<input class="campo valor-campo" style="text-align:left" name="valor" inputmode="decimal" autocomplete="off" value="${campoValor(p?.valor)}" placeholder="0,00"></label>
    <label>Quantas faltam, contando a de ${nomeMes(prox, { month: 'long' })}<input class="campo" name="faltam" type="number" min="1" max="480" inputmode="numeric" required value="${faltam}"></label>
    <p class="suave">Se o nome for igual ao de uma conta fixa, ela sai do mês sozinha depois da última parcela.</p>
    <div class="rodape">${p ? '<button type="button" class="arco-btn arco-btn-secondary esquerda" id="tirar">Excluir</button>' : ''}<button class="arco-btn arco-btn-primary">Salvar</button></div></form>`);
  const f = janela.querySelector('form'), gravar = l => { janela.close(); gravarAjustes({ ...D.ajustes, parcelamentos: l }); };
  f.onsubmit = e => {
    e.preventDefault();
    const valor = C.lerValor(f.valor.value), nome = f.nome.value.trim();
    if (!valor || !nome) return (valor ? f.nome : f.valor).classList.add('erro');
    const n = { nome, valor, ultima: C.somaMes(prox, +f.faltam.value - 1) };
    gravar(p ? ps.map((x, k) => k === i ? n : x) : [...ps, n]);
  };
  janela.querySelector('#tirar')?.addEventListener('click', () => gravar(ps.filter((_, k) => k !== i)));
}
function editarTeto(id, tipo) {
  const tetos = T.tetosDe(D), t = tetos.find(x => x.id === id), dono = c => tetos.find(x => x !== t && x.cats.includes(c));
  const opcoes = Object.keys(G.CATEGORIAS).filter(c => ['dia', 'contas', 'pontual'].includes(G.grupoCat(c)));
  const ritmo = t?.ritmo || tipo || 'mes', u = t && T.ultimosMeses(D, t, hoje()), p = T.plano(D, hoje()), sep = !!D.ajustes.separadas?.[id], peso = (v, b, rt) => (b ?? v ?? 0) / (rt === 'bimestre' ? 2 : 1), ft = p.fixas.find(x => x.id === id), contado = t?.inicio > p.ym ? 0 : ft ? (ft.valor || 0) - ft.separado : t ? peso(t.valor, t.base, t.ritmo) : 0;
  abrir(t ? (ritmo === 'fixo' ? 'Editar conta fixa' : 'Editar teto') : ritmo === 'fixo' ? 'Nova conta fixa' : 'Novo teto', `<form style="display:grid;gap:16px"><label>Nome<input class="campo" name="nome" maxlength="40" required value="${esc(t?.nome)}"></label>
    <label><span id="rotulo">Valor por mês</span><input class="campo valor-campo" style="text-align:left" name="valor" inputmode="decimal" autocomplete="off" value="${campoValor(t?.valor)}" placeholder="${ritmo === 'fixo' ? 'Vazio: usa o previsto' : 'Vazio: só acompanha'}"></label>
    ${u?.meses.length ? `<div class="historico-teto">${u.meses.map(m => `<span><small class="suave">${nomeMes(m.ym, { month: 'short' })}</small>${R(m.valor)}</span>`).join('')}<button type="button" class="arco-btn arco-btn-secondary" id="usar-media">Usar a média</button></div>` : ''}
    <label class="so-teto">Mínimo, quando não cair renda extra<input class="campo valor-campo" style="text-align:left" name="base" inputmode="decimal" autocomplete="off" value="${campoValor(t?.base)}" placeholder="Vazio: o teto não muda"></label>
    <label class="marcado so-fixa"><input type="checkbox" name="separado" ${sep ? 'checked' : ''}><span>Já separei esse dinheiro<small class="suave">A conta continua na lista, mas não sai do salário.</small></span></label>
    <label>Começa em<input class="campo" type="month" name="inicio" value="${esc(t?.inicio)}" placeholder="2027-10"><small class="suave">Deixe vazio se já vale.</small></label>
    <p class="efeito" aria-live="polite"></p>
    <fieldset><legend>Tipo</legend>${Object.entries(T.RITMOS).map(([v, [n, d]]) => `<label class="marcado"><input type="radio" name="ritmo" value="${v}" ${ritmo === v ? 'checked' : ''}><span>${n}<small class="suave">${d}</small></span></label>`).join('')}</fieldset>
    <fieldset><legend>Ícone</legend><div class="icones">${Object.keys(DESENHOS).map(i => `<label><input type="radio" name="icone" value="${i}" ${(t?.icone || 'recibo') === i ? 'checked' : ''}><span class="teto-icone">${desenho(i)}</span><span class="so-leitor">${i}</span></label>`).join('')}</div></fieldset>
    <fieldset><legend>O que entra aqui</legend><div class="escolhas">${opcoes.map(c => `<label><input type="checkbox" name="cats" value="${c}" ${t?.cats.includes(c) ? 'checked' : ''}><span>${esc(G.nomeCat(c))}${dono(c) ? `<small> em ${esc(dono(c).nome)}</small>` : ''}</span></label>`).join('')}</div>
      <p class="suave">Cada categoria fica em um teto só. ${t ? '' : 'Se não marcar nenhuma, crio uma categoria com o nome deste teto.'}</p></fieldset>
    <div class="rodape">${t ? '<button type="button" class="arco-btn arco-btn-secondary esquerda" id="tirar">Excluir</button>' : ''}<button class="arco-btn arco-btn-primary">Salvar</button></div></form>`);
  const f = janela.querySelector('form');
  const efeito = () => {
    const rt = f.ritmo.value, fx = rt === 'fixo', v = C.lerValor(f.valor.value), b = fx ? null : C.lerValor(f.base.value);
    f.querySelector('.so-teto').hidden = fx; f.querySelector('.so-fixa').hidden = !fx; f.querySelector('#rotulo').textContent = rt === 'bimestre' ? 'Valor a cada dois meses' : 'Valor por mês';
    const custo = f.inicio.value > p.ym ? 0 : fx ? (f.separado.checked ? 0 : v || (u?.meio > 0 ? u.meio : 0)) : peso(v, v && b < v ? b : null, rt), sobra = C.r2(p.sobra + contado - custo);
    f.querySelector('.efeito').innerHTML = v === undefined || b === undefined || !p.salario ? '' : sobra < 0 ? `Com este valor, <b class="subiu">faltam ${R(-sobra)}</b> no plano do mês.` : `Com este valor, <b class="desceu">sobram ${R(sobra)}</b> no plano do mês.`;
  };
  f.addEventListener('input', efeito); efeito();
  janela.querySelector('#usar-media')?.addEventListener('click', () => { f.valor.value = campoValor(Math.max(0, u.media)); f.valor.focus(); efeito(); });
  f.onsubmit = e => {
    e.preventDefault();
    const valor = C.lerValor(f.valor.value), nome = f.nome.value.trim();
    if (valor === undefined || !nome) return (nome ? f.valor : f.nome).classList.add('erro');
    const fx = f.ritmo.value === 'fixo', base = fx ? null : C.lerValor(f.base.value);
    if (base === undefined || (base != null && !(valor >= base))) return f.base.classList.add('erro');
    let cats = [...f.querySelectorAll('[name=cats]:checked')].map(i => i.value), categorias = { ...D.ajustes.categorias };
    const novoId = t?.id || T.novoIdTeto(nome, [...tetos.map(x => x.id), 'sem-teto', 'parcelas']);
    if (!cats.length) { categorias[`x-${novoId}`] = nome; cats = [`x-${novoId}`]; }
    const novo = { id: novoId, nome, valor: valor || null, ritmo: f.ritmo.value, icone: f.icone.value, cats, ...(/^\d{4}-(0[1-9]|1[0-2])$/.test(f.inicio.value) ? { inicio: f.inicio.value } : {}), ...(base != null && base < valor ? { base } : {}) }, outros = x => ({ ...x, cats: x.cats.filter(c => !cats.includes(c)) });
    const separadas = { ...D.ajustes.separadas }; if (!fx || !f.separado.checked) delete separadas[novoId]; else separadas[novoId] ||= C.mesDe(hoje());
    janela.close();
    gravarAjustes({ ...D.ajustes, categorias, separadas, tetos: t ? tetos.map(x => x === t ? novo : outros(x)) : [...tetos.map(outros), novo] });
    avisar(`${nome}: salvo`);
  };
  janela.querySelector('#tirar')?.addEventListener('click', () => {
    if (tetos.length === 1) return;
    const antes = D.ajustes; janela.close();
    if (tetoAberto()) location.hash = '#inicio';
    gravarAjustes({ ...antes, tetos: tetos.filter(x => x !== t) }); avisar(`${t.nome} excluído`, () => gravarAjustes(antes));
  });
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
  'gasto-modo': b => { gasto.modo = b.dataset.v; gasto.mostrar = 30; desenhar(); },
  'gasto-mes': b => { tirarDica(); gasto.modo = 'mes'; gasto.ym = b.dataset.v; gasto.mostrar = 30; desenhar(); },
  'gasto-periodo': b => {
    const ms = G.mesesExtrato(D), v = +b.dataset.v, a = +gasto.ym.slice(0, 4) + v;
    gasto.ym = gasto.modo === 'ano' ? ms.filter(m => m.startsWith(a)).at(-1) || gasto.ym : ms[ms.indexOf(gasto.ym) + v] || gasto.ym;
    gasto.mostrar = 30; desenhar();
  },
  cat: b => { gasto.cat = b.dataset.v === gasto.cat ? null : b.dataset.v || null; gasto.busca = ''; gasto.mostrar = 30; desenhar(); if (gasto.cat) $('#lancamentos').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); },
  buscar: b => { gasto.cat = null; gasto.busca = b.dataset.v; gasto.mostrar = 30; desenhar(); $('#lancamentos').scrollIntoView(); },
  mais: () => { gasto.mostrar += 60; desenhar(); },
  classificar: b => classificar(b.dataset.ym, b.dataset.id),
  'editar-teto': b => editarTeto(b.dataset.v, b.dataset.tipo),
  folga: editarFolga,
  meta: b => editarMeta(b.dataset.v),
  separar: b => { const s = { ...D.ajustes.separadas }; if (s[b.dataset.v]) delete s[b.dataset.v]; else s[b.dataset.v] = C.mesDe(hoje()); gravarAjustes({ ...D.ajustes, separadas: s }); },
  ir: b => { location.hash = '#' + b.dataset.ir; },
  'mov-grupo': b => { movGrupo = b.dataset.v === movGrupo ? '' : b.dataset.v; desenhar(); },
  rever: b => { const { ym, id, v } = b.dataset; gravarCategorias(ym, { [id]: v }); desenhar(); avisar(G.nomeCat(v), () => { gravarCategorias(ym, { [id]: null }); desenhar(); }); },
  'ordem-teto': b => { ordemTeto = b.dataset.v; desenhar(); },
  'inicio-mes': b => { inicioYm = C.somaMes(inicioYm, +b.dataset.v); desenhar(); },
  parcela: b => editarParcela(b.dataset.v == null ? -1 : +b.dataset.v),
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
  aporte: i => { const v = C.lerValor(i.value); if (v === undefined) return i.classList.add('erro'); gravarAjustes({ ...D.ajustes, aporte: v || null }); },
  salario: i => { const v = C.lerValor(i.value); if (v === undefined) return i.classList.add('erro'); gravarAjustes({ ...D.ajustes, salario: v || null }); },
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
document.addEventListener('input', e => { if ('busca' in e.target.dataset) { gasto.busca = e.target.value; gasto.mostrar = 30; desenhar(); } });
document.addEventListener('submit', e => { const f = e.target.closest('[data-envia]'); if (f) { e.preventDefault(); envios[f.dataset.envia](f); } });
document.addEventListener('change', async e => {
  if (e.target.id === 'arquivo') {
    const arqs = [...e.target.files]; e.target.value = '';
    if (!arqs.length) return;
    let atual;
    try {
      const lidos = [];
      for (atual of arqs) lidos.push(/\.pdf$/i.test(atual.name) || atual.type === 'application/pdf' ? await lerPdf(atual) : lerArquivo(await atual.text()));
      prepararImportacao(juntar(lidos));
    } catch (err) { console.warn(err); avisar(`${arqs.length > 1 ? atual.name + ': ' : ''}${err instanceof SyntaxError ? 'Não reconheci o arquivo.' : err.message}`, null, true); }
    return;
  }
  const i = e.target.closest('[data-muda]'); if (i) mudancas[i.dataset.muda](i);
});
// Aceita extrato (OFX ou CSV) ou um arquivo deste site (JSON). O que já existe no extrato nunca é duplicado.
function lerArquivo(texto, fatura) {
  let novo;
  const backup = !fatura && texto.trimStart().startsWith('{');
  if (backup) {
    const x = JSON.parse(texto), v = C.validar({ meses: {}, ...x }), a = x.ajustes || {}, extras = T.validarCategorias(a.categorias);
    T.carregarCategorias({ ...D.ajustes.categorias, ...extras });
    novo = { meses: v.meses, extratos: G.validarExtratos(x.extratos), ajustes: v.ajustes, completar: x.completar === true };
    if (a.regras) novo.ajustes.regras = G.validarRegras(a.regras);
    if (a.metas) novo.ajustes.metas = G.validarMetas(a.metas);
    if (a.faturas) novo.ajustes.faturas = G.validarFaturas(a.faturas);
    if (a.tetos) novo.ajustes.tetos = T.validarTetos(a.tetos, extras);
    if (a.categorias) novo.ajustes.categorias = extras;
    if (a.salario > 0) novo.ajustes.salario = C.r2(a.salario);
    if (a.aporte >= 0) novo.ajustes.aporte = C.r2(a.aporte) || null;
    if (a.objetivos) novo.ajustes.objetivos = T.validarObjetivos(a.objetivos);
    if (T.validarFolga(a.folga)) novo.ajustes.folga = T.validarFolga(a.folga);
    if (a.separadas) novo.ajustes.separadas = T.validarSeparadas(a.separadas);
    novo.trocarPlano = !!x.trocarPlano && !!novo.ajustes.tetos?.length;
    if (novo.trocarPlano) { novo.ajustes.folga ??= null; novo.ajustes.separadas ??= {}; novo.ajustes.aporte ??= null; }
    novo.trocas = (x.trocas || []).filter(t => /^\d{4}-\d\d$/.test(t.ym) && /^[\w-]{1,60}$/.test(t.id) && G.CATEGORIAS[t.para]);
    if (a.parcelamentos) novo.ajustes.parcelamentos = G.validarParcelamentos(a.parcelamentos);
  } else {
    const e = fatura || G.lerExtrato(texto);
    novo = { meses: {}, ajustes: e.faturas ? { faturas: e.faturas } : {}, extratos: Object.fromEntries(Object.entries(e.itens).map(([m, itens]) => [m, { itens }])), completar: true };
  }
  return novo;
}
// Junta vários arquivos numa importação só.
function juntar(lista) {
  if (lista.length === 1) return lista[0];
  if (lista.some(n => !n.completar)) throw new Error('Importe o backup sozinho, sem outros arquivos.');
  const t = { meses: {}, extratos: {}, ajustes: {}, completar: true, trocas: lista.flatMap(n => n.trocas || []), trocarPlano: lista.some(n => n.trocarPlano) };
  const regras = lista.flatMap(n => n.ajustes.regras || []);
  for (const n of lista) {
    Object.assign(t.meses, n.meses);
    for (const m in n.extratos) t.extratos[m] = { itens: { ...t.extratos[m]?.itens, ...n.extratos[m].itens } };
    const faturas = { ...t.ajustes.faturas, ...n.ajustes.faturas };
    Object.assign(t.ajustes, n.ajustes); t.ajustes.faturas = faturas;
  }
  if (regras.length) t.ajustes.regras = regras;
  return t;
}
async function lerPdf(arq) {
  const bytes = new Uint8Array(await arq.arrayBuffer());
  // Alguns PDFs do Inter vêm com espaço vazio antes do começo real.
  let ini = 0; while (ini < bytes.length - 4 && !(bytes[ini] === 37 && bytes[ini + 1] === 80 && bytes[ini + 2] === 68 && bytes[ini + 3] === 70)) ini++;
  const pdf = await import('./pdf/pdf.min.mjs');
  pdf.GlobalWorkerOptions.workerSrc = new URL('./pdf/pdf.worker.min.mjs', import.meta.url).href;
  let doc;
  try { doc = await pdf.getDocument({ data: bytes.slice(ini), isEvalSupported: false }).promise; } catch (e) { throw new Error(e.name === 'PasswordException' ? 'Este PDF tem senha. Salve uma cópia sem senha e tente de novo.' : 'Não consegui abrir este PDF.'); }
  const linhas = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const ys = [];
    for (const i of (await (await doc.getPage(p)).getTextContent()).items) {
      if (!i.str.trim()) continue;
      const y = i.transform[5], l = ys.find(l => Math.abs(l.y - y) < 3) || ys[ys.push({ y, t: [] }) - 1];
      l.t.push({ x: i.transform[4], fim: i.transform[4] + i.width, texto: i.str, corpo: Math.abs(i.transform[0]) || 10 });
    }
    ys.sort((a, b) => b.y - a.y).forEach(l => linhas.push(l.t.sort((a, b) => a.x - b.x).map((t, k, v) => (k && t.x - v[k - 1].fim > t.corpo * .15 ? ' ' : '') + t.texto).join('').replace(/\s+/g, ' ').trim()));
  }
  return lerArquivo('', G.faturaInter(linhas));
}
function prepararImportacao(novo) {
  const base = demonstracao && D.ficticio ? { meses: {}, extratos: {}, ajustes: { fixas: [], metodos: D.ajustes.metodos, regras: [], metas: {}, faturas: {}, parcelamentos: [], tetos: [], categorias: {}, salario: null, folga: null, separadas: {}, aporte: null, objetivos: [] } } : D;
  const salvos = C.salvos(base);
  if (novo.completar) {
    novo.meses = Object.fromEntries(Object.entries(novo.meses).filter(([m]) => !salvos.includes(m)));
    const n = novo.ajustes, b = base.ajustes;
    if (b.fixas.length) delete n.fixas;
    if (b.metodos.length) delete n.metodos;
    if (n.regras) n.regras = [...(b.regras || []), ...n.regras.filter(r => !(b.regras || []).some(y => y.texto === r.texto && y.lado === r.lado))];
    n.metas = { ...n.metas, ...b.metas };
    n.faturas = { ...b.faturas, ...n.faturas };
    n.categorias = { ...n.categorias, ...b.categorias };
    if (b.objetivos?.length) delete n.objetivos;
    if (!novo.trocarPlano) {
    if (b.folga) delete n.folga;
    if (b.aporte) delete n.aporte;
    n.separadas = { ...n.separadas, ...b.separadas };
    if (b.tetos?.length && n.tetos) n.tetos = T.juntarTetos(b.tetos, n.tetos);
    if (b.salario) delete n.salario;
    }
    n.parcelamentos = [...(b.parcelamentos || []), ...(n.parcelamentos || []).filter(p => !(b.parcelamentos || []).some(y => C.chave(y.nome) === C.chave(p.nome)))];
  }
  let novos = 0, repetidos = 0;
  for (const m in novo.extratos) for (const id in novo.extratos[m].itens) {
    if (base.extratos[m]?.itens[id]) { repetidos++; if (novo.completar) delete novo.extratos[m].itens[id]; } else novos++;
  }
  for (const m in novo.extratos) if (!Object.keys(novo.extratos[m].itens).length) delete novo.extratos[m];
  novo.ajustes = { ...base.ajustes, ...novo.ajustes };
  if (!novo.ajustes.metodos.length) novo.ajustes.metodos = D.ajustes.metodos;
  const ms = Object.keys(novo.meses).sort(), es = Object.keys(novo.extratos).sort();
  const tamanho = a => ['regras', 'parcelamentos', 'fixas', 'tetos', 'objetivos'].reduce((t, k) => t + (a[k]?.length || 0), 0) + Object.keys(a.faturas || {}).length + Object.keys(a.metas || {}).length + Object.keys(a.categorias || {}).length + (a.tetos || []).filter(t => t.valor).length + (a.salario ? 1 : 0);
  // Troca de categoria pedida pelo arquivo: só vale se ninguém mexeu naquele lançamento.
  const trocas = (novo.trocas || []).filter(t => (novo.extratos[t.ym]?.itens[t.id] || base.extratos[t.ym]?.itens[t.id])?.cat === t.de);
  const ajustesNovos = novo.completar && tamanho(novo.ajustes) > tamanho(base.ajustes);
  const doPlano = a => JSON.stringify([a.tetos, a.salario, a.folga, a.aporte, Object.entries(a.separadas || {}).sort()].map(x => Array.isArray(x) ? x.map(y => y && !Array.isArray(y) && typeof y === 'object' ? Object.entries(y).sort() : y) : x && typeof x === 'object' ? Object.entries(x).sort() : x));
  const mudaPlano = novo.trocarPlano && doPlano(novo.ajustes) !== doPlano(base.ajustes);
  if (!ms.length && !novos && novo.completar && !ajustesNovos && !trocas.length && !mudaPlano) return avisar('Tudo o que está neste arquivo já foi importado.');
  const nf = Object.keys(novo.ajustes.faturas || {}).filter(k => !base.ajustes.faturas?.[k]).length;
  const resumo = [ms.length && `<li>${plural(ms.length, 'mês de contas', 'meses de contas')}, de ${nomeMes(ms[0])} a ${nomeMes(ms.at(-1))}${novo.completar ? '' : ' (substitui os que você já tem)'}</li>`,
    es.length && `<li>${plural(novo.completar ? novos : novos + repetidos, 'lançamento', 'lançamentos')}, de ${nomeMes(es[0])} a ${nomeMes(es.at(-1))}</li>`,
    nf && `<li>${plural(nf, 'fatura de cartão', 'faturas de cartão')}. O pagamento delas deixa de contar como gasto, porque as compras já contam</li>`,
    mudaPlano && `<li><b>Plano novo:</b> ${novo.ajustes.tetos.length} categorias${novo.ajustes.salario ? ` e salário de ${R(novo.ajustes.salario)}` : ''}. Substitui os seus tetos atuais.</li>`,
    !ms.length && !novos && !mudaPlano && ajustesNovos && '<li>Tetos, categorias e parcelas novas</li>',
    trocas.length && `<li>${plural(trocas.length, 'lançamento muda', 'lançamentos mudam')} de categoria</li>`,
    novo.completar && repetidos && `<li>${plural(repetidos, 'lançamento já estava', 'lançamentos já estavam')} aqui e não ${repetidos === 1 ? 'muda' : 'mudam'}</li>`,
    novo.completar && salvos.length && ms.length && '<li>Os meses de contas que você já tem continuam iguais</li>'].filter(Boolean).join('');
  confirmar('Importar?', `<ul class="resumo">${resumo}</ul>`, 'Importar', async () => {
    if (demonstracao) await banco.limparFicticios();
    gasto.ym = null; gasto.cat = null; anoAberto = null;
    salvar(banco.importar(novo));
    for (const ym of new Set(trocas.map(t => t.ym))) gravarCategorias(ym, Object.fromEntries(trocas.filter(t => t.ym === ym && D.extratos[ym]?.itens[t.id]).map(t => [t.id, t.para])));
    if (es.length) location.hash = '#gastos';
    desenhar();
    avisar('Importação concluída');
  });
}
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
