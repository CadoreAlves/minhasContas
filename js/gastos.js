// Extrato do banco: leitura do arquivo, categorias e somas. Sem tela e sem banco de dados.
// item = { data: '2026-12-15', desc, valor (negativo = saiu), tipo, conta, local, cat (só quando escolhida à mão) }
import { r2 } from './calculo.js';

// grupo: contas e dia = gasto; pontual = gasto grande e raro; renda = entrou; fora = não é gasto nem renda
export const CATEGORIAS = {
  moradia: ['Moradia', 'contas'], contas: ['Água, luz e internet', 'contas'], cartao: ['Fatura de cartão', 'contas'], impostos: ['Impostos e taxas', 'contas'],
  mercado: ['Mercado', 'dia'], restaurantes: ['Restaurantes e lanches', 'dia'], delivery: ['iFood e delivery', 'dia'], transporte: ['Transporte', 'dia'],
  pet: ['Pet shop', 'dia'], saude: ['Saúde e farmácia', 'dia'], beleza: ['Beleza e cuidados', 'dia'], compras: ['Roupas e compras', 'dia'],
  casa: ['Casa e construção', 'dia'], lazer: ['Lazer e passeios', 'dia'], jogos: ['Jogos', 'dia'], online: ['Assinaturas e serviços', 'dia'],
  pessoas: ['Pix para pessoas', 'dia'], outros: ['A classificar', 'dia'],
  viagem: ['Viagem', 'pontual'], pontual: ['Gastos pontuais', 'pontual'],
  salario: ['Salário', 'renda'], trabalhos: ['Outros trabalhos', 'renda'], recebidos: ['Pix recebidos', 'renda'],
  proprias: ['Entre minhas contas', 'fora'], investimentos: ['Investimentos', 'fora']
};
export const nomeCat = c => (CATEGORIAS[c] || CATEGORIAS.outros)[0];
export const grupoCat = c => (CATEGORIAS[c] || CATEGORIAS.outros)[1];

export const simples = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

// Regras gerais. As suas (lugares do bairro, pessoas) ficam em Ajustes > dados, nunca aqui.
const GERAIS = [
  ['investimentos', /\b(cdb|lci|lca|tesouro direto|porquinho|fundo de inv)/], ['delivery', /^(ifd\*|ifood|rappi|ze delivery)|\bifood/],
  ['transporte', /\b(uber|99 ?(app|pop|tecnologia)|cabify|metro|mobilida|onibus|posto|shell|ipiranga|estacionamento|izy ?pass|sem parar|auto ?posto|combust)/],
  ['mercado', /(supermerc|mercado\b|atacad|atacarejo|carrefour|pao de acucar|assai|hortifrut|hortfrut|hortfruit|sacolao|varejao|frutaria|acougue|carnes\b|frios\b|big box|mercearia|panificadora|padaria)/],
  ['pet', /((^|[ *])pets?|petz|cobasi|veterin|vet\b|petlove)/],
  ['saude', /(drogari|drogasil|farmac|farma\b|pague menos|droga raia|clinica|laborat|odonto|\botica|optometria|psico|terapia)/],
  ['beleza', /(barbearia|salao|cabelei|boticario|natura\b|sephora|cosmetic|maquiag|academia|manicure)/],
  ['lazer', /(cinema|cinemark|cinepolis|kinoplex|ingresso|teatro|livraria|museu|parque|center park|entretenimento)/],
  ['jogos', /(steam|playstation|nintendo|xbox|epic games|nuuvem|riot|blizzard|geek)/],
  ['online', /(netflix|spotify|amazon prime|youtube|google|apple\.com|microsoft|adobe|openai|hostinger|telefonica|vivo\b|claro\b|\btim\b)/],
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
  const d = simples(item.desc), t = simples(item.tipo), entrou = item.valor > 0;
  const minha = regras.find(r => d.includes(r.texto) && (!r.lado || (r.lado === '+') === entrou));
  if (minha && CATEGORIAS[minha.cat]) return minha.cat;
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
    if (/<CREDITCARDMSGSRSV1>/i.test(texto)) throw new Error('Este arquivo é uma fatura de cartão. Por enquanto, só o extrato da conta pode ser importado.');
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
const r2s = v => v < 0 ? -r2(-v) : r2(v);

// ---------- Somas ----------
export const mesesExtrato = D => Object.keys(D.extratos || {}).filter(m => Object.keys(D.extratos[m].itens || {}).length).sort();
export const itensDo = (D, ms) => ms.flatMap(m => Object.entries(D.extratos?.[m]?.itens || {}).map(([id, x]) => ({ id, ym: m, ...x, categoria: categoriaDe(x, D.ajustes.regras) })))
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
      out[ym].itens[id] = { data: i.data, desc: t(i.desc, 120) || '', valor: i.valor, tipo: t(i.tipo, 60) || '', conta: t(i.conta, 40) || '', local: t(i.local, 40), cat: CATEGORIAS[i.cat] ? i.cat : null };
    }
  }
  return out;
}
export const validarRegras = l => (l || []).filter(r => r && typeof r.texto === 'string' && r.texto.trim() && CATEGORIAS[r.cat]).map(r => ({ texto: simples(r.texto).slice(0, 80), cat: r.cat, lado: ['+', '-'].includes(r.lado) ? r.lado : null }));
export const validarMetas = m => Object.fromEntries(Object.entries(m || {}).filter(([c, v]) => CATEGORIAS[c] && Number.isFinite(v) && v > 0));
