/**
 * Tabela de faixas progressivas do INSS configurável no Apps Script.
 * Ajuste limites superiores (ate) e alíquotas (aliquota) quando houver atualização legal.
 */
const INSS_FAIXAS = [
  { ate: 1412.00, aliquota: 0.075 },
  { ate: 2666.68, aliquota: 0.09 },
  { ate: 4000.03, aliquota: 0.12 },
  { ate: 7786.02, aliquota: 0.14 }
];

function calcularInssProgressivo(baseCalculo) {
  const base = Math.max(0, Number(baseCalculo) || 0);
  if (base <= 0) return 0;

  let descontoTotal = 0;
  let faixaAnterior = 0;

  for (let i = 0; i < INSS_FAIXAS.length; i++) {
    const faixa = INSS_FAIXAS[i];
    if (base <= faixaAnterior) break;

    const limiteSuperior = Math.min(base, faixa.ate);
    const baseNaFaixa = Math.max(0, limiteSuperior - faixaAnterior);
    descontoTotal += baseNaFaixa * faixa.aliquota;
    faixaAnterior = faixa.ate;
  }

  return Number((-descontoTotal).toFixed(2));
}
