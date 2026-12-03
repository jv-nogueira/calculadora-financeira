const estadoApp = {
  dataset: null,
  origem: "seed",
  responsaveisExcluidos: [],
  responsaveisForaDoCalculo: new Set(),
  lancamentosPendentes: new Map(),
  excecoesPendentes: [],
  coparticipacoesPendentes: [],
  responsaveisEditando: new Set(),
  diasUteis: 22,
  mesesProjecao: 12,
  metaValor: null,
  salvando: false,
  carregando: false
};

function formatarMoeda(valor) {
  return (Number(valor) || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
  });
}

function definirStatus(mensagem, tipo = "info") {
  const banner = document.getElementById("statusBanner");
  banner.textContent = mensagem;
  banner.dataset.kind = tipo;
}

function bloquearEdicao(bloqueada) {
  document.getElementById("responsaveisContainer").inert = bloqueada;
  document.querySelectorAll(".collapsible-panel").forEach(painel => {
    painel.inert = bloqueada;
  });
  document.getElementById("btnAtualizar").disabled = bloqueada;
}

function contarAlteracoesPendentes() {
  return estadoApp.lancamentosPendentes.size +
    estadoApp.responsaveisExcluidos.length +
    estadoApp.excecoesPendentes.length +
    estadoApp.coparticipacoesPendentes.length;
}

function atualizarBotaoSalvar() {
  const total = contarAlteracoesPendentes();
  const botao = document.getElementById("btnSalvar");
  const contador = document.getElementById("pendingCount");
  contador.textContent = total ? `(${total})` : "";
  botao.disabled = total === 0 || estadoApp.salvando || estadoApp.carregando;
}

function atualizarStatusPendencias() {
  const total = contarAlteracoesPendentes();
  if (total > 0 && !estadoApp.salvando) {
    definirStatus(`${total} alteração(ões) pendente(s). Salve para enviar à planilha.`, "pending");
  }
}

function limparAlteracoesPendentes() {
  estadoApp.lancamentosPendentes.clear();
  estadoApp.responsaveisExcluidos = [];
  estadoApp.excecoesPendentes = [];
  estadoApp.coparticipacoesPendentes = [];
  estadoApp.responsaveisEditando.clear();
}

