function parseOpcoesCalculo(opcoesTexto) {
  if (!opcoesTexto) return ["FIXO"];
  const partes = String(opcoesTexto)
    .split("|")
    .map(p => p.trim())
    .filter(Boolean);
  return partes.length ? partes : ["FIXO"];
}

function numeroParaInput(valor) {
  if (valor === null || valor === undefined || valor === "") return "";
  if (typeof valor === "number") return String(valor);

  const texto = String(valor).trim();
  const normalizado = texto.includes(",")
    ? (texto.includes(".") ? texto.replace(/\./g, "").replace(",", ".") : texto.replace(",", "."))
    : texto;
  const numero = Number(normalizado);
  return Number.isNaN(numero) ? "" : String(numero);
}

function renderizarFormularioDinamico(container, configForm, database, responsavelAtual, onAlterarCampo) {
  container.innerHTML = "";

  const camposVisiveis = (configForm || [])
    .filter(cfg => String(cfg.Form || "").toLowerCase() !== "oculta")
    .sort((a, b) => (Number(a.View) || 99) - (Number(b.View) || 99));

  camposVisiveis.forEach(cfg => {
    const categoria = cfg.Categoria;
    const obrigatorio = String(cfg.Form || "").toLowerCase() === "requerido";
    const opcoes = parseOpcoesCalculo(cfg["Opcoes-Calculo-2"]);
    const registros = (database || []).filter(
      r => r.Responsavel === responsavelAtual && r.Categoria === categoria
    );
    if (!registros.length) {
      registros.push({
        Responsavel: responsavelAtual,
        Categoria: categoria,
        Despesas: categoria,
        "Tipo-Calculo": opcoes[0] || "FIXO",
        "Valor-Base": 0,
        "Tipo-Calculo-2": null,
        "Valor-Base-2": null
      });
    }

    registros.forEach(registroAtual => {
      const card = document.createElement("div");
      card.className = "field-card";

      const meta = document.createElement("div");
      meta.className = "field-meta";
      const viewLabel = document.createElement("span");
      viewLabel.textContent = `View ${cfg.View ?? "-"}`;
      const requiredLabel = document.createElement("span");
      requiredLabel.textContent = obrigatorio ? "Obrigatório" : "Opcional";
      meta.append(viewLabel, requiredLabel);

      const titulo = document.createElement("strong");
      titulo.className = "field-title";
      titulo.textContent = registroAtual.Despesas || categoria;

      const selectTipo = document.createElement("select");
      opcoes.forEach(op => {
        const opt = document.createElement("option");
        opt.value = op;
        opt.textContent = op;
        if (String(registroAtual["Tipo-Calculo"] || "").toUpperCase() === op.toUpperCase()) {
          opt.selected = true;
        }
        selectTipo.appendChild(opt);
      });
      const tipoLabel = document.createElement("label");
      tipoLabel.append(document.createTextNode("Tipo de cálculo"), selectTipo);

      const inputValor = document.createElement("input");
      inputValor.type = "number";
      inputValor.step = "any";
      inputValor.value = numeroParaInput(registroAtual["Valor-Base"]);
      if (obrigatorio) inputValor.required = true;
      const valorLabel = document.createElement("label");
      valorLabel.append(document.createTextNode("Valor base"), inputValor);

      const inputBase2 = document.createElement("input");
      inputBase2.type = "number";
      inputBase2.step = "any";
      inputBase2.value = numeroParaInput(registroAtual["Valor-Base-2"]);
      const valorBase2Label = document.createElement("label");
      valorBase2Label.append(document.createTextNode("Multiplicador / divisor (opcional)"), inputBase2);

      const dispararMudanca = () => {
        const valBase = inputValor.value === "" ? null : Number(inputValor.value);
        const valBase2 = inputBase2.value === "" ? null : Number(inputBase2.value);
        const tipoEscolhido = selectTipo.value;
        const tipo2 = valBase2 !== null ? (tipoEscolhido === "DIVISOR" ? "DIVISOR" : "MULTIPLICA") : null;

        onAlterarCampo({
          ...registroAtual,
          "Tipo-Calculo": tipoEscolhido,
          "Valor-Base": valBase,
          "Tipo-Calculo-2": tipo2,
          "Valor-Base-2": valBase2
        });
      };

      selectTipo.addEventListener("change", dispararMudanca);
      inputValor.addEventListener("change", dispararMudanca);
      inputBase2.addEventListener("change", dispararMudanca);

      card.append(meta, titulo, tipoLabel, valorLabel, valorBase2Label);
      container.appendChild(card);
    });
  });
}

