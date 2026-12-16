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
  return { meses, ajustes: { fixas: [{ nome: 'Aluguel', valor: 1800 }, { nome: 'Condomínio', valor: 420 }], metodos: ['Inter', 'Nubank', 'Boleto', 'Pix'] } };
}
