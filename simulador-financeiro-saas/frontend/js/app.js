const estadoApp = {
  dataset: null,
  responsavelAtual: "João Vitor",
  diasUteis: 22,
  mesesProjecao: 12,
  metaValor: null
};

function formatarMoeda(valor) {
  return (Number(valor) || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
  });
}

function atualizarMeta() {
  const box = document.getElementById("resultadoMetaBox");
  const sim = calcularSimulacaoFront(estadoApp.dataset, {
    diasUteis: estadoApp.diasUteis,
    mesesProjecao: estadoApp.mesesProjecao
  });
  const sobra = sim.compartilhado.sobraMensal;

  if (!estadoApp.metaValor || estadoApp.metaValor <= 0) {
    box.textContent = `Sobra mensal estimada: ${formatarMoeda(sobra)} · Em ${estadoApp.mesesProjecao} meses: ${formatarMoeda(sim.compartilhado.sobraProjetada)}.`;
    return;
  }

  if (sobra <= 0) {
    box.textContent = `Com a sobra mensal atual (${formatarMoeda(sobra)}), a meta de ${formatarMoeda(estadoApp.metaValor)} não avança positivamente.`;
    return;
  }

  const mesesNecessarios = Math.ceil(estadoApp.metaValor / sobra);
  box.textContent = `Para atingir ${formatarMoeda(estadoApp.metaValor)} com sobra de ${formatarMoeda(sobra)}/mês, você leva cerca de ${mesesNecessarios} ${mesesNecessarios === 1 ? "mês" : "meses"}.`;
}

function renderizarTudo() {
  const sim = calcularSimulacaoFront(estadoApp.dataset, {
    diasUteis: estadoApp.diasUteis,
    mesesProjecao: estadoApp.mesesProjecao
  });

  const selectResp = document.getElementById("responsavelSelect");
  const valorAnterior = selectResp.value || estadoApp.responsavelAtual;
  selectResp.innerHTML = sim.responsaveis
    .map(r => `<option value="${r}" ${r === valorAnterior ? "selected" : ""}>${r}</option>`)
    .join("");
  estadoApp.responsavelAtual = selectResp.value || sim.responsaveis[0] || "João Vitor";
  document.getElementById("responsavelBadge").textContent = estadoApp.responsavelAtual;

  renderizarFormularioDinamico(
    document.getElementById("dynamicForm"),
    estadoApp.dataset["Config-Form"],
    estadoApp.dataset["Database-Finance"],
    estadoApp.responsavelAtual,
    async (registroAtualizado) => {
      const idx = estadoApp.dataset["Database-Finance"].findIndex(
        r => (r.ID && registroAtualizado.ID && r.ID === registroAtualizado.ID) ||
             (r.Responsavel === registroAtualizado.Responsavel && r.Categoria === registroAtualizado.Categoria && r.Despesas === registroAtualizado.Despesas)
      );
      if (idx >= 0) {
        estadoApp.dataset["Database-Finance"][idx] = registroAtualizado;
      } else {
        estadoApp.dataset["Database-Finance"].push(registroAtualizado);
      }
      renderizarResultados(sim);
      atualizarMeta();
      if (obterUrlApi()) {
        try {
          await enviarPostPlanilha("salvarLancamento", registroAtualizado);
        } catch (err) {
          console.error(err);
        }
      }
    }
  );

  renderizarResultados(sim);
  renderizarExtras(sim.responsaveis);
  atualizarMeta();
}

