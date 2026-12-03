const STORAGE_API_KEY = "https://script.google.com/macros/s/AKfycbxOLzXyh3lJ7-97gLIn_U4trp_kgNDKC2hvdr9nAXppbQ16_426shrkTC4TjFVaWHi-/exec";

function obterUrlApi() {
  return localStorage.getItem(STORAGE_API_KEY) || "";
}

function salvarUrlApi(url) {
  if (url && url.trim()) {
    localStorage.setItem(STORAGE_API_KEY, url.trim());
  } else {
    localStorage.removeItem(STORAGE_API_KEY);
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
