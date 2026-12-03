/**
 * Motor de cálculo compartilhado (pode ser espelhado no front-end js/simulator.js).
 * Calcula valores por lançamento, horas extras via Calendario-Excecoes (>6h desconta 1h de almoço),
 * coparticipação e escopos da aba Soma (individual e compartilhado).
 */

function parseHoraParaDecimal(horaStr) {
  if (!horaStr) return null;
  const limpo = String(horaStr).trim().toLowerCase().replace("h", ":");
  const partes = limpo.split(":");
  const horas = Number(partes[0]);
  const minutos = partes.length > 1 && partes[1] !== "" ? Number(partes[1]) : 0;
  if (isNaN(horas) || isNaN(minutos)) return null;
  return horas + (minutos / 60);
}

function calcularHorasPlantaoLiquidas(horaInicio, horaFim) {
  const inicio = parseHoraParaDecimal(horaInicio);
  const fim = parseHoraParaDecimal(horaFim);
  if (inicio === null || fim === null) return 0;

  let duracao = fim - inicio;
  if (duracao < 0) duracao += 24;

  // Regra documentada em Legendas: se for mais de 6h, desconta 1h de almoço
  if (duracao > 6) {
    duracao -= 1;
  }
  return Math.max(0, Number(duracao.toFixed(2)));
}

function calcularHorasExtrasPorResponsavel(calendario, responsavel) {
  if (!Array.isArray(calendario)) return 0;
  let totalHoras = 0;

  for (let i = 0; i < calendario.length; i++) {
    const item = calendario[i];
    if (item.Responsavel !== responsavel) continue;
    if (String(item["Tipo-Dia"] || "").toUpperCase() === "PLANTAO") {
      const horas = calcularHorasPlantaoLiquidas(item["Hora-Inicio"], item["Hora-Fim"]);
      const adicional = Number(item["Adicional-HE"]) || 1;
      totalHoras += horas * adicional;
    }
  }
  return Number(totalHoras.toFixed(2));
}

function calcularCoparticipacaoPorResponsavel(coparticipacao, responsavel) {
  if (!Array.isArray(coparticipacao)) return 0;
  let totalDesconto = 0;

  for (let i = 0; i < coparticipacao.length; i++) {
    const item = coparticipacao[i];
    if (item.Responsavel !== responsavel) continue;
    const valorConsulta = Math.abs(Number(item["Valor-Total-Consulta"]) || 0);
    let pct = Number(item["Percentual-Coparticipacao"]) || 0;
    if (Math.abs(pct) > 1) pct = pct / 100;
    totalDesconto -= valorConsulta * Math.abs(pct);
  }
  return Number(totalDesconto.toFixed(2));
}

function aplicarOperacaoSecundaria(valorAtual, tipoCalc2, valorBase2) {
  if (!tipoCalc2 || valorBase2 === null || valorBase2 === undefined) return valorAtual;
  const op = String(tipoCalc2).trim().toUpperCase();
  const base2 = Number(valorBase2);
  if (isNaN(base2)) return valorAtual;

  if (op === "MULTIPLICA") return valorAtual * base2;
  if (op === "DIVISOR") return base2 !== 0 ? valorAtual / base2 : valorAtual;
  return valorAtual;
}

function categoriaCasamComPadrao(categoria, padrao) {
  const cat = String(categoria || "").trim();
  const pat = String(padrao || "").trim();
  if (!cat || !pat) return false;

  if (pat.endsWith("*")) {
    const prefixo = pat.slice(0, -1);
    return cat.startsWith(prefixo);
  }
  return cat === pat;
}