function renderizarResultados(simAtual) {
  const sim = simAtual || calcularSimulacaoFront(estadoApp.dataset, {
    diasUteis: estadoApp.diasUteis,
    mesesProjecao: estadoApp.mesesProjecao
  });

  const container = document.getElementById("totaisContainer");
  container.innerHTML = "";

  const ind = sim.individuais[estadoApp.responsavelAtual] || { totais: {}, itens: [] };

  Object.entries(ind.totais || {}).forEach(([titulo, valor]) => {
    const card = document.createElement("div");
    card.className = "stat-card";
    card.innerHTML = `<div class="stat-title">${titulo} (${estadoApp.responsavelAtual})</div><div class="stat-value">${formatarMoeda(valor)}</div>`;
    container.appendChild(card);
  });

  const cardLivreComp = document.createElement("div");
  cardLivreComp.className = "stat-card destaque";
  cardLivreComp.innerHTML = `<div class="stat-title">Saldo livre compartilhado</div><div class="stat-value">${formatarMoeda(sim.compartilhado.saldoLivreCompartilhado)}</div>`;
  container.appendChild(cardLivreComp);

  const cardSobra = document.createElement("div");
  cardSobra.className = "stat-card destaque";
  cardSobra.innerHTML = `<div class="stat-title">Sobra compartilhada / mês</div><div class="stat-value">${formatarMoeda(sim.compartilhado.sobraMensal)}</div>`;
  container.appendChild(cardSobra);

  const tbody = document.querySelector("#itensTabela tbody");
  tbody.innerHTML = "";
  (ind.itens || []).forEach(item => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${item.ID ?? "-"}</td>
      <td>${item.Categoria}</td>
      <td>${item.Despesas || ""}</td>
      <td>${formatarMoeda(item.ValorCalculado)}</td>
    `;
    tbody.appendChild(tr);
  });
}

function renderizarExtras(responsaveis) {
  renderizarFormularioCalendario(
    document.getElementById("calendarioForm"),
    estadoApp.dataset["Config-Form-Calendario-Excecoes"],
    responsaveis,
    async (novaExcecao) => {
      estadoApp.dataset["Calendario-Excecoes"].push(novaExcecao);
      renderizarTudo();
      if (obterUrlApi()) {
        await enviarPostPlanilha("salvarExcecao", novaExcecao);
      }
    }
  );

  const calLista = document.getElementById("calendarioLista");
  const excecoes = estadoApp.dataset["Calendario-Excecoes"] || [];
  calLista.innerHTML = excecoes.length
    ? excecoes.map(e => `<div>• ${e.Data} — ${e.Responsavel} (${e["Tipo-Dia"]} ${e["Hora-Inicio"] || ""}–${e["Hora-Fim"] || ""})</div>`).join("")
    : "Nenhuma exceção cadastrada.";

  const copForm = document.getElementById("coparticipacaoForm");
  copForm.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(copForm);
    const novoCop = {
      Data: fd.get("Data"),
      Responsavel: estadoApp.responsavelAtual,
      "Valor-Total-Consulta": Number(fd.get("Valor-Total-Consulta")),
      "Percentual-Coparticipacao": Number(fd.get("Percentual-Coparticipacao")),
      Observacao: fd.get("Observacao") || ""
    };
    estadoApp.dataset["Coparticipacao"].push(novoCop);
    copForm.reset();
    renderizarTudo();
    if (obterUrlApi()) {
      await enviarPostPlanilha("salvarCoparticipacao", novoCop);
    }
  };

  const copLista = document.getElementById("coparticipacaoLista");
  const cops = estadoApp.dataset["Coparticipacao"] || [];
  copLista.innerHTML = cops.length
    ? cops.map(c => `<div>• ${c.Data} — ${c.Responsavel}: ${formatarMoeda(c["Valor-Total-Consulta"])} (${c["Percentual-Coparticipacao"]}%)</div>`).join("")
    : "Nenhuma coparticipação registrada.";
}

async function iniciarApp() {
  const apiInput = document.getElementById("apiUrlInput");
  apiInput.value = obterUrlApi();

  document.getElementById("btnConectarApi").addEventListener("click", async () => {
    salvarUrlApi(apiInput.value);
    await carregarDados();
  });

  document.getElementById("btnUsarSeed").addEventListener("click", async () => {
    salvarUrlApi("");
    apiInput.value = "";
    await carregarDados();
  });

  document.getElementById("responsavelSelect").addEventListener("change", (e) => {
    estadoApp.responsavelAtual = e.target.value;
    renderizarTudo();
  });

  document.getElementById("diasUteisInput").addEventListener("input", (e) => {
    estadoApp.diasUteis = Number(e.target.value) || 22;
    renderizarTudo();
  });

  document.getElementById("mesesProjecaoInput").addEventListener("input", (e) => {
    estadoApp.mesesProjecao = Number(e.target.value) || 12;
    renderizarTudo();
  });

  document.getElementById("metaValorInput").addEventListener("input", (e) => {
    estadoApp.metaValor = e.target.value === "" ? null : Number(e.target.value);
    atualizarMeta();
  });

  await carregarDados();
}

async function carregarDados() {
  const banner = document.getElementById("statusBanner");
  try {
    banner.textContent = "Carregando dados...";
    const resultado = await buscarDadosPlanilha();
    estadoApp.dataset = resultado.data;
    banner.textContent = resultado.origem === "sheets"
      ? "Conectado ao Google Sheets via Google Apps Script."
      : "Usando dados iniciais locais (frontend/data/seed.json). Configure a URL do Apps Script acima para sincronizar com sua planilha.";
    renderizarTudo();
  } catch (err) {
    banner.textContent = `Erro ao carregar: ${err.message}`;
  }
}

document.addEventListener("DOMContentLoaded", iniciarApp);
