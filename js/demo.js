// Dados fictícios do modo demonstração, montados em relação ao mês de hoje.
import { somaMes, mesDe } from './calculo.js';

export function dadosDemo(hoje = new Date()) {
  const atual = mesDe(hoje), meses = {};
  const valores = {
    Aluguel: [1800, 1800, 1800, 1800, 1800], Condomínio: [420, 420, 420, 420, 420],
    Água: [71.2, 68.9, 74.35, 80.1, null], Luz: [143.8, 151.22, 188.4, 176.05, null],
    Internet: [109.9, 109.9, 109.9, 109.9, 109.9], 'Cartão principal': [1312.4, 1540.75, 1238.6, 1702.18, 1455.3],
    'Cartão reserva': [280, 312.5, 190.45, 265.9, null], Dentista: [null, 350, null, null, null], 'Seguro do carro': [null, null, null, 890, null]
  };
  const metodos = ['Pix', 'Boleto', 'Inter', 'Nubank'];
  for (let i = 0; i < 5; i++) {
    const ym = somaMes(atual, i - 4), contas = {};
    Object.entries(valores).forEach(([nome, v], k) => {
      if (k > 6 && v[i] == null) return;
      const pago = i < 4 || k < 2;
      contas[`c${String(k).padStart(2, '0')}`] = { nome, valor: v[i], pago, metodo: pago ? metodos[(k + (k > 4 ? i : 0)) % 4] : null,
        pagoEm: pago ? new Date(`${ym}-0${3 + (k % 6)}T10:2${k % 10}:00`).toISOString() : null, ordem: k };
    });
    meses[ym] = { contas };
  }
  // Extrato fictício dos mesmos meses, sempre igual a cada visita.
  let semente = 7;
  const sorte = () => (semente = semente * 16807 % 2147483647) / 2147483647;
  const lugares = [['Supermercado Central', 60, 180, 5], ['Padaria da Praça', 9, 35, 6], ['Ifd*Cantina do Zé', 38, 92, 5], ['Uber *Trip', 11, 34, 7], ['Posto Avenida', 90, 160, 2], ['Pet Amigo', 45, 190, 1], ['Drogaria Saúde', 18, 85, 2],
    ['Burger da Esquina', 28, 74, 4], ['Ferragens União', 22, 210, 1], ['Steam Games', 25, 120, 1], ['Netflix', 44.9, 44.9, 1], ['Cinema Plaza', 36, 72, 1], ['Loja Horizonte', 49, 180, 1]];
  const extratos = {}, dias = hoje.getDate();
  for (let i = 0; i < 5; i++) {
    const ym = somaMes(atual, i - 4), itens = {}, fim = i === 4 ? dias : 28;
    let k = 0;
    const por = (dia, desc, valor, tipo) => { if (dia <= fim) itens[`demo-${ym}-${k++}`] = { data: `${ym}-${String(dia).padStart(2, '0')}`, desc, valor: Math.round(valor * 100) / 100, tipo, conta: 'Demonstração', local: null, cat: null }; };
    por(5, 'Salário', 6200, 'Salário recebido'); por(3, 'Condominio Residencial Sol', -420, 'Pagamento de Título'); por(3, 'Aluguel Imobiliaria Lar', -1800, 'Pagamento de Título');
    por(8, 'Pagamento fatura', -valores['Cartão principal'][i], 'Pagamento efetuado'); por(9, 'Cia de Energia', -(valores.Luz[i] || 160), 'Pagamento'); por(12, 'Cdb Reserva', -400, 'Aplicação');
    lugares.forEach(([nome, a, b, n]) => { for (let j = 0; j < n; j++) por(1 + Math.floor(sorte() * 28), nome, -(a + sorte() * (b - a)), 'Compra no débito'); });
    if (i === 2) por(17, 'Loja dos Colchões', -1890, 'Pix enviado'), itens[`demo-${ym}-${k - 1}`].cat = 'pontual';
    if (Object.keys(itens).length) extratos[ym] = { itens };
  }
  return { ficticio: true, meses, extratos, ajustes: { fixas: [{ nome: 'Aluguel', valor: 1800 }, { nome: 'Condomínio', valor: 420 }], metodos: ['Inter', 'Nubank', 'Boleto', 'Pix'], regras: [], metas: {}, salario: 6200, categorias: {}, parcelamentos: [{ nome: 'Notebook', valor: 210, ultima: somaMes(atual, 4) }], tetos: [
    ['lazer', 'Lazer', 'lazer', ['restaurantes', 'delivery', 'lazer'], 500, 'semana'], ['uber', 'Uber', 'uber', ['uber'], 120, 'mes'], ['mercado', 'Mercado', 'mercado', ['mercado'], 700, 'mes'],
    ['moradia', 'Moradia', 'casa', ['moradia', 'impostos'], 2300, 'fixo'], ['contas', 'Água, luz e internet', 'luz', ['contas'], 220, 'fixo'], ['pets', 'Pets', 'pet', ['pet'], 100, 'mes'],
    ['transporte', 'Transporte', 'transporte', ['transporte'], 320, 'mes'], ['compras', 'Compras', 'compras', ['compras'], 200, 'mes'], ['saude', 'Saúde e cuidados', 'saude', ['saude', 'beleza'], 150, 'mes'],
    ['assinaturas', 'Assinaturas', 'assinaturas', ['online'], 60, 'mes'], ['jogos', 'Jogos', 'jogos', ['jogos'], 80, 'mes']
  ].map(([id, nome, icone, cats, valor, ritmo]) => ({ id, nome, icone, cats, valor, ritmo })) } };
}
