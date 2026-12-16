// Tetos: quanto cada área pode gastar por mês e como ela está agora.
// teto = { id, nome, icone, cats: [categorias], valor (ou null), ritmo: 'semana' | 'mes' | 'fixo' }
import { r2, mesDe, somaMes } from './calculo.js';
import { CATEGORIAS, grupoCat, itensDo, simples } from './gastos.js';
import { DESENHOS } from './desenhos.js';

export const RITMOS = {
  semana: ['Libera por semana', 'O teto é dividido em 4 e liberado nos dias 1, 8, 15 e 22. O que sobra passa para a próxima semana e zera no fim do mês.'],
  mes: ['Mês inteiro', 'O teto todo fica livre desde o dia 1. Avisa quando chegar a 80%.'],
  fixo: ['Conta fixa', 'Para moradia e contas. Só avisa se passar do valor.']
};
const PADRAO = [
  ['lazer', 'Lazer', 'lazer', ['restaurantes', 'delivery', 'lazer'], 'semana'], ['uber', 'Uber', 'uber', ['uber'], 'mes'], ['mercado', 'Mercado', 'mercado', ['mercado'], 'mes'],
  ['moradia', 'Moradia', 'casa', ['moradia', 'impostos'], 'fixo'], ['contas', 'Água, luz e internet', 'luz', ['contas'], 'fixo'], ['pets', 'Pets', 'pet', ['pet'], 'mes'],
  ['compras', 'Compras', 'compras', ['compras'], 'mes'], ['transporte', 'Transporte', 'transporte', ['transporte'], 'mes'], ['saude', 'Saúde e cuidados', 'saude', ['saude', 'beleza'], 'mes'],
  ['casa', 'Casa e móveis', 'obra', ['casa'], 'mes'], ['assinaturas', 'Assinaturas', 'assinaturas', ['online'], 'mes'], ['jogos', 'Jogos', 'jogos', ['jogos'], 'mes']
].map(([id, nome, icone, cats, ritmo]) => ({ id, nome, icone, cats, ritmo, valor: null }));

/** Os tetos salvos ou, enquanto não houver nenhum, uma lista inicial sem valores. */
export function tetosDe(D) {
  if (D.ajustes.tetos?.length) return D.ajustes.tetos;
  const metas = D.ajustes.metas || {};
  return PADRAO.map(t => ({ ...t, valor: t.cats.reduce((s, c) => s + (metas[c] || 0), 0) || null }));
}

export const semanaDe = dia => Math.min(4, Math.floor((dia - 1) / 7) + 1);
const ORDEM = { estourou: 0, atencao: 1, ok: 2, livre: 3 };

/** Como está um teto em um mês. `liberado` é o quanto já podia ter sido gasto até hoje. */
export function situacao(D, t, ym, hoje, itensMes = itensDo(D, [ym])) {
  const itens = itensMes.filter(x => t.cats.includes(x.categoria)).sort((a, b) => a.data.localeCompare(b.data) || a.valor - b.valor);
  const gasto = r2(-itens.reduce((s, x) => s + x.valor, 0)), atual = ym === mesDe(hoje), v = t.valor;
  const liberado = v == null ? null : t.ritmo === 'semana' && atual ? r2(v / 4 * semanaDe(hoje.getDate())) : v;
  let estado = 'livre', motivo = '';
  if (v != null) {
    estado = 'ok';
    if (gasto > v + .004) estado = 'estourou';
    else if (gasto > liberado + .004) { estado = 'atencao'; motivo = 'semana'; }
    else if (t.ritmo === 'mes' && atual && gasto >= v * .8) { estado = 'atencao'; motivo = 'perto'; }
  }
  // A compra que passou do teto: depois dela, o total não voltou mais para baixo.
  let soma = 0, estouro = null;
  const passos = itens.map(x => ({ ...x, soma: soma = r2(soma - x.valor) }));
  if (estado === 'estourou') { let i = passos.length - 1; while (i > 0 && passos[i - 1].soma > v) i--; estouro = passos[i]; }
  return { teto: t, ym, gasto, liberado, resta: v == null ? null : r2(liberado - gasto), estado, motivo, estouro, itens: passos };
}

