// Extrato do banco: leitura do arquivo, categorias e somas. Sem tela e sem banco de dados.
// item = { data: '2026-12-15', desc, valor (negativo = saiu), tipo, conta, local, cat (só quando escolhida à mão) }
import { r2, somaMes } from './calculo.js';

// grupo: contas e dia = gasto; pontual = gasto grande e raro; renda = entrou; fora = não é gasto nem renda
export const CATEGORIAS = {
  moradia: ['Moradia', 'contas'], contas: ['Água, luz e internet', 'contas'], cartao: ['Fatura sem detalhe', 'contas'], juros: ['Juros e multas', 'contas'], impostos: ['Impostos e taxas', 'contas'],
  mercado: ['Mercado', 'dia'], restaurantes: ['Restaurantes e lanches', 'dia'], delivery: ['iFood e delivery', 'dia'], uber: ['Uber e 99', 'dia'], transporte: ['Transporte', 'dia'],
  pet: ['Pet shop', 'dia'], saude: ['Saúde e farmácia', 'dia'], beleza: ['Beleza e cuidados', 'dia'], compras: ['Roupas e compras', 'dia'],
  casa: ['Casa e construção', 'dia'], lazer: ['Lazer e passeios', 'dia'], jogos: ['Jogos', 'dia'], online: ['Assinaturas e serviços', 'dia'],
  pessoas: ['Pix para pessoas', 'dia'], outros: ['A classificar', 'dia'],
  viagem: ['Viagem', 'pontual'], pontual: ['Gastos pontuais', 'pontual'],
  salario: ['Salário', 'renda'], trabalhos: ['Outros trabalhos', 'renda'], recebidos: ['Pix recebidos', 'renda'],
  proprias: ['Entre minhas contas', 'fora'], investimentos: ['Investimentos', 'fora'], faturapaga: ['Pagamento de fatura', 'fora']
};
export const nomeCat = c => (CATEGORIAS[c] || CATEGORIAS.outros)[0];
export const grupoCat = c => (CATEGORIAS[c] || CATEGORIAS.outros)[1];

export const simples = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

// Regras gerais. As suas (lugares do bairro, pessoas) ficam em Ajustes > dados, nunca aqui.
const GERAIS = [
  ['investimentos', /\b(cdb|lci|lca|tesouro direto|porquinho|fundo de inv)/], ['delivery', /^(ifd\*|ifood|rappi|ze delivery)|\bifood/],
  ['uber', /^(uber|99 ?(app|pop|tecnologia)|cabify)|\buber\b/], ['transporte', /\b(metro|mobilida|onibus|posto|shell|ipiranga|estacionamento|izy ?pass|sem parar|auto ?posto|combust)/],
  ['mercado', /(supermerc|mercado\b|atacad|atacarejo|carrefour|pao de acucar|assai|hortifrut|hortfrut|hortfruit|sacolao|varejao|frutaria|acougue|carnes\b|frios\b|big box|mercearia|panificadora|padaria)/],
  ['pet', /((^|[ *])pets?|petz|cobasi|veterin|vet\b|petlove)/],
  ['saude', /(drogari|drogasil|farmac|farma\b|pague menos|droga raia|clinica|laborat|odonto|\botica|optometria|psico|terapia)/],
  ['beleza', /(barbearia|salao|cabelei|boticario|natura\b|sephora|cosmetic|maquiag|academia|manicure)/],
  ['lazer', /(cinema|cinemark|cinepolis|kinoplex|ingresso|teatro|livraria|museu|parque|center park|entretenimento)/],
  ['jogos', /(steam|playstation|nintendo|xbox|epic games|nuuvem|riot|blizzard|geek)/],
  ['online', /(netflix|spotify|crunchyro|anthropic|claude|chatgpt|amazon prime|youtube|google|apple\.com|microsoft|adobe|openai|hostinger|telefonica|vivo\b|claro\b|\btim\b)/],
  ['casa', /(ferragen|construc|leroy|telhanorte|homecenter|tintas|madeireira|moveis|eletrica|materiais|persianas|shopping da casa)/],
  ['restaurantes', /(restaur|\brest\b|self-service|divino fogao|abbraccio|coco bambu|\bzamp\b|lanch|burg|pizz|churras|grill|steak|subway|mcdonald|mc donald|giraffas|spoleto|habib|bobs|outback|kalzone|pastel|salgad|tapioca|sorvet|gelato|acai|cafe\b|cafeteria|confeit|cookies|cakes|bolo|doces|\bbar\b|boteco|chopp|beer|drinks|poke|massas|coco\b|food|paladar|quiosque|conveniencia|distribuidora)/],
  ['compras', /(vestuario|\bmoda\b|renner|riachuelo|\bcea\b|c&a|zara|shein|shopee|aliexpress|amazon|mercado ?livre|magalu|magazine|americanas|daiso|miniso|tiktok|boutique|brecho|sport|centauro|novidades|armarinho)/],
  ['impostos', /(sefaz|receita federal|\bdarf\b|\biptu\b|\bipva\b|detran|cartorio|registro civil|\bonr\b)/],
  ['contas', /(caesb|saneamento|sabesp|neoenergia|\bceb\b|enel|cemig|energia|telecom|internet|\bgas\b)/],
  ['moradia', /(condominio residencial|caixa - habitacao|aluguel|imobiliaria)/]
];

