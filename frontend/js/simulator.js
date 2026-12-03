const FAIXAS_INSS_PADRAO = [
  { ate: 1412.00, aliquota: 0.075 },
  { ate: 2666.68, aliquota: 0.09 },
  { ate: 4000.03, aliquota: 0.12 },
  { ate: 7786.02, aliquota: 0.14 }
];

function normalizarNumeroFront(val) {
  if (val === null || val === undefined || val === "") return null;
  if (typeof val === "number") return isNaN(val) ? null : val;
  const limpo = String(val).trim().replace(",", ".");
  const n = Number(limpo);
  return isNaN(n) ? null : n;
}

function calcularInssFront(baseCalculo) {
  const base = Math.max(0, Number(baseCalculo) || 0);
  if (base <= 0) return 0;
  let desconto = 0;
  let anterior = 0;
  for (const faixa of FAIXAS_INSS_PADRAO) {
    if (base <= anterior) break;
    const superior = Math.min(base, faixa.ate);
    desconto += Math.max(0, superior - anterior) * faixa.aliquota;
    anterior = faixa.ate;
  }
  return Number((-desconto).toFixed(2));
}

function horaParaDecimalFront(horaStr) {
  if (!horaStr) return null;
  const limpo = String(horaStr).trim().toLowerCase().replace("h", ":");
  const [h, m = "0"] = limpo.split(":");
  const hn = Number(h);
  const mn = Number(m);
  if (isNaN(hn) || isNaN(mn)) return null;
  return hn + mn / 60;
}

function horasPlantaoLiquidasFront(inicioStr, fimStr) {
  const ini = horaParaDecimalFront(inicioStr);
  const fim = horaParaDecimalFront(fimStr);
  if (ini === null || fim === null) return 0;
  let diff = fim - ini;
  if (diff < 0) diff += 24;
  if (diff > 6) diff -= 1; // Desconta 1h de almoço acima de 6h
  return Math.max(0, Number(diff.toFixed(2)));
}

function aplicarSecundarioFront(valor, tipo2, base2) {
  const b2 = normalizarNumeroFront(base2);
  if (!tipo2 || b2 === null) return valor;
  const op = String(tipo2).trim().toUpperCase();
  if (op === "MULTIPLICA") return valor * b2;
  if (op === "DIVISOR") return b2 !== 0 ? valor / b2 : valor;
  return valor;
}

function casaPadraoFront(categoria, padrao) {
  const cat = String(categoria || "").trim();
  const pat = String(padrao || "").trim();
  if (!cat || !pat) return false;
  if (pat.endsWith("*")) return cat.startsWith(pat.slice(0, -1));
  return cat === pat;
}

function chaveLancamentoFront(item) {
  return item.ID !== null && item.ID !== undefined
    ? `id:${item.ID}`
    : `novo:${item.Responsavel}:${item.Categoria}:${item.Despesas || ""}`;
}

function lancamentoMarcadoFront(valor) {
  if (valor === null || valor === undefined || valor === "") return true;
  if (typeof valor === "boolean") return valor;
  const normalizado = String(valor).trim().toLowerCase();
  return normalizado !== "false" && normalizado !== "0";
}

