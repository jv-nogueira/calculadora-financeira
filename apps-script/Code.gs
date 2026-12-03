function criarRespostaJson(dados, statusCode) {
  const output = ContentService.createTextOutput(JSON.stringify({
    ok: true,
    status: statusCode || 200,
    data: dados
  }));
  output.setMimeType(ContentService.MimeType.JSON);
  return output;
}

function criarErroJson(mensagem, statusCode) {
  const output = ContentService.createTextOutput(JSON.stringify({
    ok: false,
    status: statusCode || 400,
    error: mensagem
  }));
  output.setMimeType(ContentService.MimeType.JSON);
  return output;
}

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const action = params.action || "bootstrap";

    if (action === "ping") {
      return criarRespostaJson({ message: "API do Simulador Financeiro ativa." });
    }

    if (action === "simulacao") {
      const dataset = carregarTodosDadosPlanilha();
      const simulacao = simularCenarioCompleto(dataset, {
        diasUteis: params.diasUteis,
        mesesProjecao: params.mesesProjecao
      });
      return criarRespostaJson({ dataset: dataset, simulacao: simulacao });
    }

    const dataset = carregarTodosDadosPlanilha();
    return criarRespostaJson(dataset);
  } catch (err) {
    return criarErroJson(err.message || "Erro interno no Google Apps Script.", 500);
  }
}

function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    const body = JSON.parse(raw);
    const action = body.action || "";
    const payload = body.payload || {};

    if (action === "salvarLancamento") {
      const salvo = salvarLancamentoDatabase(payload);
      return criarRespostaJson({ registro: salvo });
    }

    if (action === "salvarExcecao") {
      const salvo = salvarExcecaoCalendario(payload);
      return criarRespostaJson({ registro: salvo });
    }

    if (action === "salvarCoparticipacao") {
      const salvo = salvarCoparticipacao(payload);
      return criarRespostaJson({ registro: salvo });
    }

    if (action === "salvarAlteracoes") {
      return criarRespostaJson(salvarAlteracoesPlanilha(payload));
    }

    return criarErroJson("Ação POST não reconhecida: " + action, 400);
  } catch (err) {
    return criarErroJson(err.message || "Erro ao processar requisição POST.", 500);
  }
}
