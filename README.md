# Simulador Financeiro (Google Sheets + Google Apps Script + GitHub Pages)

Projeto modular dividido entre back-end em **Google Apps Script** (`apps-script/`) e front-end estático para **GitHub Pages** (`frontend/`), usando o **Google Sheets** como gerenciador de conteúdo e regras.

## Estrutura de Pastas

```text
calculadora-financeira/
├── index.html             # Entrada publicada pelo GitHub Pages; encaminha para frontend/
├── apps-script/
│   ├── Code.gs            # Endpoints doGet / doPost, roteamento e respostas JSON
│   ├── SheetsService.gs   # Leitura, normalização e gravação nas abas do Google Sheets
│   ├── ConfigInss.gs      # Tabela progressiva de faixas do INSS configurável no Apps Script
│   └── Calculator.gs      # Motor de cálculo (tipos, referências, exceções, coparticipação e Soma)
├── frontend/
│   ├── index.html         # Estrutura da interface (formulário dinâmico, totais, calendário, coparticipação e simulador)
│   ├── styles.css         # Estilos limpos e responsivos
│   ├── data/
│   │   └── seed.json      # Dados iniciais extraídos da planilha para teste imediato offline/sem API
│   └── js/
│       ├── api.js         # Comunicação com o Web App do Google Apps Script + fallback para seed.json
│       ├── formBuilder.js # Renderização dinâmica baseada em Config-Form e Config-Form-Calendario-Excecoes
│       ├── simulator.js   # Cálculos reativos no front-end, visão individual/compartilhada e projeção de meses
│       └── app.js         # Coordenação de estado, eventos, abas/filtros e sincronização com a planilha
└── COMMITS_GUIDE.md       # Guia sugerido de commits pequenos e incrementais
```

## Como Publicar

1. **Google Apps Script:**
   - Abra sua planilha no Google Sheets -> **Extensões** -> **Apps Script**.
   - Crie os arquivos `Code.gs`, `SheetsService.gs`, `ConfigInss.gs` e `Calculator.gs` e cole o conteúdo correspondente.
   - Ao atualizar o código do repositório, copie também as alterações de `Code.gs` e `SheetsService.gs` para o projeto Apps Script e publique uma nova versão do Web App. O push do GitHub Pages não atualiza o Apps Script.
   - Em **Implantar** -> **Nova implantação** -> tipo **Aplicativo da Web**, execute como **Eu** e defina o acesso conforme sua necessidade (ex.: *Qualquer pessoa com o link* para acesso direto do GitHub Pages). Copie a URL gerada.
2. **GitHub Pages:**
   - Neste repositório, mantenha **Settings -> Pages -> Deploy from a branch -> `main` / `(root)`**. O `index.html` da raiz encaminha para `frontend/`, onde a aplicação e seus arquivos permanecem organizados.
   - Depois do push, confirme que o workflow **pages build and deployment** concluiu com sucesso. O site ficará disponível em `https://jv-nogueira.github.io/calculadora-financeira/`.
   - Na tela do site (ou em `frontend/js/api.js`), informe a URL do Web App do Apps Script para conectar ao Google Sheets (enquanto não configurar a URL, o site usa `frontend/data/seed.json` automaticamente).

## Comparativo e sincronização

- Os cards são montados dinamicamente a partir dos responsáveis encontrados na aba `Database-Finance`; cada card ativo participa do cálculo de saldo livre compartilhado. Um responsável novo adicionado nessa aba aparece após **Atualizar planilha**.
- O lápis abre os campos de um responsável. Edições, novas exceções e coparticipações ficam pendentes até **Salvar alterações**.
- Excluir um card e depois salvar apaga permanentemente os registros desse responsável nas abas `Database-Finance`, `Calendario-Excecoes` e `Coparticipacao`.
- **Atualizar planilha** ou recarregar a página busca os dados integrados das abas `Database-Finance`, `Config-Form`, `Soma`, `Calendario-Excecoes`, `Config-Form-Calendario-Excecoes`, `Coparticipacao` e `Legendas`. Outras abas não são lidas pelo site.
- A sincronização é manual: alterações feitas diretamente no Sheets não aparecem automaticamente em uma página que já esteja aberta.
