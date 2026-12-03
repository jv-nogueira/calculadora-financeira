const estadoApp = {
  dataset: null,
  origem: "seed",
  responsaveisExcluidos: [],
  responsaveisForaDoCalculo: new Set(),
  detalhesCards: new Map(),
  lancamentosPendentes: new Map(),
  excecoesPendentes: [],
  coparticipacoesPendentes: [],
  diasUteis: 22,
  mesesProjecao: 12,
  metaValor: null,
  mesesMeta: null,
  metaOrigem: null,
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
  document.getElementById("responsavelDialog").inert = bloqueada;
  document.getElementById("sharedHousePanel").inert = bloqueada;
  document.getElementById("sharedHouseDialog").inert = bloqueada;
  document.getElementById("btnAdicionarResponsavel").disabled = bloqueada;
  document.getElementById("btnEditarDescontosCasa").disabled = bloqueada;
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
  const container = document.getElementById("sharedTotals");
  container.replaceChildren(
    criarResumoCard("Total dos descontos de casa", sim.compartilhado.totalDescontoCasa),
    criarResumoCard("Saldo livre compartilhado", sim.compartilhado.saldoLivreCompartilhado, true),
    criarResumoCard("Sobra mensal", sim.compartilhado.sobraMensal, true)
  );
  renderizarItensResponsavel(document.getElementById("sharedHouseItems"), sim.compartilhado.itens);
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
  registro.Check = lancamentoMarcadoFront(registro.Check);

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
    const selectionCell = document.createElement("td");
    selectionCell.className = "launch-checkbox-cell";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "launch-checkbox";
    checkbox.checked = item.Incluido !== false;
    const contexto = item.Responsavel === "COMPARTILHADO"
      ? "de casa"
      : item.Responsavel ? `para ${item.Responsavel}` : "";
    checkbox.setAttribute(
      "aria-label",
      `Incluir ${item.Despesas || item.Categoria} ${contexto} no cálculo`.trim()
    );
    checkbox.addEventListener("change", () => {
      registrarAlteracaoLancamento({
        ID: item.ID,
        Responsavel: item.Responsavel,
        Categoria: item.Categoria,
        Despesas: item.Despesas,
        Check: checkbox.checked
      });
    });
    selectionCell.appendChild(checkbox);
    row.append(
      selectionCell,
      criarCelula(item.Despesas),
      criarCelula(formatarMoeda(item.ValorCalculado))
    );
    tbody.appendChild(row);
  });
}

function renderizarEditorDescontosCasa() {
  const form = document.getElementById("sharedHouseEditorForm");
  const itens = estadoApp.dataset["Database-Finance"]
    .filter(registro => registro.Responsavel === "COMPARTILHADO");
  form.replaceChildren();

  if (!itens.length) {
    form.textContent = "Nenhum desconto de casa para editar.";
    return;
  }

  itens.forEach(registro => {
    let registroAtualizado = { ...registro };
    const card = document.createElement("div");
    card.className = "field-card";

    const titulo = document.createElement("strong");
    titulo.className = "field-title";

    const descricao = document.createElement("input");
    descricao.type = "text";
    descricao.value = registro.Despesas || "";
    descricao.required = true;
    const descricaoLabel = document.createElement("label");
    descricaoLabel.append(document.createTextNode("Descrição"), descricao);

    const valor = document.createElement("input");
    valor.type = "number";
    valor.min = "0";
    valor.step = "0.01";
    valor.required = true;
    valor.value = String(Math.abs(normalizarNumeroFront(registro["Valor-Base"]) || 0));
    const valorLabel = document.createElement("label");
    valorLabel.append(document.createTextNode("Valor do desconto (R$)"), valor);

    titulo.textContent = descricao.value || "Desconto de casa";
    const salvarEdicao = () => {
      if (!descricao.value.trim()) {
        descricao.setCustomValidity("Informe uma descrição.");
        descricao.reportValidity();
        return;
      }
      descricao.setCustomValidity("");
      if (!valor.checkValidity()) {
        valor.reportValidity();
        return;
      }

      registroAtualizado = {
        ...registroAtualizado,
        Despesas: descricao.value.trim(),
        "Valor-Base": -Math.abs(Number(valor.value))
      };
      titulo.textContent = registroAtualizado.Despesas;
      registrarAlteracaoLancamento(registroAtualizado);
    };

    descricao.addEventListener("input", () => descricao.setCustomValidity(""));
    descricao.addEventListener("change", salvarEdicao);
    valor.addEventListener("change", salvarEdicao);
    card.append(titulo, descricaoLabel, valorLabel);
    form.appendChild(card);
  });
}