/** Categoria de um lançamento: escolha manual, depois as suas regras, depois as gerais. */
export function categoriaDe(item, regras = []) {
  if (CATEGORIAS[item.cat]) return item.cat;
  const d = simples(item.desc).replace(/^iof de "?/, ''), t = simples(item.tipo), entrou = item.valor > 0;
  const minha = regras.find(r => d.includes(r.texto) && (!r.lado || (r.lado === '+') === entrou));
  if (minha && CATEGORIAS[minha.cat]) return minha.cat;
  if (item.fatura && /^(multa por atraso|rotativo|encargos|iof$|juros)/.test(d)) return 'juros';
  if (item.fatura && entrou) return GERAIS.find(([, re]) => re.test(d))?.[0] || 'outros';
  if (/aplicacao|resgate/.test(t)) return 'investimentos';
  if (/salario/.test(t)) return 'salario';
  if (/fatura|bradescard/.test(d) || /fatura/.test(t)) return 'cartao';
  if (/credito liberado/.test(t)) return 'proprias';
  if (/estorno|devolvid/.test(t)) return GERAIS.find(([, re]) => re.test(d))?.[0] || 'compras';
  if (entrou) return 'recebidos';
  if (/transporte/.test(t)) return 'transporte';
  if (/sefaz/.test(t)) return 'impostos';
  return GERAIS.find(([, re]) => re.test(d))?.[0] || (/^pix/.test(t) ? 'pessoas' : 'outros');
}

// ---------- Leitura do arquivo ----------
const BANCOS = { '077': 'Inter', '0260': 'Nubank', '260': 'Nubank', '341': 'Itaú', '237': 'Bradesco', '001': 'Banco do Brasil', '104': 'Caixa', '033': 'Santander' };

// O Inter manda "ESTABELECIMENTO (22 letras) CIDADE (13) BRA" em colunas fixas.
function separarLocal(bruto) {
  const t = bruto.replace(/^no estabelecimento\s+/i, '').trimEnd();
  if (t.length >= 36 && /bra$/i.test(t)) return { desc: t.slice(0, 22).replace(/\s+/g, ' ').trim(), local: t.slice(22, 35).replace(/\s+/g, ' ').trim() };
  return { desc: t.replace(/\s+bra$/i, '').replace(/\s+/g, ' ').trim(), local: null };
}
const limparDesc = d => d.replace(/(\*bus) .*/i, '$1').replace(/^"|"$/g, '').replace(/^cp\s*:\s*\d+-/i, '').replace(/^(\d{8}|\d{2} \d{3} \d{3}) /, '');

/** Lê OFX (qualquer banco) ou o CSV do Inter. Devolve { conta, itens: { '2026-12': { id: item } }, total, de, ate }. */
export function lerExtrato(texto) {
  let conta = 'Conta', lista = [];
  if (/<OFX>/i.test(texto)) {
    if (/<CREDITCARDMSGSRSV1>/i.test(texto)) return faturaOfx(texto);
    const campo = (b, t) => b.match(new RegExp(`<${t}>([^<\\r\\n]*)`, 'i'))?.[1].trim() || '';
    const id = campo(texto, 'BANKID'); conta = BANCOS[id] || campo(texto, 'ORG') || conta;
    lista = [...texto.matchAll(/<STMTTRN>([\s\S]*?)(?=<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>)/gi)].map(([, b]) => {
      const d = campo(b, 'DTPOSTED'), memo = campo(b, 'MEMO'), [tipo, resto] = memo.split(/:\s*/, 2);
      const nome = b.match(/<NAME>([^<\r\n]*)/i)?.[1] || (resto ?? memo);
      return { data: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, valor: Number(campo(b, 'TRNAMT').replace(',', '.')), tipo: resto == null && memo.length > 40 ? '' : tipo, bruto: nome };
    });
  } else {
    const ls = texto.split(/\r?\n/), topo = ls.findIndex(l => /^Data Lan.amento;/i.test(l));
    if (topo < 0) throw new Error('Não reconheci o arquivo. Use o OFX do seu banco ou o CSV do Inter.');
    conta = 'Inter';
    lista = ls.slice(topo + 1).map(l => l.split(';')).filter(c => /^\d\d\/\d\d\/\d{4}$/.test(c[0])).map(c => ({
      data: c[0].split('/').reverse().join('-'), tipo: c[1].trim(), bruto: c[2], valor: Number(c[3].replace(/\./g, '').replace(',', '.')) }));
  }
  lista = lista.filter(x => /^\d{4}-\d\d-\d\d$/.test(x.data) && Number.isFinite(x.valor) && x.valor !== 0);
  if (!lista.length) throw new Error('O arquivo não tem lançamentos.');
  if (lista[0].data > lista.at(-1).data) lista.reverse(); // sempre do mais antigo para o mais novo
  // O código vem da data, do valor e da repetição no dia. Importar o mesmo período de novo não duplica.
  const vezes = {}, itens = {};
  for (const x of lista) {
    const base = `${simples(conta).replace(/\W/g, '').slice(0, 10)}-${x.data.replace(/-/g, '')}-${x.valor < 0 ? 's' : 'e'}${Math.round(Math.abs(x.valor) * 100)}`;
    vezes[base] = (vezes[base] || 0) + 1;
    const { desc, local } = separarLocal(x.bruto);
    (itens[x.data.slice(0, 7)] ||= {})[`${base}-${vezes[base]}`] = { data: x.data, desc: /sal[aá]rio/i.test(x.tipo) ? 'Salário' : limparDesc(desc) || x.tipo, valor: r2s(x.valor), tipo: x.tipo, conta, local, cat: null };
  }
  return { conta, itens, total: lista.length, de: lista[0].data, ate: lista.at(-1).data };
}
// ---------- Faturas de cartão ----------
// Cada compra entra no gasto na data dela. O pagamento da fatura, que sai da conta, deixa de contar (ver `pagamentosDetalhados`).
const isoData = d => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
const maisDias = (iso, n) => { const [a, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10); };
const reais = t => Number(t.replace(/\./g, '').replace(',', '.'));

function faturaOfx(texto) {
  const campo = (b, t) => b.match(new RegExp(`<${t}>([^<\\r\\n]*)`, 'i'))?.[1].trim() || '';
  const cartao = BANCOS[campo(texto, 'FID')] || campo(texto, 'ORG') || 'Cartão', fecha = isoData(campo(texto, 'DTEND'));
  const lista = [...texto.matchAll(/<STMTTRN>([\s\S]*?)<\/STMTTRN>/gi)].map(([, b]) => ({ data: isoData(campo(b, 'DTPOSTED')), desc: campo(b, 'MEMO') || campo(b, 'NAME'), valor: Number(campo(b, 'TRNAMT')) }));
  return montarFatura({ cartao, fecha, venc: maisDias(fecha, 7), aberto: Math.abs(Number(campo(texto, 'BALAMT')) || 0), lista });
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
/** Fatura em PDF do Inter, já convertida em linhas de texto. */
export function faturaInter(linhas) {
  const cab = linhas.join('\n').match(/\d{4}\*{4}\d{4}\s+(\d\d)\/(\d\d)\/(\d{4})\s+R\$\s*([\d.]+,\d\d)/);
  if (!cab || !/Despesas da fatura/i.test(linhas.join('\n'))) throw new Error('Só reconheço o PDF da fatura do Inter. Nos outros bancos, use o OFX.');
  const lista = linhas.map(l => l.match(/^(\d\d) de ([a-z]{3})\.? (\d{4})\s+(.+?)\s+(\+\s*)?R\$\s*([\d.]+,\d\d)$/i)).filter(Boolean).map(([, d, m, a, desc, mais, v]) => ({
    data: `${a}-${String(MESES.indexOf(m.toLowerCase()) + 1).padStart(2, '0')}-${d}`, desc: desc.replace(/\s+-$/, ''), valor: mais ? reais(v) : -reais(v) }));
  const despesas = linhas.join('\n').match(/Despesas do m[eê]s\s+R\$\s*([\d.]+,\d\d)/);
  const soma = r2(-lista.filter(x => x.valor < 0).reduce((t, x) => t + x.valor, 0));
  if (despesas && Math.abs(soma - reais(despesas[1])) > .01) throw new Error('A soma das compras não bate com o total da fatura. Nada foi importado.');
  const venc = `${cab[3]}-${cab[2]}-${cab[1]}`;
  return montarFatura({ cartao: 'Inter', fecha: lista.map(x => x.data).sort().at(-1), venc, aberto: reais(cab[4]), lista });
}

function montarFatura({ cartao, fecha, venc, aberto, lista }) {
  if (!lista.length) throw new Error('A fatura não tem lançamentos.');
  const ehPagamento = x => x.valor > 0 && /^pagamento/i.test(x.desc), ym = venc.slice(0, 7), conta = `Cartão ${cartao}`;
  const pagamentos = lista.filter(ehPagamento).map(x => ({ data: x.data, valor: x.valor })), vezes = {}, itens = {};
  const compras = lista.filter(x => !ehPagamento(x)).reverse();
  for (const x of compras) {
    const p = x.desc.match(/\s*[-(]?\s*Parcela (\d+)(?:\/| de )(\d+)\)?/i);
    // Parcela com a data da compra original conta no mês da fatura em que foi cobrada.
    const data = p && x.data < maisDias(fecha, -45) ? fecha : x.data;
    const base = `c${simples(cartao).replace(/\W/g, '').slice(0, 10)}-${ym.replace('-', '')}-${data.replace(/-/g, '')}-${x.valor < 0 ? 's' : 'e'}${Math.round(Math.abs(x.valor) * 100)}`;
    vezes[base] = (vezes[base] || 0) + 1;
    (itens[data.slice(0, 7)] ||= {})[`${base}-${vezes[base]}`] = { data, desc: limparDesc(x.desc.replace(p?.[0], '')).replace(/^uber uber.*/i, 'Uber').trim(), valor: r2s(x.valor), tipo: conta, conta, local: null, cat: null,
      fatura: ym, parcela: p ? `${+p[1]}/${+p[2]}` : null };
  }
  // O que foi pago antes do fechamento não aparece no valor a pagar.
  const liquido = r2(-compras.reduce((t, x) => t + x.valor, 0)), antecipado = r2(Math.max(0, liquido - aberto));
  if (liquido + .05 < aberto) throw new Error(`As compras não somam o valor a pagar da fatura de ${venc.split('-').reverse().join('/')}. Nada foi importado.`);
  const fatura = { cartao, venc, aberto, antecipados: somamAte(pagamentos, antecipado) };
  return { conta, itens, total: compras.length, de: compras[0].data, ate: fecha, faturas: { [`${simples(cartao).replace(/\W/g, '')}-${ym}`]: fatura } };
}
// Quais pagamentos, somados, dão exatamente o valor antecipado.
function somamAte(ps, alvo) {
  if (alvo < .05) return [];
  for (let m = 1; m < 2 ** Math.min(ps.length, 12); m++) {
    const s = ps.filter((_, i) => m >> i & 1);
    if (Math.abs(s.reduce((t, p) => t + p.valor, 0) - alvo) < .03) return s;
  }
  return [];
}

/** Saídas da conta que pagaram uma fatura já importada. Elas não contam como gasto, porque as compras já contam. */
const memoria = new WeakMap();
export function pagamentosDetalhados(D) {
  if (memoria.has(D.extratos)) return memoria.get(D.extratos);
  const achados = new Set(), dias = (a, b) => Math.abs(new Date(a) - new Date(b)) / 864e5;
  const saidas = Object.values(D.extratos || {}).flatMap(m => Object.entries(m.itens || {})).filter(([, x]) => x.valor < 0 && !x.fatura && !/^compra/i.test(x.tipo));
  const marcar = (valor, data, folga) => {
    const c = saidas.filter(([id, x]) => !achados.has(id) && Math.abs(-x.valor - valor) < .03 && dias(x.data, data) <= folga).sort((a, b) => dias(a[1].data, data) - dias(b[1].data, data))[0];
    if (c) achados.add(c[0]);
  };
  for (const f of Object.values(D.ajustes.faturas || {})) { if (f.aberto > 0) marcar(f.aberto, f.venc, 20); f.antecipados.forEach(p => marcar(p.valor, p.data, 2)); }
  memoria.set(D.extratos, achados);
  return achados;
}

/** Parcelas que ainda vão cair: as dos cartões, lidas das faturas, e as cadastradas à mão. */
export function parcelas(D, desde) {
  const m = new Map();
  for (const x of Object.values(D.extratos || {}).flatMap(e => Object.values(e.itens || {}))) {
    if (!x.parcela) continue;
    const [n, de] = x.parcela.split('/').map(Number), k = `${x.conta}|${simples(x.desc)}|${de}|${Math.round(-x.valor)}`, a = m.get(k);
    if (!a || n > a.n) m.set(k, { nome: x.desc, onde: x.conta, valor: -x.valor, n, de, ultima: somaMes(x.fatura, de - n) });
  }
  const lista = [...m.values(), ...(D.ajustes.parcelamentos || []).map((p, i) => ({ ...p, onde: 'Fora do cartão', manual: i }))]
    .map(p => ({ ...p, faltam: meses(desde, p.ultima) })).filter(p => p.faltam > 0).sort((a, b) => a.ultima.localeCompare(b.ultima) || b.valor - a.valor);
  const ate = lista.at(-1)?.ultima, porMes = [];
  for (let ym = desde; ate && ym <= ate && porMes.length < 60; ym = somaMes(ym, 1)) porMes.push({ ym, valor: r2(lista.filter(p => p.ultima >= ym).reduce((t, p) => t + p.valor, 0)) });
  return { lista, porMes, total: r2(lista.reduce((t, p) => t + p.valor * p.faltam, 0)) };
}
const meses = (a, b) => (b.slice(0, 4) - a.slice(0, 4)) * 12 + (b.slice(5) - a.slice(5)) + 1;

export const validarFaturas = f => Object.fromEntries(Object.entries(f || {}).filter(([k, x]) => /^[\w-]{1,40}$/.test(k) && /^\d{4}-\d\d-\d\d$/.test(x?.venc) && Number.isFinite(x.aberto)).map(([k, x]) => [k, {
  cartao: String(x.cartao).slice(0, 40), venc: x.venc, aberto: x.aberto, antecipados: (x.antecipados || []).filter(p => Number.isFinite(p.valor) && /^\d{4}-\d\d-\d\d$/.test(p.data)).map(p => ({ data: p.data, valor: p.valor })) }]));
export const validarParcelamentos = l => (l || []).filter(p => typeof p?.nome === 'string' && p.nome.trim() && p.valor > 0 && /^\d{4}-(0[1-9]|1[0-2])$/.test(p.ultima)).map(p => ({ nome: p.nome.trim().slice(0, 80), valor: p.valor, ultima: p.ultima }));

const r2s = v => v < 0 ? -r2(-v) : r2(v);

// ---------- Somas ----------
export const mesesExtrato = D => Object.keys(D.extratos || {}).filter(m => Object.keys(D.extratos[m].itens || {}).length).sort();
export const itensDo = (D, ms) => ms.flatMap(m => Object.entries(D.extratos?.[m]?.itens || {}).map(([id, x]) => ({ id, ym: m, ...x, categoria: pagamentosDetalhados(D).has(id) ? 'faturapaga' : categoriaDe(x, D.ajustes.regras) })))
  .sort((a, b) => b.data.localeCompare(a.data) || a.valor - b.valor);

/** Totais de um ou mais meses. Em cada categoria de gasto, estornos e devoluções diminuem o valor. */
export function somar(itens) {
  const cats = {}, grupos = { contas: 0, dia: 0, pontual: 0, renda: 0, fora: 0 };
  for (const x of itens) {
    const g = grupoCat(x.categoria), v = g === 'renda' || g === 'fora' ? x.valor : -x.valor;
    const c = cats[x.categoria] ||= { valor: 0, n: 0 };
    c.valor += v; c.n++; grupos[g] += v;
  }
  Object.values(cats).forEach(c => { c.valor = r2s(c.valor); });
  for (const g in grupos) grupos[g] = r2s(grupos[g]);
  return { cats, ...grupos, gasto: r2s(grupos.contas + grupos.dia), sobra: r2s(grupos.renda - grupos.contas - grupos.dia - grupos.pontual) };
}

export function lugares(itens, n = 8) {
  const m = new Map();
  for (const x of itens) {
    if (grupoCat(x.categoria) !== 'dia') continue;
    const k = simples(x.desc).replace(/\W+$/, ''), l = m.get(k) || { nome: x.desc, valor: 0, n: 0 };
    l.valor = r2s(l.valor - x.valor); if (x.valor < 0) l.n++; m.set(k, l); // devolução desconta
  }
  return [...m.values()].filter(l => l.valor > 0 && l.n).sort((a, b) => b.valor - a.valor).slice(0, n);
}

export function validarExtratos(x) {
  const out = {};
  for (const [ym, m] of Object.entries(x || {})) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) throw new Error(`Mês inválido no extrato: ${ym}`);
    out[ym] = { itens: {} };
    for (const [id, i] of Object.entries(m.itens || {})) {
      if (!/^[\w-]{1,60}$/.test(id) || !/^\d{4}-\d\d-\d\d$/.test(i.data) || !Number.isFinite(i.valor)) throw new Error(`Lançamento inválido em ${ym}.`);
      const t = (v, n) => v ? String(v).slice(0, n) : null;
      out[ym].itens[id] = { data: i.data, desc: t(i.desc, 120) || '', valor: i.valor, tipo: t(i.tipo, 60) || '', conta: t(i.conta, 40) || '', local: t(i.local, 40), cat: CATEGORIAS[i.cat] ? i.cat : null,
        ...(/^\d{4}-\d\d$/.test(i.fatura) && { fatura: i.fatura, parcela: /^\d{1,3}\/\d{1,3}$/.test(i.parcela) ? i.parcela : null }) };
    }
  }
  return out;
}
export const validarRegras = l => (l || []).filter(r => r && typeof r.texto === 'string' && r.texto.trim() && CATEGORIAS[r.cat]).map(r => ({ texto: simples(r.texto).slice(0, 80), cat: r.cat, lado: ['+', '-'].includes(r.lado) ? r.lado : null }));
export const validarMetas = m => Object.fromEntries(Object.entries(m || {}).filter(([c, v]) => CATEGORIAS[c] && Number.isFinite(v) && v > 0));
