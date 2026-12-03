const SHEET_NAMES = {
  FINANCE: "Finance",
  DATABASE: "Database-Finance",
  CONFIG_FORM: "Config-Form",
  SOMA: "Soma",
  COPARTICIPACAO: "Coparticipacao",
  CALENDARIO: "Calendario-Excecoes",
  CONFIG_CALENDARIO: "Config-Form-Calendario-Excecoes",
  LEGENDAS: "Legendas"
};

function parseNumeroFlexivel(valor) {
  if (valor === null || valor === undefined || valor === "") return null;
  if (typeof valor === "number") return isNaN(valor) ? null : valor;

  const texto = String(valor).trim().replace(/R\$/gi, "").replace(/\s+/g, "");
  if (!texto) return null;

  // Trata formato brasileiro (1.234,56) e formato com vírgula (10,88) ou ponto (10.88)
  let normalizado = texto;
  if (texto.includes(",") && texto.includes(".")) {
    normalizado = texto.replace(/\./g, "").replace(",", ".");
  } else if (texto.includes(",")) {
    normalizado = texto.replace(",", ".");
  }

  const num = Number(normalizado);
  return isNaN(num) ? null : num;
}

function formatarDataIso(valor) {
  if (!valor) return "";
  if (Object.prototype.toString.call(valor) === "[object Date]" && !isNaN(valor.getTime())) {
    const tz = Session.getScriptTimeZone() || "America/Sao_Paulo";
    return Utilities.formatDate(valor, tz, "yyyy-MM-dd");
  }
  return String(valor).trim();
}

function lerAbaComoObjetos(nomeAba) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(nomeAba);
  if (!sheet) return [];

  const values = sheet.getDataRange().getValues();
  if (!values || values.length < 2) return [];

  const headers = values[0].map(h => String(h || "").trim());
  const rows = [];

  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    const obj = {};
    let temConteudo = false;

    for (let c = 0; c < headers.length; c++) {
      const header = headers[c];
      if (!header) continue;
      let cell = row[c];
      if (cell === "") cell = null;
      if (Object.prototype.toString.call(cell) === "[object Date]") {
        cell = formatarDataIso(cell);
      }
      if (cell !== null && cell !== undefined) temConteudo = true;
      obj[header] = cell;
    }

    if (temConteudo) rows.push(obj);
  }

  return rows;
}

function carregarTodosDadosPlanilha() {
  const database = lerAbaComoObjetos(SHEET_NAMES.DATABASE).map(item => ({
    ...item,
    ID: item.ID !== null && item.ID !== undefined ? Number(item.ID) : null,
    "Valor-Base": parseNumeroFlexivel(item["Valor-Base"]),
    "Valor-Base-2": parseNumeroFlexivel(item["Valor-Base-2"])
  }));

  const configForm = lerAbaComoObjetos(SHEET_NAMES.CONFIG_FORM).map(item => ({
    ...item,
    View: item.View !== null && item.View !== undefined ? Number(item.View) : 99
  }));

  const soma = lerAbaComoObjetos(SHEET_NAMES.SOMA);
  const coparticipacao = lerAbaComoObjetos(SHEET_NAMES.COPARTICIPACAO).map(item => ({
    ...item,
    "Valor-Total-Consulta": parseNumeroFlexivel(item["Valor-Total-Consulta"]),
    "Percentual-Coparticipacao": parseNumeroFlexivel(item["Percentual-Coparticipacao"])
  }));

  const calendario = lerAbaComoObjetos(SHEET_NAMES.CALENDARIO).map(item => ({
    ...item,
    Data: formatarDataIso(item.Data),
    "Adicional-HE": parseNumeroFlexivel(item["Adicional-HE"]) || 0
  }));

  const configCalendario = lerAbaComoObjetos(SHEET_NAMES.CONFIG_CALENDARIO).map(item => ({
    ...item,
    "Adicional-HE": parseNumeroFlexivel(item["Adicional-HE"])
  }));

  const legendas = lerAbaComoObjetos(SHEET_NAMES.LEGENDAS);

  return {
    "Database-Finance": database,
    "Config-Form": configForm,
    "Soma": soma,
    "Coparticipacao": coparticipacao,
    "Calendario-Excecoes": calendario,
    "Config-Form-Calendario-Excecoes": configCalendario,
    "Legendas": legendas
  };
}