function simularCenarioCompleto(dataset, opcoes) {
  const opts = opcoes || {};
  const diasUteis = Number(opts.diasUteis) || 22;
  const mesesProjecao = Number(opts.mesesProjecao) || 1;

  const database = dataset["Database-Finance"] || [];
  const somaRegras = dataset["Soma"] || [];
  const calendario = dataset["Calendario-Excecoes"] || [];
  const coparticipacao = dataset["Coparticipacao"] || [];

  const responsaveisSet = new Set();
  database.forEach(r => {
    if (r.Responsavel && r.Responsavel !== "COMPARTILHADO") {
      responsaveisSet.add(r.Responsavel);
    }
  });
  const responsaveis = Array.from(responsaveisSet);

  const resultadosIndividuais = {};

  responsaveis.forEach(resp => {
    const itensResp = database.filter(r => r.Responsavel === resp);
    const valoresPorCategoria = {};
    const itensCalculados = [];

    // Primeira passada: cálculos diretos e baseados em referências simples
    for (let passo = 0; passo < 3; passo++) {
      itensResp.forEach(item => {
        const cat = item.Categoria;
        const tipo = String(item["Tipo-Calculo"] || "FIXO").trim().toUpperCase();
        const baseVal = item["Valor-Base"] !== null && item["Valor-Base"] !== undefined ? Number(item["Valor-Base"]) : null;
        const refTexto = String(item["Base-Referencia"] || "").trim();

        let valor = 0;

        if (cat === "Provento-Hora-Extra") {
          const horasExtra = calcularHorasExtrasPorResponsavel(calendario, resp);
          const salarioRow = itensResp.find(x => x.Categoria === "Provento-Salario");
          const salarioBase = salarioRow ? Math.abs(Number(salarioRow["Valor-Base"]) || 0) : 0;
          const valorHora = salarioBase > 0 ? salarioBase / 220 : 0;
          valor = horasExtra * valorHora;
        } else if (cat === "Desconto-Holerite-Coparticipacao") {
          const copCalc = calcularCoparticipacaoPorResponsavel(coparticipacao, resp);
          if (copCalc !== 0) {
            valor = copCalc;
          } else if (baseVal !== null) {
            const pct = Math.abs(baseVal) <= 1 && baseVal !== 0 ? baseVal : baseVal / 100;
            valor = pct < 0 ? pct * 100 : pct;
          }
        } else if (tipo === "FIXO") {
          valor = baseVal || 0;
        } else if (tipo === "DIAS-UTEIS-VR") {
          valor = (baseVal || 0) * diasUteis;
        } else if (tipo === "DIAS-UTEIS-VT") {
          const descVt = Math.abs(valoresPorCategoria["Desconto-Holerite-VT"] || 0);
          valor = ((baseVal || 0) * diasUteis) + descVt;
        } else if (tipo === "FAIXAS-INSS") {
          const refs = refTexto ? refTexto.split(",").map(s => s.trim()) : ["Provento-Salario"];
          let somaBaseInss = 0;
          refs.forEach(rName => {
            somaBaseInss += Math.abs(valoresPorCategoria[rName] || 0);
          });
          valor = calcularInssProgressivo(somaBaseInss);
        } else if (tipo === "PERCENTUAL" || tipo === "DIVISOR" || tipo === "MULTIPLICA") {
          if (refTexto && !refTexto.startsWith("Aba-")) {
            const refs = refTexto.split(",").map(s => s.trim());
            let somaRefs = 0;
            refs.forEach(rName => {
              if (valoresPorCategoria[rName] !== undefined) {
                somaRefs += Math.abs(valoresPorCategoria[rName]);
              }
            });

            if (tipo === "PERCENTUAL") {
              const taxa = baseVal || 0;
              valor = somaRefs * taxa;
            } else if (tipo === "DIVISOR") {
              const div = baseVal || 1;
              valor = div !== 0 ? somaRefs / div : 0;
            } else if (tipo === "MULTIPLICA") {
              valor = somaRefs * (baseVal || 0);
            }
          } else {
            valor = baseVal || 0;
          }
        }

        valor = aplicarOperacaoSecundaria(valor, item["Tipo-Calculo-2"], item["Valor-Base-2"]);

        // Garante sinal negativo para categorias de desconto
        if (cat.startsWith("Desconto-") && valor > 0) {
          valor = -valor;
        }

        valoresPorCategoria[cat] = Number(valor.toFixed(2));
      });
    }

    itensResp.forEach(item => {
      const cat = item.Categoria;
      itensCalculados.push({
        ID: item.ID,
        Categoria: cat,
        Despesas: item.Despesas,
        ValorCalculado: valoresPorCategoria[cat] || 0
      });
    });

    // Calcula escopos individuais da aba Soma
    const totaisIndividuais = {};
    somaRegras
      .filter(s => String(s.Responsavel || "").toLowerCase() === "individual")
      .forEach(regra => {
        const escopo = String(regra.Escopo || "");
        const parcelas = escopo.split("+").map(p => p.trim()).filter(Boolean);
        let totalEscopo = 0;

        parcelas.forEach(parc => {
          Object.keys(valoresPorCategoria).forEach(cat => {
            if (categoriaCasamComPadrao(cat, parc)) {
              const val = valoresPorCategoria[cat] || 0;
              // Se o escopo junta provento e desconto, garante que descontos abatam
              if (cat.startsWith("Desconto-") && val > 0) {
                totalEscopo -= val;
              } else {
                totalEscopo += val;
              }
            }
          });
        });

        totaisIndividuais[regra.Titulo] = Number(totalEscopo.toFixed(2));
      });

    resultadosIndividuais[resp] = {
      responsavel: resp,
      itens: itensCalculados,
      porCategoria: valoresPorCategoria,
      totais: totaisIndividuais
    };
  });

  // Cálculo compartilhado (COMPARTILHADO)
  const itensCompartilhados = database.filter(r => r.Responsavel === "COMPARTILHADO");
  let totalDescontoCasa = 0;
  const detalhesCasa = itensCompartilhados.map(item => {
    let val = item["Valor-Base"] || 0;
    val = aplicarOperacaoSecundaria(val, item["Tipo-Calculo-2"], item["Valor-Base-2"]);
    if (val > 0) val = -val;
    const arred = Number(val.toFixed(2));
    totalDescontoCasa += arred;
    return {
      ID: item.ID,
      Categoria: item.Categoria,
      Despesas: item.Despesas,
      ValorCalculado: arred
    };
  });
  totalDescontoCasa = Number(totalDescontoCasa.toFixed(2));

  let saldoLivreCompartilhado = 0;
  responsaveis.forEach(resp => {
    saldoLivreCompartilhado += resultadosIndividuais[resp].totais["Saldo livre"] || 0;
  });
  saldoLivreCompartilhado = Number(saldoLivreCompartilhado.toFixed(2));

  const sobraMensal = Number((saldoLivreCompartilhado + totalDescontoCasa).toFixed(2));
  const sobraProjetada = Number((sobraMensal * mesesProjecao).toFixed(2));

  return {
    parametros: { diasUteis, mesesProjecao },
    responsaveis,
    individuais: resultadosIndividuais,
    compartilhado: {
      itens: detalhesCasa,
      totalDescontoCasa: totalDescontoCasa,
      saldoLivreCompartilhado: saldoLivreCompartilhado,
      sobraMensal: sobraMensal,
      sobraProjetada: sobraProjetada
    }
  };
}