function obterResponsaveis(sim) {
  return [...sim.responsaveis].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

function criarResumoCard(rotulo, valor, destaque = false) {
  const card = document.createElement("div");
  card.className = destaque ? "summary-card primary" : "summary-card";

  const label = document.createElement("span");
  label.className = "summary-label";
  label.textContent = rotulo;

  const value = document.createElement("strong");
  value.className = "summary-value";
  value.textContent = formatarMoeda(valor);

  card.append(label, value);
  return card;
}

function renderizarResumo(sim) {
  const container = document.getElementById("sharedSummary");
  container.replaceChildren(
    criarResumoCard("Saldo livre dos responsáveis selecionados", sim.compartilhado.saldoLivreCompartilhado, true),
    criarResumoCard("Despesas compartilhadas", sim.compartilhado.totalDescontoCasa),
    criarResumoCard("Sobra mensal", sim.compartilhado.sobraMensal, true),
    criarResumoCard(`Projeção em ${estadoApp.mesesProjecao} meses`, sim.compartilhado.sobraProjetada)
  );
}

function criarCelula(texto, tag = "td") {
  const celula = document.createElement(tag);
  celula.textContent = texto === null || texto === undefined || texto === "" ? "-" : String(texto);
  return celula;
}

function encontrarRegistro(database, atualizado) {
  return database.findIndex(registro => {
    if (atualizado.ID !== null && atualizado.ID !== undefined) {
      return String(registro.ID) === String(atualizado.ID);
    }
    return registro.Responsavel === atualizado.Responsavel &&
      registro.Categoria === atualizado.Categoria &&
      registro.Despesas === atualizado.Despesas;
  });
}

function chaveRegistro(registro) {
  return registro.ID !== null && registro.ID !== undefined
    ? `id:${registro.ID}`
    : `novo:${registro.Responsavel}:${registro.Categoria}:${registro.Despesas || ""}`;
}

function registrarAlteracaoLancamento(registroAtualizado) {
  const database = estadoApp.dataset["Database-Finance"];
  const idx = encontrarRegistro(database, registroAtualizado);
  const registro = idx >= 0
    ? { ...database[idx], ...registroAtualizado }
    : { ...registroAtualizado };

  if (idx >= 0) database[idx] = registro;
  else database.push(registro);

  estadoApp.lancamentosPendentes.set(chaveRegistro(registro), registro);
  renderizarSimulacao();
  atualizarBotaoSalvar();
  atualizarStatusPendencias();
}

function criarMetricCard(titulo, valor, destaque = false) {
  const card = document.createElement("div");
  card.className = destaque ? "metric free-balance" : "metric";

  const label = document.createElement("span");
  label.className = "metric-label";
  label.textContent = titulo;

  const value = document.createElement("strong");
  value.className = "metric-value";
  value.textContent = formatarMoeda(valor);

  card.append(label, value);
  return card;
}

function renderizarItensResponsavel(tbody, itens) {
  tbody.replaceChildren();
  itens.forEach(item => {
    const row = document.createElement("tr");
    row.append(
      criarCelula(item.Categoria),
      criarCelula(item.Despesas),
      criarCelula(formatarMoeda(item.ValorCalculado))
    );
    tbody.appendChild(row);
  });
}

function opcoesCalculo() {
  const responsaveis = new Set(
    (estadoApp.dataset["Database-Finance"] || [])
      .map(registro => registro.Responsavel)
      .filter(responsavel => responsavel && responsavel !== "COMPARTILHADO")
  );
  return {
    diasUteis: estadoApp.diasUteis,
    mesesProjecao: estadoApp.mesesProjecao,
    responsaveisIncluidos: [...responsaveis].filter(
      responsavel => !estadoApp.responsaveisForaDoCalculo.has(responsavel)
    )
  };
}

function renderizarFormularioResponsavel(form, responsavel) {
  renderizarFormularioDinamico(
    form,
    estadoApp.dataset["Config-Form"],
    estadoApp.dataset["Database-Finance"],
    responsavel,
    registrarAlteracaoLancamento
  );
}

function removerResponsavelLocal(responsavel) {
  estadoApp.responsaveisForaDoCalculo.delete(responsavel);
  estadoApp.dataset["Database-Finance"] = estadoApp.dataset["Database-Finance"]
    .filter(registro => registro.Responsavel !== responsavel);
  estadoApp.dataset["Calendario-Excecoes"] = estadoApp.dataset["Calendario-Excecoes"]
    .filter(registro => registro.Responsavel !== responsavel);
  estadoApp.dataset.Coparticipacao = estadoApp.dataset.Coparticipacao
    .filter(registro => registro.Responsavel !== responsavel);

  for (const [key, registro] of estadoApp.lancamentosPendentes.entries()) {
    if (registro.Responsavel === responsavel) estadoApp.lancamentosPendentes.delete(key);
  }

  estadoApp.excecoesPendentes = estadoApp.excecoesPendentes
    .filter(registro => registro.Responsavel !== responsavel);
  estadoApp.coparticipacoesPendentes = estadoApp.coparticipacoesPendentes
    .filter(registro => registro.Responsavel !== responsavel);
}

function excluirResponsavel(responsavel) {
  const confirmado = window.confirm(
    `Excluir "${responsavel}"? Ao clicar em Salvar, todos os dados deste responsável serão apagados permanentemente das abas Database-Finance, Calendario-Excecoes e Coparticipacao.`
  );
  if (!confirmado) return;

  estadoApp.responsaveisExcluidos.push(responsavel);
  estadoApp.responsaveisEditando.delete(responsavel);
  removerResponsavelLocal(responsavel);
  renderizarTudo();
  atualizarBotaoSalvar();
  atualizarStatusPendencias();
}

function criarCardResponsavel(responsavel, dados, template, index) {
  const card = document.importNode(template.content, true).firstElementChild;
  const editor = card.querySelector(".card-editor");
  const form = card.querySelector(".dynamic-form");
  const editing = estadoApp.responsaveisEditando.has(responsavel);

  card.querySelector(".responsavel-name").textContent = responsavel;
  card.querySelector(".responsavel-totais").replaceChildren();

  const totais = Object.entries(dados.totais || {});
  const saldoLivre = totais.find(([titulo]) => titulo === "Saldo livre");
  if (saldoLivre) {
    card.querySelector(".responsavel-totais").append(
      criarMetricCard(saldoLivre[0], saldoLivre[1], true)
    );
  }

  totais
    .filter(([titulo]) => titulo !== "Saldo livre")
    .forEach(([titulo, valor]) => {
      card.querySelector(".responsavel-totais").append(criarMetricCard(titulo, valor));
    });

  const itens = dados.itens || [];
  renderizarItensResponsavel(
    card.querySelector(".responsavel-itens-body"),
    itens.filter(item => !String(item.Categoria || "").startsWith("Patronal"))
  );
  renderizarItensResponsavel(
    card.querySelector(".patronal-itens-body"),
    itens.filter(item => String(item.Categoria || "").startsWith("Patronal"))
  );
  const incluirNoCalculo = card.querySelector(".responsavel-incluir");
  incluirNoCalculo.checked = !estadoApp.responsaveisForaDoCalculo.has(responsavel);
  incluirNoCalculo.setAttribute("aria-label", `Incluir ${responsavel} no cálculo geral`);
  incluirNoCalculo.addEventListener("change", () => {
    if (incluirNoCalculo.checked) estadoApp.responsaveisForaDoCalculo.delete(responsavel);
    else estadoApp.responsaveisForaDoCalculo.add(responsavel);
    renderizarSimulacao();
  });
  editor.hidden = !editing;
  renderizarFormularioResponsavel(form, responsavel);

  const editButton = card.querySelector(".btn-editar");
  editButton.setAttribute("aria-expanded", String(editing));
  editButton.setAttribute("aria-label", `Editar ${responsavel}`);
  editButton.addEventListener("click", () => {
    if (estadoApp.responsaveisEditando.has(responsavel)) {
      estadoApp.responsaveisEditando.delete(responsavel);
    } else {
      estadoApp.responsaveisEditando.add(responsavel);
    }
    renderizarSimulacao();
  });

  const deleteButton = card.querySelector(".btn-excluir");
  deleteButton.setAttribute("aria-label", `Excluir ${responsavel}`);
  deleteButton.addEventListener("click", () => excluirResponsavel(responsavel));

  card.querySelector(".responsavel-itens").open = true;
  card.dataset.cardIndex = String(index);
  return card;
}

function renderizarComparativo(sim) {
  const container = document.getElementById("responsaveisContainer");
  const emptyState = document.getElementById("emptyState");
  const template = document.getElementById("responsavelTemplate");
  const responsaveis = obterResponsaveis(sim);

  container.replaceChildren();
  emptyState.hidden = responsaveis.length > 0;

  responsaveis.forEach((responsavel, index) => {
    const dados = sim.individuais[responsavel];
    if (dados) container.appendChild(criarCardResponsavel(responsavel, dados, template, index));
  });
}

function atualizarMeta(simAtual) {
  const sim = simAtual || calcularSimulacaoFront(estadoApp.dataset, opcoesCalculo());
  const box = document.getElementById("resultadoMetaBox");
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

function renderizarLista(container, itens, formatarItem, vazio) {
  container.replaceChildren();
  if (!itens.length) {
    container.textContent = vazio;
    return;
  }

  itens.forEach(item => {
    const linha = document.createElement("div");
    linha.textContent = formatarItem(item);
    container.appendChild(linha);
  });
}

function renderizarExtras(responsaveis) {
  renderizarFormularioCalendario(
    document.getElementById("calendarioForm"),
    estadoApp.dataset["Config-Form-Calendario-Excecoes"],
    responsaveis,
    novaExcecao => {
      estadoApp.dataset["Calendario-Excecoes"].push(novaExcecao);
      estadoApp.excecoesPendentes.push(novaExcecao);
      renderizarTudo();
      atualizarBotaoSalvar();
      atualizarStatusPendencias();
    }
  );

  renderizarLista(
    document.getElementById("calendarioLista"),
    estadoApp.dataset["Calendario-Excecoes"] || [],
    item => `${item.Data} — ${item.Responsavel} (${item["Tipo-Dia"]} ${item["Hora-Inicio"] || ""}–${item["Hora-Fim"] || ""})`,
    "Nenhuma exceção cadastrada."
  );

  const copForm = document.getElementById("coparticipacaoForm");
  const responsavelSelect = copForm.querySelector('select[name="Responsavel"]');
  const responsavelAnterior = responsavelSelect.value;
  responsavelSelect.replaceChildren();
  responsaveis.forEach(responsavel => {
    const option = document.createElement("option");
    option.value = responsavel;
    option.textContent = responsavel;
    responsavelSelect.appendChild(option);
  });
  if (responsaveis.includes(responsavelAnterior)) responsavelSelect.value = responsavelAnterior;

  copForm.onsubmit = event => {
    event.preventDefault();
    const formData = new FormData(copForm);
    const novaCoparticipacao = {
      Data: formData.get("Data"),
      Responsavel: formData.get("Responsavel"),
      "Valor-Total-Consulta": Number(formData.get("Valor-Total-Consulta")),
      "Percentual-Coparticipacao": Number(formData.get("Percentual-Coparticipacao")),
      Observacao: formData.get("Observacao") || ""
    };

    estadoApp.dataset.Coparticipacao.push(novaCoparticipacao);
    estadoApp.coparticipacoesPendentes.push(novaCoparticipacao);
    copForm.reset();
    renderizarTudo();
    atualizarBotaoSalvar();
    atualizarStatusPendencias();
  };

  renderizarLista(
    document.getElementById("coparticipacaoLista"),
    estadoApp.dataset.Coparticipacao || [],
    item => `${item.Data} — ${item.Responsavel}: ${formatarMoeda(item["Valor-Total-Consulta"])} (${item["Percentual-Coparticipacao"]}%)`,
    "Nenhuma coparticipação registrada."
  );
}

function renderizarSimulacao() {
  if (!estadoApp.dataset) return;

  const sim = calcularSimulacaoFront(estadoApp.dataset, {
    ...opcoesCalculo()
  });

  renderizarResumo(sim);
  renderizarComparativo(sim);
  atualizarMeta(sim);
  return sim;
}

function renderizarTudo() {
  const sim = renderizarSimulacao();
  if (!sim) return;
  renderizarExtras(obterResponsaveis(sim));
}

function limparDatasetParaUsoLocal() {
  estadoApp.dataset["Database-Finance"] = estadoApp.dataset["Database-Finance"] || [];
  estadoApp.dataset["Calendario-Excecoes"] = estadoApp.dataset["Calendario-Excecoes"] || [];
  estadoApp.dataset.Coparticipacao = estadoApp.dataset.Coparticipacao || [];
}

async function carregarDados(confirmarDescarte = true) {
  if (estadoApp.salvando || estadoApp.carregando) return;

  if (contarAlteracoesPendentes() && confirmarDescarte) {
    const confirmou = window.confirm("Atualizar os dados descartará as alterações ainda não salvas. Deseja continuar?");
    if (!confirmou) return;
  }

  estadoApp.carregando = true;
  bloquearEdicao(true);
  atualizarBotaoSalvar();
  definirStatus("Carregando dados...");

  try {
    const resultado = await buscarDadosPlanilha();
    estadoApp.dataset = resultado.data;
    estadoApp.origem = resultado.origem;
    limparDatasetParaUsoLocal();
    limparAlteracoesPendentes();
    definirStatus(resultado.origem === "sheets"
      ? "Dados atualizados do Google Sheets. Use Atualizar planilha para buscar novas mudanças externas; Salvar alterações grava as edições feitas aqui."
      : "Usando seed local. Conecte o Apps Script para carregar ou salvar dados na planilha.");
    renderizarTudo();
    atualizarBotaoSalvar();
  } catch (erro) {
    definirStatus(`Não foi possível atualizar os dados: ${erro.message}`, "error");
  } finally {
    estadoApp.carregando = false;
    bloquearEdicao(false);
    atualizarBotaoSalvar();
  }
}

async function salvarAlteracoes() {
  const pendencias = contarAlteracoesPendentes();
  if (!pendencias || estadoApp.salvando) return;

  if (!obterUrlApi()) {
    definirStatus("Conecte o Web App do Apps Script antes de salvar na planilha.", "error");
    document.querySelector(".collapsible-panel summary").scrollIntoView({ behavior: "smooth", block: "center" });
    document.querySelector(".collapsible-panel").open = true;
    return;
  }

  estadoApp.salvando = true;
  bloquearEdicao(true);
  atualizarBotaoSalvar();
  definirStatus("Salvando alterações na planilha...");

  try {
    await enviarPostPlanilha("salvarAlteracoes", {
      lancamentos: [...estadoApp.lancamentosPendentes.values()],
      responsaveisExcluidos: [...estadoApp.responsaveisExcluidos],
      excecoes: [...estadoApp.excecoesPendentes],
      coparticipacoes: [...estadoApp.coparticipacoesPendentes]
    });
    limparAlteracoesPendentes();

    try {
      const resultado = await buscarDadosPlanilha();
      estadoApp.dataset = resultado.data;
      estadoApp.origem = resultado.origem;
      limparDatasetParaUsoLocal();
      definirStatus("Alterações salvas e confirmadas na planilha.");
    } catch (erroAtualizacao) {
      definirStatus(`Alterações salvas, mas não foi possível atualizar a tela: ${erroAtualizacao.message}`, "error");
    }

    renderizarTudo();
  } catch (erro) {
    definirStatus(`Falha ao salvar. As alterações continuam pendentes: ${erro.message}`, "error");
  } finally {
    estadoApp.salvando = false;
    bloquearEdicao(false);
    atualizarBotaoSalvar();
  }
}

function iniciarApp() {
  const apiInput = document.getElementById("apiUrlInput");
  apiInput.value = obterUrlApi();

  document.getElementById("btnAtualizar").addEventListener("click", () => carregarDados());
  document.getElementById("btnSalvar").addEventListener("click", salvarAlteracoes);

  document.getElementById("btnConectarApi").addEventListener("click", async () => {
    if (contarAlteracoesPendentes() && !window.confirm("Conectar e atualizar descartará as alterações não salvas. Continuar?")) return;
    salvarUrlApi(apiInput.value);
    await carregarDados(false);
  });

  document.getElementById("btnUsarSeed").addEventListener("click", async () => {
    if (contarAlteracoesPendentes() && !window.confirm("Trocar para dados de demonstração descartará as alterações não salvas. Continuar?")) return;
    salvarUrlApi("");
    apiInput.value = "";
    await carregarDados(false);
  });

  document.getElementById("diasUteisInput").addEventListener("change", event => {
    estadoApp.diasUteis = Number(event.target.value) || 22;
    renderizarSimulacao();
  });

  document.getElementById("mesesProjecaoInput").addEventListener("change", event => {
    estadoApp.mesesProjecao = Number(event.target.value) || 12;
    renderizarSimulacao();
  });

  document.getElementById("metaValorInput").addEventListener("input", event => {
    estadoApp.metaValor = event.target.value === "" ? null : Number(event.target.value);
    atualizarMeta();
  });

  atualizarBotaoSalvar();
  carregarDados(false);
}

document.addEventListener("DOMContentLoaded", iniciarApp);