function salvarLancamentoDatabase(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.DATABASE);
  if (!sheet) throw new Error("Aba Database-Finance não encontrada.");

  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(h => String(h).trim());
  const dadosAtuais = lerAbaComoObjetos(SHEET_NAMES.DATABASE);

  let proximoId = 1;
  dadosAtuais.forEach(row => {
    const idNum = Number(row.ID);
    if (!isNaN(idNum) && idNum >= proximoId) proximoId = idNum + 1;
  });

  const idInformado = payload.ID ? Number(payload.ID) : null;
  let linhaAlvo = -1;

  if (idInformado) {
    const allValues = sheet.getDataRange().getValues();
    const idColIndex = headers.indexOf("ID");
    for (let r = 1; r < allValues.length; r++) {
      if (Number(allValues[r][idColIndex]) === idInformado) {
        linhaAlvo = r + 1;
        break;
      }
    }
  }

  const registro = {
    ID: idInformado || proximoId,
    Responsavel: payload.Responsavel || "João Vitor",
    Categoria: payload.Categoria || "",
    Despesas: payload.Despesas || "",
    "Tipo-Calculo": payload["Tipo-Calculo"] || "FIXO",
    "Valor-Base": parseNumeroFlexivel(payload["Valor-Base"]),
    "Tipo-Calculo-2": payload["Tipo-Calculo-2"] || null,
    "Valor-Base-2": parseNumeroFlexivel(payload["Valor-Base-2"]),
    "Base-Referencia": payload["Base-Referencia"] || null
  };

  const linhaValores = headers.map(h => registro[h] !== undefined ? registro[h] : "");

  if (linhaAlvo > 0) {
    sheet.getRange(linhaAlvo, 1, 1, linhaValores.length).setValues([linhaValores]);
  } else {
    sheet.appendRow(linhaValores);
  }

  return registro;
}

function salvarExcecaoCalendario(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.CALENDARIO);
  if (!sheet) throw new Error("Aba Calendario-Excecoes não encontrada.");

  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(h => String(h).trim());
  const registro = {
    Responsavel: payload.Responsavel || "João Vitor",
    Data: formatarDataIso(payload.Data),
    "Tipo-Dia": payload["Tipo-Dia"] || "PLANTAO",
    Rotulo: payload.Rotulo || "",
    "Adicional-HE": parseNumeroFlexivel(payload["Adicional-HE"]) ?? 1,
    "Conta-VR": payload["Conta-VR"] || "N",
    "Conta-VT": payload["Conta-VT"] || "N",
    "Hora-Inicio": payload["Hora-Inicio"] || "",
    "Hora-Fim": payload["Hora-Fim"] || ""
  };

  const linhaValores = headers.map(h => registro[h] !== undefined ? registro[h] : "");
  sheet.appendRow(linhaValores);
  return registro;
}

function salvarCoparticipacao(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.COPARTICIPACAO);
  if (!sheet) throw new Error("Aba Coparticipacao não encontrada.");

  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(h => String(h).trim());
  const registro = {
    Data: formatarDataIso(payload.Data),
    Responsavel: payload.Responsavel || "João Vitor",
    "Valor-Total-Consulta": parseNumeroFlexivel(payload["Valor-Total-Consulta"]) || 0,
    "Percentual-Coparticipacao": parseNumeroFlexivel(payload["Percentual-Coparticipacao"]) || 0,
    Observacao: payload.Observacao || ""
  };

  const linhaValores = headers.map(h => registro[h] !== undefined ? registro[h] : "");
  sheet.appendRow(linhaValores);
  return registro;
}
