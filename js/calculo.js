// Regras do controle de contas. Sem tela e sem banco: só entra dado e sai resultado.
// D = { meses: { '2026-12': { contas: { id: conta } } }, ajustes: { fixas: [{nome, valor}], metodos: [] } }
// conta = { nome, valor (número ou null), pago, metodo, pagoEm (ISO), ordem }

export const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
export const chave = nome => String(nome).trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');

export function somaMes(ym, n) {
  const [a, m] = ym.split('-').map(Number);
  const t = a * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}
export const mesDe = data => `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}`;

export const salvos = D => Object.keys(D.meses).filter(m => Object.keys(D.meses[m].contas || {}).length).sort();
export const ehFixa = (D, nome) => D.ajustes.fixas.some(f => chave(f.nome) === chave(nome));

const linhas = (D, ym) => Object.entries(D.meses[ym]?.contas || {})
  .map(([id, c]) => ({ id, ...c }))
  .sort((a, b) => a.ordem - b.ordem || a.id.localeCompare(b.id));
const temConta = (contas, nome) => contas.some(c => chave(c.nome) === chave(nome));

/**
 * Contas de um mês. Se o mês ainda não foi salvo, ele é previsto a partir do último mês salvo:
 * entram as fixas (com valor) e as recorrentes (sem valor). `prevista` marca essas linhas.
 */
export function contasDo(D, ym) {
  const s = salvos(D);
  if (s.includes(ym)) return linhas(D, ym);
  const antes = s.filter(m => m < ym);
  if (!antes.length) return [];
  const ultimo = antes.at(-1);
  const janela = [0, -1, -2].map(n => somaMes(ultimo, n)).filter(m => m >= s[0]).map(m => linhas(D, m));
  const vistas = new Set();
  const nomes = [...D.ajustes.fixas.map(f => f.nome), ...linhas(D, ultimo).map(c => c.nome)].filter(nome => {
    const k = chave(nome);
    if (vistas.has(k)) return false;
    vistas.add(k);
    // Conta parcelada some sozinha depois da última parcela.
    if ((D.ajustes.parcelamentos || []).some(p => chave(p.nome) === k && ym > p.ultima)) return false;
    return ehFixa(D, nome) || janela.every(mes => temConta(mes, nome));
  });
  return nomes.map((nome, i) => ({
    id: `c${String(i).padStart(2, '0')}`, nome, ordem: i, pago: false, metodo: null, pagoEm: null, prevista: true,
    valor: D.ajustes.fixas.find(f => chave(f.nome) === chave(nome))?.valor ?? null
  }));
}

/** Fixa, Recorrente (presente em 3 meses seguidos) ou Novidade. */
export function tipoDa(D, ym, nome) {
  if (ehFixa(D, nome)) return 'Fixa';
  const primeiro = salvos(D)[0] || ym;
  const minimo = somaMes(primeiro, 2); // os 3 primeiros meses são avaliados juntos
  const fim = ym > minimo ? ym : minimo;
  return [0, -1, -2].every(n => temConta(contasDo(D, somaMes(fim, n)), nome)) ? 'Recorrente' : 'Novidade';
}

export function resumo(D, ym) {
  const contas = contasDo(D, ym);
  const soma = f => r2(contas.filter(f).reduce((t, c) => t + (c.valor || 0), 0));
  const total = soma(() => true), pago = soma(c => c.pago), fixas = soma(c => ehFixa(D, c.nome));
  const antes = salvos(D).includes(somaMes(ym, -1))
    ? r2(linhas(D, somaMes(ym, -1)).reduce((t, c) => t + (c.valor || 0), 0)) : 0;
  const semValor = contas.filter(c => c.valor == null).length;
  const comparavel = contas.length > 0 && semValor === 0 && antes > 0;
  return {
    ym, total, pago, falta: r2(total - pago), fixas, variaveis: r2(total - fixas),
    contas: contas.length, semValor, abertas: contas.filter(c => !c.pago && c.valor !== 0).length,
    previsto: !salvos(D).includes(ym), antes, comparavel,
    dif: comparavel ? r2(total - antes) : null, pct: comparavel ? (total - antes) / antes : null
  };
}