function calcularSimulacaoFront(dataset, opts = {}) {
  const diasUteis = Number(opts.diasUteis) || 22;
  const mesesProjecao = Number(opts.mesesProjecao) || 12;

  const databaseCompleto = dataset["Database-Finance"] || [];
  const estaSelecionado = item => lancamentoMarcadoFront(item.Check);
  const database = databaseCompleto.filter(estaSelecionado);
  const somaRegras = dataset["Soma"] || [];
  const calendario = dataset["Calendario-Excecoes"] || [];
  const coparticipacao = dataset["Coparticipacao"] || [];

  const responsaveis = Array.from(
    new Set(databaseCompleto.map(r => r.Responsavel).filter(r => r && r !== "COMPARTILHADO"))
  );
  const responsaveisIncluidos = new Set(opts.responsaveisIncluidos || responsaveis);

  const individuais = {};

  responsaveis.forEach(resp => {
    const todosItensResp = databaseCompleto.filter(r => r.Responsavel === resp);
    const itensResp = database.filter(r => r.Responsavel === resp);
    let porCategoria = {};
    const valoresPorLancamento = new Map();

    const horasExtra = calendario
      .filter(c => c.Responsavel === resp && String(c["Tipo-Dia"] || "").toUpperCase() === "PLANTAO")
      .reduce((acc, c) => acc + horasPlantaoLiquidasFront(c["Hora-Inicio"], c["Hora-Fim"]) * (Number(c["Adicional-HE"]) || 1), 0);

    const copCalc = coparticipacao
      .filter(c => c.Responsavel === resp)
      .reduce((acc, c) => {
        const v = Math.abs(normalizarNumeroFront(c["Valor-Total-Consulta"]) || 0);
        let pct = normalizarNumeroFront(c["Percentual-Coparticipacao"]) || 0;
        if (Math.abs(pct) > 1) pct = pct / 100;
        return acc - v * Math.abs(pct);
      }, 0);

    for (let passo = 0; passo < 3; passo++) {
      const categoriasPasso = { ...porCategoria };
      const categoriasRecalculadas = new Set();
      const categoriasSelecionadas = new Set(itensResp.map(item => item.Categoria));
      todosItensResp.forEach(item => {
        if (!categoriasSelecionadas.has(item.Categoria)) categoriasPasso[item.Categoria] = 0;
      });

      itensResp.forEach(item => {
        const cat = item.Categoria;
        const tipo = String(item["Tipo-Calculo"] || "FIXO").trim().toUpperCase();
        const baseVal = normalizarNumeroFront(item["Valor-Base"]);
        const refTexto = String(item["Base-Referencia"] || "").trim();

        let valor = 0;

        if (cat === "Provento-Hora-Extra") {
          const salRow = itensResp.find(x => x.Categoria === "Provento-Salario");
          let salBase = 0;
          if (salRow) {
            const b1 = normalizarNumeroFront(salRow["Valor-Base"]) || 0;
            salBase = Math.abs(aplicarSecundarioFront(b1, salRow["Tipo-Calculo-2"], salRow["Valor-Base-2"]));
          }
          valor = horasExtra * (salBase > 0 ? salBase / 220 : 0);
        } else if (cat === "Desconto-Holerite-Coparticipacao") {
          if (copCalc !== 0) {
            valor = copCalc;
          } else if (baseVal !== null) {
            valor = baseVal;
          }
        } else if (tipo === "FIXO") {
          valor = baseVal || 0;
        } else if (tipo === "DIAS-UTEIS-VR") {
          valor = (baseVal || 0) * diasUteis;
        } else if (tipo === "DIAS-UTEIS-VT") {
          const descVt = Math.abs(categoriasPasso["Desconto-Holerite-VT"] || 0);
          valor = ((baseVal || 0) * diasUteis) + descVt;
        } else if (tipo === "FAIXAS-INSS") {
          const refs = refTexto ? refTexto.split(",").map(s => s.trim()) : ["Provento-Salario"];
          const somaBase = refs.reduce((acc, rName) => acc + Math.abs(categoriasPasso[rName] || 0), 0);
          valor = calcularInssFront(somaBase);
        } else if (tipo === "PERCENTUAL" || tipo === "DIVISOR" || tipo === "MULTIPLICA") {
          if (refTexto && !refTexto.startsWith("Aba-")) {
            const refs = refTexto.split(",").map(s => s.trim());
            const somaRefs = refs.reduce((acc, rName) => acc + Math.abs(categoriasPasso[rName] || 0), 0);
            if (tipo === "PERCENTUAL") valor = somaRefs * (baseVal || 0);
            else if (tipo === "DIVISOR") valor = (baseVal || 1) !== 0 ? somaRefs / (baseVal || 1) : 0;
            else if (tipo === "MULTIPLICA") valor = somaRefs * (baseVal || 0);
          } else {
            valor = baseVal || 0;
          }
        }

        valor = aplicarSecundarioFront(valor, item["Tipo-Calculo-2"], item["Valor-Base-2"]);
        if (cat.startsWith("Desconto-") && valor > 0) valor = -valor;
        if (!categoriasRecalculadas.has(cat)) {
          categoriasPasso[cat] = 0;
          categoriasRecalculadas.add(cat);
        }
        valor = Number(valor.toFixed(2));
        categoriasPasso[cat] = Number(((categoriasPasso[cat] || 0) + valor).toFixed(2));
        valoresPorLancamento.set(chaveLancamentoFront(item), valor);
      });
      porCategoria = categoriasPasso;
    }

    const totais = {};
    somaRegras
      .filter(s => String(s.Responsavel || "").toLowerCase() === "individual")
      .forEach(regra => {
        const parcelas = String(regra.Escopo || "").split("+").map(p => p.trim()).filter(Boolean);
        let somaEscopo = 0;
        parcelas.forEach(parc => {
          Object.keys(porCategoria).forEach(cat => {
            if (casaPadraoFront(cat, parc)) {
              const v = porCategoria[cat] || 0;
              somaEscopo += (cat.startsWith("Desconto-") && v > 0) ? -v : v;
            }
          });
        });
        totais[regra.Titulo] = Number(somaEscopo.toFixed(2));
      });

    const itens = todosItensResp.map(item => ({
      ID: item.ID,
      Responsavel: item.Responsavel,
      Categoria: item.Categoria,
      Despesas: item.Despesas,
      Check: item.Check,
      ValorCalculado: estaSelecionado(item)
        ? valoresPorLancamento.get(chaveLancamentoFront(item)) || 0
        : 0,
      Incluido: estaSelecionado(item)
    }));

    individuais[resp] = { responsavel: resp, porCategoria, totais, itens };
  });

  const casaItens = databaseCompleto.filter(r => r.Responsavel === "COMPARTILHADO");
  let totalDescontoCasa = 0;
  const detalhesCasa = casaItens.map(item => {
    let v = estaSelecionado(item) ? normalizarNumeroFront(item["Valor-Base"]) || 0 : 0;
    if (estaSelecionado(item)) {
      v = aplicarSecundarioFront(v, item["Tipo-Calculo-2"], item["Valor-Base-2"]);
      if (v > 0) v = -v;
    }
    const arred = Number(v.toFixed(2));
    totalDescontoCasa += arred;
    return {
      ID: item.ID,
      Responsavel: item.Responsavel,
      Categoria: item.Categoria,
      Despesas: item.Despesas,
      Check: item.Check,
      ValorCalculado: arred,
      Incluido: estaSelecionado(item)
    };
  });
  totalDescontoCasa = Number(totalDescontoCasa.toFixed(2));

  const saldoLivreCompartilhado = Number(
    responsaveis
      .filter(r => responsaveisIncluidos.has(r))
      .reduce((acc, r) => acc + (individuais[r]?.totais["Saldo livre"] || 0), 0)
      .toFixed(2)
  );
  const sobraMensal = Number((saldoLivreCompartilhado + totalDescontoCasa).toFixed(2));
  const sobraProjetada = Number((sobraMensal * mesesProjecao).toFixed(2));

  return {
    responsaveis,
    individuais,
    compartilhado: {
      itens: detalhesCasa,
      totalDescontoCasa,
      saldoLivreCompartilhado,
      sobraMensal,
      sobraProjetada
    }
  };
}
