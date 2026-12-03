function parseOpcoesCalculo(opcoesTexto) {
  if (!opcoesTexto) return ["FIXO"];
  const partes = String(opcoesTexto)
    .split("|")
    .map(p => p.trim())
    .filter(Boolean);
  return partes.length ? partes : ["FIXO"];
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

    const registroAtual = (database || []).find(
      r => r.Responsavel === responsavelAtual && r.Categoria === categoria
    ) || {
      Responsavel: responsavelAtual,
      Categoria: categoria,
      Despesas: categoria,
      "Tipo-Calculo": opcoes[0] || "FIXO",
      "Valor-Base": 0,
      "Tipo-Calculo-2": null,
      "Valor-Base-2": null
    };

    const card = document.createElement("div");
    card.className = "field-card";

    const meta = document.createElement("div");
    meta.className = "field-meta";
    meta.innerHTML = `<span>View ${cfg.View ?? "-"}</span><span>${obrigatorio ? "Obrigatório" : "Opcional"}</span>`;

    const label = document.createElement("label");
    label.textContent = registroAtual.Despesas || categoria;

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

    const inputValor = document.createElement("input");
    inputValor.type = "number";
    inputValor.step = "any";
    inputValor.value = registroAtual["Valor-Base"] ?? 0;
    if (obrigatorio) inputValor.required = true;

    const inputBase2 = document.createElement("input");
    inputBase2.type = "number";
    inputBase2.step = "any";
    inputBase2.placeholder = "Multiplicador / Divisor (opcional)";
    inputBase2.value = registroAtual["Valor-Base-2"] ?? "";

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
    inputValor.addEventListener("input", dispararMudanca);
    inputBase2.addEventListener("input", dispararMudanca);

    card.appendChild(meta);
    card.appendChild(label);
    card.appendChild(selectTipo);
    card.appendChild(inputValor);
    card.appendChild(inputBase2);
    container.appendChild(card);
  });
}

function renderizarFormularioCalendario(formEl, configCalendario, responsaveis, onSubmitExcecao) {
  formEl.innerHTML = "";

  const respLabel = document.createElement("label");
  respLabel.innerHTML = `Responsável <select name="Responsavel">${
    responsaveis.map(r => `<option value="${r}">${r}</option>`).join("")
  }</select>`;

  const dataLabel = document.createElement("label");
  dataLabel.innerHTML = `Data <input type="date" name="Data" required />`;

  const tipoLabel = document.createElement("label");
  const tiposUnicos = Array.from(new Set((configCalendario || []).map(c => c["Tipo-Dia"]).filter(Boolean)));
  if (!tiposUnicos.length) tiposUnicos.push("PLANTAO", "FOLGA");
  tipoLabel.innerHTML = `Tipo de Dia <select name="Tipo-Dia">${
    tiposUnicos.map(t => `<option value="${t}">${t}</option>`).join("")
  }</select>`;

  const inicioLabel = document.createElement("label");
  inicioLabel.innerHTML = `Hora Início <input type="text" name="Hora-Inicio" placeholder="Ex.: 7h00 ou 08:00" />`;

  const fimLabel = document.createElement("label");
  fimLabel.innerHTML = `Hora Fim <input type="text" name="Hora-Fim" placeholder="Ex.: 15h00 ou 12:00" />`;

  const rotuloLabel = document.createElement("label");
  rotuloLabel.innerHTML = `Rótulo <input type="text" name="Rotulo" placeholder="Ex.: Plantão / Feriado" />`;

  const btn = document.createElement("button");
  btn.type = "submit";
  btn.className = "btn btn-primary";
  btn.textContent = "Adicionar Exceção";

  formEl.append(respLabel, dataLabel, tipoLabel, inicioLabel, fimLabel, rotuloLabel, btn);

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