/** Mês encerrado: tudo preenchido e pago, ou já passou. */
export function encerrado(D, ym, hoje) {
  if (!salvos(D).includes(ym)) return false;
  const r = resumo(D, ym);
  return r.pago > 0 && ((r.semValor === 0 && r.falta === 0) || ym < mesDe(hoje));
}
export const mesReferencia = (D, hoje) => salvos(D).filter(m => encerrado(D, m, hoje)).at(-1) || salvos(D).at(-1) || null;

/** Comparação conta a conta com o mês anterior, da maior mudança para a menor. */
export function comparacao(D, ym) {
  const ant = somaMes(ym, -1), atual = contasDo(D, ym), antes = salvos(D).includes(ant) ? linhas(D, ant) : [];
  const nomes = new Map();
  [...atual, ...antes].forEach(c => { if (!nomes.has(chave(c.nome))) nomes.set(chave(c.nome), c.nome.trim()); });
  const soma = (lista, k) => r2(lista.filter(c => chave(c.nome) === k).reduce((t, c) => t + (c.valor || 0), 0));
  return [...nomes].map(([k, nome]) => {
    const a = soma(antes, k), b = soma(atual, k), veio = temConta(atual, nome);
    return { nome, antes: a, atual: b, dif: r2(b - a), pct: a ? (b - a) / a : null, tipo: veio || ehFixa(D, nome) ? tipoDa(D, ym, nome) : 'Não veio' };
  }).sort((x, y) => Math.abs(y.dif) - Math.abs(x.dif) || y.atual - x.atual);
}

export function porMetodo(D, ym) {
  const pagas = contasDo(D, ym).filter(c => c.pago && c.valor);
  const total = r2(pagas.reduce((t, c) => t + c.valor, 0));
  const nomes = [...new Set([...D.ajustes.metodos, ...pagas.map(c => c.metodo).filter(Boolean)])];
  const lista = [...nomes, null].map(m => ({
    metodo: m || 'Sem registro', valor: r2(pagas.filter(c => (c.metodo || null) === m).reduce((t, c) => t + c.valor, 0))
  }));
  return { total, lista: lista.filter(x => x.valor > 0 || x.metodo !== 'Sem registro') };
}

/** "1.234,56", "1234,56", "1234.56" e "R$ 80" viram número; vazio vira null; inválido vira undefined. */
export function lerValor(texto) {
  let t = String(texto).replace(/R\$|\s/g, '');
  if (t === '') return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  return /^\d+(\.\d+)?$/.test(t) ? r2(Number(t)) : undefined;
}

/** Confere um arquivo de backup antes de importar. Devolve os dados limpos ou lança erro. */
export function validar(x) {
  const erro = m => { throw new Error(m); };
  if (!x || typeof x !== 'object' || !x.meses || typeof x.meses !== 'object') erro('O arquivo não é um backup deste site.');
  const num = v => v === null || (typeof v === 'number' && Number.isFinite(v) && v >= 0);
  const meses = {};
  for (const [ym, m] of Object.entries(x.meses)) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) erro(`Mês inválido: ${ym}`);
    const contas = {};
    Object.entries(m.contas || {}).forEach(([id, c], i) => {
      if (!/^[\w-]{1,40}$/.test(id) || typeof c.nome !== 'string' || !c.nome.trim() || !num(c.valor ?? null)) erro(`Conta inválida em ${ym}.`);
      contas[id] = { nome: c.nome.trim().slice(0, 80), valor: c.valor ?? null, pago: c.pago === true, metodo: c.metodo ? String(c.metodo).slice(0, 40) : null,
        pagoEm: /^\d{4}-\d\d-\d\d$/.test(c.pagoEm) ? c.pagoEm : c.pagoEm && !isNaN(new Date(c.pagoEm)) ? new Date(c.pagoEm).toISOString() : null, ordem: Number.isFinite(c.ordem) ? c.ordem : i };
    });
    meses[ym] = { contas };
  }
  const a = x.ajustes || {};
  return { meses, ajustes: {
    ...(a.fixas && { fixas: a.fixas.filter(f => f && typeof f.nome === 'string' && f.nome.trim() && num(f.valor ?? null)).map(f => ({ nome: f.nome.trim().slice(0, 80), valor: f.valor ?? null })) }),
    ...(a.metodos && { metodos: a.metodos.filter(m => typeof m === 'string' && m.trim()).map(m => m.trim().slice(0, 40)) })
  } };
}