function renderizarFormularioCalendario(formEl, configCalendario, responsaveis, onSubmitExcecao) {
  const respLabel = document.createElement("label");
  const respSelect = document.createElement("select");
  respSelect.name = "Responsavel";
  responsaveis.forEach(responsavel => {
    const option = document.createElement("option");
    option.value = responsavel;
    option.textContent = responsavel;
    respSelect.appendChild(option);
  });
  respLabel.append(document.createTextNode("Responsável"), respSelect);

  const dataLabel = document.createElement("label");
  const dataInput = document.createElement("input");
  dataInput.type = "date";
  dataInput.name = "Data";
  dataInput.required = true;
  dataLabel.append(document.createTextNode("Data"), dataInput);

  const tipoLabel = document.createElement("label");
  const tiposUnicos = Array.from(new Set((configCalendario || []).map(c => c["Tipo-Dia"]).filter(Boolean)));
  if (!tiposUnicos.length) tiposUnicos.push("PLANTAO", "FOLGA");
  const tipoSelect = document.createElement("select");
  tipoSelect.name = "Tipo-Dia";
  tiposUnicos.forEach(tipo => {
    const option = document.createElement("option");
    option.value = tipo;
    option.textContent = tipo;
    tipoSelect.appendChild(option);
  });
  tipoLabel.append(document.createTextNode("Tipo de Dia"), tipoSelect);

  const inicioLabel = document.createElement("label");
  const inicioInput = document.createElement("input");
  inicioInput.type = "text";
  inicioInput.name = "Hora-Inicio";
  inicioInput.placeholder = "Ex.: 7h00 ou 08:00";
  inicioLabel.append(document.createTextNode("Hora Início"), inicioInput);

  const fimLabel = document.createElement("label");
  const fimInput = document.createElement("input");
  fimInput.type = "text";
  fimInput.name = "Hora-Fim";
  fimInput.placeholder = "Ex.: 15h00 ou 12:00";
  fimLabel.append(document.createTextNode("Hora Fim"), fimInput);

  const rotuloLabel = document.createElement("label");
  const rotuloInput = document.createElement("input");
  rotuloInput.type = "text";
  rotuloInput.name = "Rotulo";
  rotuloInput.placeholder = "Ex.: Plantão / Feriado";
  rotuloLabel.append(document.createTextNode("Rótulo"), rotuloInput);

  const btn = document.createElement("button");
  btn.type = "submit";
  btn.className = "btn btn-primary";
  btn.textContent = "Adicionar Exceção";

  formEl.replaceChildren(respLabel, dataLabel, tipoLabel, inicioLabel, fimLabel, rotuloLabel, btn);

  formEl.onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(formEl);
    onSubmitExcecao({
      Responsavel: fd.get("Responsavel"),
      Data: fd.get("Data"),
      "Tipo-Dia": fd.get("Tipo-Dia"),
      "Hora-Inicio": fd.get("Hora-Inicio"),
      "Hora-Fim": fd.get("Hora-Fim"),
      Rotulo: fd.get("Rotulo"),
      "Adicional-HE": fd.get("Tipo-Dia") === "PLANTAO" ? 1 : 0,
      "Conta-VR": "N",
      "Conta-VT": "N"
    });
    formEl.reset();
  };
}