function abrirEditorDescontosCasa() {
  renderizarEditorDescontosCasa();
  document.getElementById("sharedHouseDialog").showModal();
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

function abrirEditorResponsavel(responsavel) {
  const dialog = document.getElementById("responsavelDialog");
  document.getElementById("responsavelDialogTitle").textContent = `Editar ${responsavel}`;
  renderizarFormularioResponsavel(
    document.getElementById("responsavelEditorForm"),
    responsavel
  );
  dialog.showModal();
}

function adicionarResponsavel(nome) {
  const responsavel = nome.trim();
  if (!responsavel) return;

  const database = estadoApp.dataset["Database-Finance"];
  const jaExiste = database.some(registro =>
    String(registro.Responsavel || "").trim().toLocaleLowerCase() === responsavel.toLocaleLowerCase()
  );
  if (jaExiste) {
    definirStatus(`Já existe um responsável com o nome "${responsavel}".`, "error");
    return;
  }

  const modelo = database.find(registro =>
    registro.Responsavel && registro.Responsavel !== "COMPARTILHADO"
  );
  if (!modelo) {
    definirStatus("Não há lançamentos de referência para criar um novo responsável.", "error");
    return;
  }

  const registrosModelo = database.filter(registro => registro.Responsavel === modelo.Responsavel);
  const novosRegistros = registrosModelo.map(registro => ({
    ...registro,
    ID: null,
    Responsavel: responsavel,
    Check: true,
    "Valor-Base": 0
  }));
  database.push(...novosRegistros);
  novosRegistros.forEach(registro => {
    estadoApp.lancamentosPendentes.set(chaveRegistro(registro), registro);
  });
  estadoApp.responsaveisForaDoCalculo.delete(responsavel);

  document.getElementById("novoResponsavelDialog").close();
  document.getElementById("novoResponsavelForm").reset();
  renderizarTudo();
  atualizarBotaoSalvar();
  atualizarStatusPendencias();
  abrirEditorResponsavel(responsavel);
}

function removerResponsavelLocal(responsavel) {
  estadoApp.responsaveisForaDoCalculo.delete(responsavel);
  estadoApp.detalhesCards.delete(`${responsavel}:lancamentos`);
  estadoApp.detalhesCards.delete(`${responsavel}:patronal`);
  const registrosRemovidos = estadoApp.dataset["Database-Finance"]
    .filter(registro => registro.Responsavel === responsavel);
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
  removerResponsavelLocal(responsavel);
  renderizarTudo();
  atualizarBotaoSalvar();
  atualizarStatusPendencias();
}

function criarCardResponsavel(responsavel, dados, template, index) {
  const card = document.importNode(template.content, true).firstElementChild;

  card.querySelector(".responsavel-name").textContent = responsavel;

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

  const editButton = card.querySelector(".btn-editar");
  editButton.setAttribute("aria-label", `Editar ${responsavel}`);
  editButton.addEventListener("click", () => abrirEditorResponsavel(responsavel));

  const deleteButton = card.querySelector(".btn-excluir");
  deleteButton.setAttribute("aria-label", `Excluir ${responsavel}`);
  deleteButton.addEventListener("click", () => excluirResponsavel(responsavel));

  const detalhes = [
    [card.querySelector(".responsavel-itens"), `${responsavel}:lancamentos`, true],
    [card.querySelector(".patronal-itens"), `${responsavel}:patronal`, false]
  ];
  detalhes.forEach(([elemento, chave, padrao]) => {
    elemento.open = estadoApp.detalhesCards.has(chave)
      ? estadoApp.detalhesCards.get(chave)
      : padrao;
  });
  const totais = dados.totais || {};
  const totaisContainer = card.querySelector(".responsavel-totais");
  [
    ["Custo trabalhista", false],
    ["Salário bruto", false],
    ["Salário líquido", false],
    ["Saldo livre", true]
  ].forEach(([titulo, destaque]) => {
    totaisContainer.append(criarMetricCard(titulo, totais[titulo] || 0, destaque));
  });
  card.dataset.cardIndex = String(index);
  return card;
}

function renderizarComparativo(sim) {
  const container = document.getElementById("responsaveisContainer");
  const emptyState = document.getElementById("emptyState");
  const template = document.getElementById("responsavelTemplate");
  const responsaveis = obterResponsaveis(sim);

  container.querySelectorAll(".responsavel-card").forEach(card => {
    const nome = card.querySelector(".responsavel-name").textContent;
    estadoApp.detalhesCards.set(
      `${nome}:lancamentos`,
      card.querySelector(".responsavel-itens").open
    );
    estadoApp.detalhesCards.set(
      `${nome}:patronal`,
      card.querySelector(".patronal-itens").open
    );
  });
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
  const metaInput = document.getElementById("metaValorInput");
  const mesesInput = document.getElementById("mesesMetaInput");

  if (estadoApp.metaOrigem === "valor" && estadoApp.metaValor !== null) {
    estadoApp.mesesMeta = estadoApp.metaValor <= 0
      ? 0
      : sobra > 0 ? Math.ceil(estadoApp.metaValor / sobra) : null;
  } else if (estadoApp.metaOrigem === "meses" && estadoApp.mesesMeta !== null) {
    estadoApp.metaValor = Number(Math.max(0, sobra * estadoApp.mesesMeta).toFixed(2));
  }

  metaInput.value = estadoApp.metaValor === null ? "" : String(estadoApp.metaValor);
  mesesInput.value = estadoApp.mesesMeta === null ? "" : String(estadoApp.mesesMeta);
  document.getElementById("projecaoCompartilhada").textContent =
    `Projeção em ${estadoApp.mesesProjecao} meses: ${formatarMoeda(sim.compartilhado.sobraProjetada)}.`;

  if (estadoApp.metaOrigem === null) {
    box.textContent = "Informe uma meta ou um prazo para calcular o outro valor.";
    return;
  }

  if (sobra <= 0) {
    box.textContent = `A sobra mensal atual (${formatarMoeda(sobra)}) não permite acumular uma meta positiva.`;
    return;
  }

  if (estadoApp.metaOrigem === "valor") {
    const prazo = estadoApp.mesesMeta || 0;
    box.textContent = `Com sobra de ${formatarMoeda(sobra)}/mês, a meta de ${formatarMoeda(estadoApp.metaValor)} será atingida em cerca de ${prazo} ${prazo === 1 ? "mês" : "meses"}.`;
    return;
  }

  const meses = estadoApp.mesesMeta || 0;
  box.textContent = `Com sobra de ${formatarMoeda(sobra)}/mês, em ${meses} ${meses === 1 ? "mês" : "meses"} você acumulará ${formatarMoeda(estadoApp.metaValor)}.`;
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
  estadoApp.dataset["Database-Finance"].forEach(registro => {
    registro.Check = lancamentoMarcadoFront(registro.Check);
  });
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
    estadoApp.responsaveisForaDoCalculo.clear();
    estadoApp.detalhesCards.clear();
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
      estadoApp.responsaveisForaDoCalculo.clear();
      estadoApp.detalhesCards.clear();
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
    estadoApp.metaOrigem = estadoApp.metaValor === null
      ? estadoApp.mesesMeta === null ? null : "meses"
      : "valor";
    atualizarMeta();
  });

  document.getElementById("mesesMetaInput").addEventListener("input", event => {
    estadoApp.mesesMeta = event.target.value === "" ? null : Number(event.target.value);
    estadoApp.metaOrigem = estadoApp.mesesMeta === null
      ? estadoApp.metaValor === null ? null : "valor"
      : "meses";
    atualizarMeta();
  });

  const responsavelDialog = document.getElementById("responsavelDialog");
  document.getElementById("responsavelEditorForm").addEventListener("submit", event => {
    event.preventDefault();
  });
  document.getElementById("btnFecharResponsavelDialog").addEventListener("click", () => {
    responsavelDialog.close();
  });

  const sharedHouseDialog = document.getElementById("sharedHouseDialog");
  document.getElementById("sharedHouseEditorForm").addEventListener("submit", event => {
    event.preventDefault();
  });
  document.getElementById("btnEditarDescontosCasa").addEventListener("click", abrirEditorDescontosCasa);
  document.getElementById("btnFecharSharedHouseDialog").addEventListener("click", () => {
    sharedHouseDialog.close();
  });

  const novoResponsavelDialog = document.getElementById("novoResponsavelDialog");
  const novoResponsavelForm = document.getElementById("novoResponsavelForm");
  document.getElementById("btnAdicionarResponsavel").addEventListener("click", () => {
    novoResponsavelForm.reset();
    novoResponsavelDialog.showModal();
    novoResponsavelForm.elements.Responsavel.focus();
  });
  document.getElementById("btnFecharNovoResponsavelDialog").addEventListener("click", () => {
    novoResponsavelDialog.close();
  });
  document.querySelector(".btn-cancelar-novo-responsavel").addEventListener("click", () => {
    novoResponsavelDialog.close();
  });
  novoResponsavelForm.addEventListener("submit", event => {
    event.preventDefault();
    adicionarResponsavel(novoResponsavelForm.elements.Responsavel.value);
  });

  atualizarBotaoSalvar();
  carregarDados(false);
}

document.addEventListener("DOMContentLoaded", iniciarApp);