/** Painel do mês: todos os tetos, dos que pedem atenção para os tranquilos, e o resto. */
export function painel(D, ym, hoje) {
  const itens = itensDo(D, [ym]), tetos = tetosDe(D), cobertas = new Set(tetos.flatMap(t => t.cats));
  const uso = s => s.teto.valor ? s.gasto / s.teto.valor : 0;
  const lista = tetos.map(t => situacao(D, t, ym, hoje, itens)).sort((a, b) => ORDEM[a.estado] - ORDEM[b.estado] || (a.teto.ritmo === 'fixo') - (b.teto.ritmo === 'fixo') || uso(b) - uso(a) || b.gasto - a.gasto);
  const soma = f => r2(itens.filter(f).reduce((s, x) => s + x.valor, 0)), g = x => grupoCat(x.categoria);
  const fora = itens.filter(x => ['dia', 'contas'].includes(g(x)) && !cobertas.has(x.categoria));
  const salario = soma(x => x.categoria === 'salario'), esperado = D.ajustes.salario || null;
  return {
    lista, estouradas: lista.filter(s => s.estado === 'estourou'), atencao: lista.filter(s => s.estado === 'atencao'),
    saiu: r2(-soma(x => ['dia', 'contas', 'pontual'].includes(g(x)))), pontual: r2(-soma(x => g(x) === 'pontual' && !cobertas.has(x.categoria))),
    semTeto: r2(-fora.reduce((s, x) => s + x.valor, 0)), semTetoN: fora.length, catsFora: [...new Set(fora.map(x => x.categoria))],
    salario, esperado, falta: esperado ? r2(Math.max(0, esperado - salario)) : null, extra: soma(x => g(x) === 'renda' && x.categoria !== 'salario'),
    passou: r2(lista.filter(s => s.estado === 'estourou').reduce((t, s) => t + s.gasto - s.teto.valor, 0)),
    trabalhos: soma(x => x.categoria === 'trabalhos'),
    livre: r2(lista.filter(s => s.teto.valor && s.teto.ritmo !== 'fixo').reduce((s, x) => s + Math.max(0, x.resta), 0)),
    totalTetos: r2(tetos.reduce((s, t) => s + (t.valor || 0), 0))
  };
}
export const historico = (D, t, ym, hoje, n = 6) => Array.from({ length: n }, (_, i) => somaMes(ym, i - n + 1)).filter(m => D.extratos?.[m]).map(m => situacao(D, t, m, hoje));

/** A mesma conta no mês anterior: { id: valor gasto }. Só quando ela veio uma vez em cada mês. */
export function mesmaConta(D, ym) {
  const porNome = m => {
    const l = {};
    for (const x of itensDo(D, [m])) if (x.valor < 0) (l[simples(x.desc)] ??= []).push(x);
    return l;
  };
  const agora = porNome(ym), antes = porNome(somaMes(ym, -1));
  return Object.fromEntries(Object.entries(agora).filter(([k, l]) => l.length === 1 && antes[k]?.length === 1).map(([k, l]) => [l[0].id, -antes[k][0].valor]));
}

/** Junta os tetos de um arquivo aos que já existem: só preenche o que falta, nunca troca um valor definido. */
export const juntarTetos = (meus, novos) => {
  const nomes = new Set(meus.map(t => t.id)), por = Object.fromEntries(novos.map(t => [t.id, t]));
  return [...meus.map(t => t.valor == null && por[t.id]?.valor ? { ...t, valor: por[t.id].valor, ritmo: por[t.id].ritmo } : t),
    ...novos.filter(t => !nomes.has(t.id)).map(t => ({ ...t, cats: t.cats.filter(c => !meus.some(m => m.cats.includes(c))) })).filter(t => t.cats.length)];
};

/** Até que dia vai o que foi importado de cada conta e cartão. */
export function atualizacao(D) {
  const m = {};
  for (const x of Object.values(D.extratos || {}).flatMap(e => Object.values(e.itens || {}))) if (x.conta && !(m[x.conta] > x.data)) m[x.conta] = x.data;
  return Object.entries(m).sort((a, b) => b[1].localeCompare(a[1]));
}

// ---------- Categorias criadas pela pessoa ----------
export function carregarCategorias(extras) {
  for (const c in CATEGORIAS) if (c.startsWith('x-')) delete CATEGORIAS[c];
  for (const [id, nome] of Object.entries(extras || {})) CATEGORIAS[id] = [nome, 'contas'];
}
export const novoIdTeto = (nome, usados) => { const b = simples(nome).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'teto'; let id = b, n = 2; while (usados.includes(id)) id = `${b}-${n++}`; return id; };
export const validarCategorias = x => Object.fromEntries(Object.entries(x || {}).filter(([id, n]) => /^x-[a-z0-9-]{1,40}$/.test(id) && typeof n === 'string' && n.trim()).map(([id, n]) => [id, n.trim().slice(0, 40)]));
export function validarTetos(l, extras = {}) {
  const usadas = new Set(), ids = new Set();
  return (l || []).filter(t => t && /^[a-z0-9-]{1,40}$/.test(t.id) && !ids.has(t.id) && ids.add(t.id) && typeof t.nome === 'string' && t.nome.trim()).map(t => ({
    id: t.id, nome: t.nome.trim().slice(0, 40), icone: DESENHOS[t.icone] ? t.icone : 'recibo', ritmo: RITMOS[t.ritmo] ? t.ritmo : 'mes', valor: t.valor > 0 ? r2(t.valor) : null,
    cats: (t.cats || []).filter(c => (CATEGORIAS[c] || extras[c]) && !usadas.has(c) && usadas.add(c)) }));
}
