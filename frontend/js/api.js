const DEFAULT_API_URL = "https://script.google.com/macros/s/AKfycbyIf2qn2HQNlBFx_vRxC5dTJt0MYsitZj3DLMZODCPhF4lS2ip1wq-T3ILjwLn5Zbnw/exec";
const STORAGE_API_KEY = "calculadora-financeira.apiUrl";

function obterUrlApi() {
  if (localStorage.getItem(STORAGE_API_KEY) !== null) {
    return (localStorage.getItem(STORAGE_API_KEY) || "").trim();
  }
  return DEFAULT_API_URL;
}

function salvarUrlApi(url) {
  if (url && url.trim()) {
    localStorage.setItem(STORAGE_API_KEY, url.trim());
  } else {
    localStorage.setItem(STORAGE_API_KEY, "");
  }
}

async function carregarSeedLocal() {
  const resp = await fetch("./data/seed.json");
  if (!resp.ok) throw new Error("Não foi possível carregar ./data/seed.json");
  return await resp.json();
}

async function buscarDadosPlanilha() {
  const url = obterUrlApi();
  if (!url) {
    const data = await carregarSeedLocal();
    return { origem: "seed", data };
  }

  const sep = url.includes("?") ? "&" : "?";
  const resp = await fetch(`${url}${sep}action=bootstrap`);
  if (!resp.ok) throw new Error("Falha ao consultar o Google Apps Script.");
  const json = await resp.json();
  if (!json.ok) throw new Error(json.error || "Erro retornado pelo Apps Script.");
  return { origem: "sheets", data: json.data };
}

async function enviarPostPlanilha(action, payload) {
  const url = obterUrlApi();
  if (!url) {
    return { simuladoLocal: true, action, payload };
  }

  const resp = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action, payload })
  });
  if (!resp.ok) throw new Error("Falha ao enviar dados para o Apps Script.");
  const json = await resp.json();
  if (!json.ok) throw new Error(json.error || "Erro ao salvar no Google Sheets.");
  return json.data;
}
