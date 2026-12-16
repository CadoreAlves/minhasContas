// Tetos: quanto cada área pode gastar por mês e como ela está agora.
// teto = { id, nome, icone, cats: [categorias], valor (ou null), ritmo: 'semana' | 'mes' | 'fixo' }
import { r2, mesDe, somaMes } from './calculo.js';
import { CATEGORIAS, grupoCat, itensDo, parcelas, simples } from './gastos.js';
import { DESENHOS } from './desenhos.js';

export const RITMOS = {
  fixo: ['Conta fixa', 'Sai do salário antes dos tetos. Só avisa se vier bem acima do previsto.'],
  semana: ['Teto liberado por semana', 'O teto é dividido em 4 e liberado nos dias 1, 8, 15 e 22. O que sobra passa para a próxima semana e zera no fim do mês.'],
  mes: ['Teto do mês inteiro', 'O teto todo fica livre desde o dia 1. Avisa quando chegar a 80%.'],
  bimestre: ['Teto a cada dois meses', 'Para compras grandes, como ração e areia. Vale para janeiro e fevereiro, março e abril, e assim por diante.']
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

/** As parcelas do cartão já foram decididas: saem dos tetos e viram uma conta fixa. */
const gastosDo = (t, itens) => itens.filter(x => t.id === 'parcelas' ? x.parcela && x.categoria !== 'faturapaga' : !x.parcela && t.cats.includes(x.categoria));
const gastoEm = (D, t, ym) => r2(-gastosDo(t, itensDo(D, [ym])).reduce((s, x) => s + x.valor, 0));

/** Gasto dos três últimos meses encerrados com dados, a média e o valor do meio. */
export function ultimosMeses(D, t, hoje) {
  const atual = mesDe(hoje), meses = Object.keys(D.extratos || {}).filter(m => m < atual).sort().slice(-3).map(ym => ({ ym, valor: gastoEm(D, t, ym) }));
  const v = meses.map(m => m.valor).sort((a, b) => a - b);
  return { meses, media: v.length ? r2(v.reduce((s, x) => s + x, 0) / v.length) : null, meio: v.length ? v[Math.floor(v.length / 2)] : null };
}

const meses = t => t.ritmo === 'bimestre' ? 2 : 1;
const cheio = t => (t.valor || 0) / meses(t), minimo = t => (t.base ?? t.valor ?? 0) / meses(t);
const iniciou = p => somaMes(p.ultima, 1 - p.de);

/** Quanto da renda extra do mês anterior entra neste mês, e quanto fica para investir. */
export function folga(D, ym) {
  const f = D.ajustes.folga, antes = somaMes(ym, -1), dif = r2(tetosDe(D).filter(t => t.ritmo !== 'fixo').reduce((s, t) => s + cheio(t) - minimo(t), 0));
  const veio = r2(itensDo(D, [antes]).filter(x => x.categoria === 'trabalhos').reduce((s, x) => s + x.valor, 0));
  const usa = f && dif > 0 ? r2(Math.min(f.max, veio * f.parte / 100, dif)) : 0;
  return { antes, veio, dif, usa, investe: r2(Math.max(0, veio - usa)), fator: !f || dif <= 0 ? 1 : Math.max(0, usa / dif) };
}

/** Tetos prontos para um mês: fixas previstas, folga da renda extra, parcelas e o que já foi gasto no bimestre. */
export function completos(D, ym, hoje) {
  const { fator } = folga(D, ym), manuais = D.ajustes.parcelamentos || [];
  const l = tetosDe(D).filter(t => !(t.inicio > ym)).filter(t => t.ritmo !== 'fixo' || !manuais.some(p => simples(p.nome) === simples(t.nome) && ym > p.ultima)).map(t => {
    if (t.ritmo === 'fixo') {
      if (t.valor) return t;
      const { meio } = ultimosMeses(D, t, hoje);
      return meio > 0 ? { ...t, valor: meio, previsto: true } : t;
    }
    if (!t.valor) return t;
    const limite = t.base == null ? t.valor : Math.max(.01, Math.floor(t.base + (t.valor - t.base) * fator + .001));
    if (t.ritmo !== 'bimestre') return { ...t, valor: limite, total: t.valor };
    const ja = +ym.slice(5) % 2 === 0 ? gastoEm(D, t, somaMes(ym, -1)) : 0;
    return { ...t, valor: Math.max(.01, r2(limite - ja)), total: limite, ja };
  });
  const p = { id: 'parcelas', nome: 'Parcelas do cartão', icone: 'cartao', cats: [], ritmo: 'fixo', previsto: true, auto: true };
  const lista = parcelas(D, ym).lista.filter(x => x.manual == null), vale = x => r2(x.reduce((s, y) => s + y.valor, 0)), desde = D.ajustes.separadas?.parcelas;
  p.valor = ym < mesDe(hoje) ? gastoEm(D, p, ym) : vale(lista);
  p.separado = desde ? vale(lista.filter(x => iniciou(x) <= desde)) : 0;
  return p.valor > 0 ? [...l, p] : l;
}

/** Quanto precisa estar guardado para pagar até o fim o que foi marcado como separado. */
export function reserva(D, desde) {
  const s = D.ajustes.separadas || {}, nomes = tetosDe(D).filter(t => s[t.id]).map(t => simples(t.nome));
  const lista = parcelas(D, desde).lista.filter(x => x.manual == null ? s.parcelas && iniciou(x) <= s.parcelas : nomes.includes(simples(x.nome)));
  return { lista, total: r2(lista.reduce((t, x) => t + x.valor * x.faltam, 0)) };
}

const fixasDe = (D, ym, hoje) => completos(D, ym, hoje).filter(t => t.ritmo === 'fixo').map(t => ({ ...t, separado: t.auto ? t.separado : D.ajustes.separadas?.[t.id] ? t.valor || 0 : 0 }));
const pesoFixas = l => r2(l.reduce((s, t) => s + (t.valor || 0) - t.separado, 0));

/** Quanto do salário fica livre depois das fixas em cada um dos próximos meses. */
export const projecao = (D, hoje, n = 12) => Array.from({ length: n }, (_, i) => somaMes(mesDe(hoje), i + 1)).map(ym => ({ ym, livre: r2((D.ajustes.salario || 0) - pesoFixas(fixasDe(D, ym, hoje))) }));

/** Renda extra dos três últimos meses, contando o atual. */
export const rendaExtra = (D, hoje) => [-2, -1, 0].map(i => somaMes(mesDe(hoje), i)).map(ym => ({ ym, valor: r2(itensDo(D, [ym]).filter(x => x.categoria === 'trabalhos').reduce((s, x) => s + x.valor, 0)) }));

/** A conta do plano no próximo mês: salário, menos as fixas, menos o mínimo de cada teto. */
export function plano(D, hoje) {
  const ym = somaMes(mesDe(hoje), 1), salario = D.ajustes.salario || 0;
  const fixas = fixasDe(D, ym, hoje).sort((a, b) => (b.valor || 0) - (a.valor || 0));
  const tetos = tetosDe(D).filter(t => t.ritmo !== 'fixo' && !(t.inicio > ym)), futuras = tetosDe(D).filter(t => t.inicio > ym);
  const somaFixas = pesoFixas(fixas), somaTetos = r2(tetos.reduce((s, t) => s + minimo(t), 0)), aporte = D.ajustes.aporte || 0;
  return { ym, fixas, tetos, futuras, somaFixas, somaTetos, salario, aporte, livre: r2(salario - somaFixas - aporte), sobra: r2(salario - somaFixas - aporte - somaTetos), semValor: tetos.filter(t => !t.valor).length, folga: folga(D, ym), reserva: reserva(D, ym) };
}

export const semanaDe = dia => Math.min(4, Math.floor((dia - 1) / 7) + 1);
const ORDEM = { estourou: 0, atencao: 1, ok: 2, livre: 3 };

/** Como está um teto em um mês. `liberado` é o quanto já podia ter sido gasto até hoje. */
export function situacao(D, t, ym, hoje, itensMes = itensDo(D, [ym])) {
  const itens = gastosDo(t, itensMes).sort((a, b) => a.data.localeCompare(b.data) || a.valor - b.valor);
  const gasto = r2(-itens.reduce((s, x) => s + x.valor, 0)), atual = ym === mesDe(hoje), v = t.valor;
  const liberado = v == null ? null : t.ritmo === 'semana' && atual ? r2(v / 4 * semanaDe(hoje.getDate())) : v;
  let estado = 'livre', motivo = '';
  if (v != null) {
    estado = 'ok';
    if (t.ritmo === 'fixo') { if (gasto > v * (t.previsto ? 1.1 : 1) + .004) { estado = 'atencao'; motivo = 'fixa'; } }
    else if (gasto > v + .004) estado = 'estourou';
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
  const itens = itensDo(D, [ym]), tetos = completos(D, ym, hoje), cobertas = new Set(tetos.flatMap(t => t.cats));
  const uso = s => s.teto.valor ? s.gasto / s.teto.valor : 0;
  const lista = tetos.map(t => situacao(D, t, ym, hoje, itens)).sort((a, b) => (a.teto.ritmo === 'fixo') - (b.teto.ritmo === 'fixo') || ORDEM[a.estado] - ORDEM[b.estado] || uso(b) - uso(a) || b.gasto - a.gasto);
  const soma = f => r2(itens.filter(f).reduce((s, x) => s + x.valor, 0)), g = x => grupoCat(x.categoria);
  const fora = itens.filter(x => ['dia', 'contas'].includes(g(x)) && !x.parcela && !cobertas.has(x.categoria));
  const salario = soma(x => x.categoria === 'salario'), esperado = D.ajustes.salario || null;
  return {
    lista, estouradas: lista.filter(s => s.estado === 'estourou'), atencao: lista.filter(s => s.estado === 'atencao'),
    saiu: r2(-soma(x => ['dia', 'contas', 'pontual'].includes(g(x)))), pontual: r2(-soma(x => g(x) === 'pontual' && !x.parcela && !cobertas.has(x.categoria))),
    semTeto: r2(-fora.reduce((s, x) => s + x.valor, 0)), semTetoN: fora.length, catsFora: [...new Set(fora.map(x => x.categoria))],
    salario, esperado, falta: esperado ? r2(Math.max(0, esperado - salario)) : null, extra: soma(x => g(x) === 'renda' && x.categoria !== 'salario'),
    passou: r2(lista.filter(s => s.estado === 'estourou').reduce((t, s) => t + s.gasto - s.teto.valor, 0)),
    trabalhos: soma(x => x.categoria === 'trabalhos'),
    livre: r2(lista.filter(s => s.teto.valor && s.teto.ritmo !== 'fixo').reduce((s, x) => s + Math.max(0, x.resta), 0))
  };
}
export const historico = (D, t, ym, hoje, n = 6) => Array.from({ length: n }, (_, i) => somaMes(ym, i - n + 1)).filter(m => D.extratos?.[m]).map(m => situacao(D, completos(D, m, hoje).find(x => x.id === t.id) || t, m, hoje));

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
export const validarObjetivos = l => (l || []).filter(o => typeof o?.nome === 'string' && o.nome.trim() && o.valor > 0).slice(0, 30).map((o, i) => ({ id: /^[a-z0-9-]{1,40}$/.test(o.id) ? o.id : `meta-${i}`, nome: o.nome.trim().slice(0, 40), icone: DESENHOS[o.icone] ? o.icone : 'cofre', valor: r2(o.valor), guardado: o.guardado > 0 ? r2(o.guardado) : 0 }));
export const validarFolga = f => f && f.max > 0 && f.parte > 0 && f.parte <= 100 ? { parte: f.parte, max: r2(f.max) } : null;
export const validarSeparadas = s => Object.fromEntries(Object.entries(s || {}).filter(([k, m]) => /^[a-z0-9-]{1,40}$/.test(k) && /^\d{4}-\d\d$/.test(m)));
export const juntarTetos = (meus, novos) => {
  const nomes = new Set(meus.map(t => t.id)), por = Object.fromEntries(novos.map(t => [t.id, t]));
  return [...meus.map(t => t.valor == null && por[t.id]?.valor ? { ...t, valor: por[t.id].valor, ritmo: por[t.id].ritmo } : t),
    ...novos.filter(t => !nomes.has(t.id)).map(t => ({ ...t, cats: t.cats.filter(c => !meus.some(m => m.cats.includes(c))) })).filter(t => t.cats.length)];
};

/** Cartões cujas compras deste mês ainda não entraram, com o último dia que aparece na fatura. */
export function faltamFaturas(D, ym, hoje) {
  const [a, m] = ym.split('-').map(Number), p = n => String(n).padStart(2, '0'), atual = ym === mesDe(hoje);
  const ate = `${ym}-${p(atual ? hoje.getDate() : new Date(a, m, 0).getDate() - 3)}`;
  return atualizacao(D).filter(([c, d]) => c.startsWith('Cartão') && d < ate);
}

/** Verdadeiro quando este teto costuma ser gasto no cartão e o mês ainda não tem a fatura. */
export function semDados(D, s, faltam, hoje) {
  if (!faltam.length || s.itens.length) return false;
  const cartoes = new Set(faltam.map(x => x[0])), atual = mesDe(hoje);
  const antes = gastosDo(s.teto, itensDo(D, Object.keys(D.extratos || {}).filter(m => m < atual).sort().slice(-3)));
  return s.teto.auto || antes.filter(x => cartoes.has(x.conta)).length > antes.length / 2;
}

/** Compras deste mês e do anterior que o app não tem como classificar sozinho. Ficam de fora as de até R$ 50 e os lugares que já têm regra. */
export const paraRevisar = (D, hoje) => itensDo(D, [mesDe(hoje), somaMes(mesDe(hoje), -1)].filter(m => D.extratos?.[m]))
  .filter(x => !x.cat && !x.parcela && x.valor < -50 && ['restaurantes', 'delivery', 'outros', 'pessoas'].includes(x.categoria) && !(D.ajustes.regras || []).some(r => r.texto === simples(x.desc)));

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
    id: t.id, nome: t.nome.trim().slice(0, 40), icone: DESENHOS[t.icone] ? t.icone : 'recibo', ritmo: RITMOS[t.ritmo] ? t.ritmo : 'mes', valor: t.valor > 0 ? r2(t.valor) : null, ...(t.ritmo !== 'fixo' && t.base >= 0 && t.base < t.valor ? { base: r2(t.base) } : {}), ...(/^\d{4}-(0[1-9]|1[0-2])$/.test(t.inicio) ? { inicio: t.inicio } : {}),
    cats: (t.cats || []).filter(c => (CATEGORIAS[c] || extras[c]) && !usadas.has(c) && usadas.add(c)) }));
}
