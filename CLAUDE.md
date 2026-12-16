# Liga-finder

Leitor de cartas de Magic: The Gathering usando a câmera do celular. Identifica a carta, encontra-a no [LigaMagic](https://www.ligamagic.com.br) e permite escolher a edição correta.

## Casos de uso

1. **Compra presencial** — apontar a câmera para uma carta na loja/evento e ver rapidamente preço e edições no LigaMagic.
2. **Coleção** — escanear cartas e adicioná-las à coleção do usuário no LigaMagic.

## Fluxo principal

1. Abrir câmera → capturar frame da carta.
2. Reconhecer a carta (OCR do nome e/ou matching de imagem).
3. Resolver candidatos (nome → lista de edições; usar Scryfall como base canônica de dados).
4. Usuário confirma a edição.
5. Abrir/consultar a página da carta no LigaMagic (preço) ou adicionar à coleção.

## Stack

**Decisão (2026-12-15): PWA primeiro.**

- Motivo: distribuição por link, sem lojas; fluxo (câmera → OCR → busca → LigaMagic) cabe no navegador; validação rápida.
- Base sugerida: Vite + React + TypeScript; dados de cartas via Scryfall API.
- Plano de escape: se câmera/OCR no browser (especialmente Safari iOS) ficar ruim → empacotar com Capacitor; se precisar de reconhecimento contínuo em tempo real → React Native + Expo + vision-camera.

## Especificações

O MVP está dividido em specs incrementais em `docs/specs/` (visão geral: `docs/specs/00-overview.md`; TDD e CI/CD: `docs/specs/TESTING-AND-CI.md`). Cada spec = um PR; critérios de aceite viram testes antes do código.

## Workflow com oh-my-claudecode (OMC)

Este projeto usa **extensivamente** o [oh-my-claudecode](https://github.com/Yeachan-Heo/oh-my-claudecode) e suas skills. A configuração gerenciada pelo OMC fica em `.claude/CLAUDE.md` (não editar o bloco `OMC:START`–`OMC:END` à mão; atualizar com `/oh-my-claudecode:omc-setup --local`).

**Regra:** antes de começar qualquer tarefa não trivial, escolha a skill OMC correspondente em vez de trabalhar "à mão".

| Momento | Skill / agente OMC |
|---|---|
| Ideia vaga, requisitos incertos | `/oh-my-claudecode:deep-interview`, `/oh-my-claudecode:sharpen` |
| Pesquisa (APIs, concorrentes, docs) | `/oh-my-claudecode:research`, agente `document-specialist` |
| Planejar uma spec ou feature | `/oh-my-claudecode:omc-plan` (`--consensus` para decisões arriscadas) |
| Decisão de arquitetura / tipos | `/oh-my-claudecode:architect`, `/oh-my-claudecode:loft` |
| Implementar uma spec de `docs/specs/` | `/oh-my-claudecode:tdd` → `/oh-my-claudecode:execute` (ou `ralph` para execução persistente) |
| Várias specs independentes em paralelo (ex.: F1, F2, F3) | `/oh-my-claudecode:team` |
| Bug / teste falhando | `/oh-my-claudecode:trace`, agente `debugger` |
| CI quebrado no PR | `/oh-my-claudecode:fix-ci` |
| Revisar antes do PR | `/oh-my-claudecode:review`, `/oh-my-claudecode:blast-radius` |
| Criar, revisar ou polir UI (F4, F7, F8) | `/impeccable` (`critique`, `audit`, `polish`, `adapt`) |
| Confirmar que funciona | `/oh-my-claudecode:verify` (nunca declarar pronto sem evidência) |
| Abrir / acompanhar PR | `/oh-my-claudecode:pr`, `/oh-my-claudecode:babysit` |
| Registrar conhecimento do projeto | `/oh-my-claudecode:remember`, `/oh-my-claudecode:wiki` |

**Ciclo padrão por spec:** `omc-plan` (refinar a spec) → `tdd` (testes dos critérios de aceite, red) → `execute` (green + refactor) → `review` → `verify` → `pr`.

- Autoria e revisão em passes separados: quem escreveu não aprova (`code-reviewer` / `verifier`).
- Skills específicas do projeto vão em `.omc/skills/` (versionadas); o resto de `.omc/` é estado local e fica fora do git.

## Estrutura do projeto

```
src/
  App.tsx, main.tsx     # shell do app
  lib/
    ligamagic/          # F1 — monta URLs do LigaMagic (puro)
    scryfall/           # F2 — cliente Scryfall (fila, retry, cache)
    collector/          # F3 — parser do rodapé (puro)
  features/             # F4+ (camera, ocr, recognition, edition-picker)
  test/                 # setup do Vitest e fixtures (fixtures/scryfall)
e2e/                    # Playwright (chromium-mobile, webkit-mobile)
.github/workflows/      # ci.yml (PRs), deploy.yml (main → GitHub Pages)
docs/specs/             # specs do MVP
```

## Comandos

| Comando | O que faz |
|---|---|
| `pnpm dev` | servidor de desenvolvimento |
| `pnpm build` / `pnpm preview` | build de produção / servir o build |
| `pnpm test` | unit + integração (Vitest, sem rede) |
| `pnpm test:coverage` | com cobertura (`src/lib` ≥95%, global ≥80%) |
| `pnpm test:contract` | contrato com a API real do Scryfall (rede) |
| `pnpm gen:edition-ids <csv>` | regenera `src/lib/ligamagic/edition-ids.ts` a partir do CSV de edições do LigaMagic (fora do git) |
| `pnpm phone` | build + preview na rede (porta 4173) para testar no celular: mesmo Wi-Fi pelo IP do PC (só "Escolher foto"; câmera ao vivo exige HTTPS ou `localhost`). Android no USB: `adb reverse tcp:4173 tcp:4173` e abrir `http://localhost:4173` |
| `pnpm e2e` | Playwright; sobe build+preview sozinho. `BASE_URL=...` roda contra uma URL publicada |
| `pnpm lint` / `pnpm typecheck` | oxlint / tsc |
| `pnpm format` / `pnpm format:check` | Prettier (markdown fora) |

- Pre-commit (Husky + lint-staged): oxlint + Prettier + `vitest related` nos arquivos staged.
- CI: o check obrigatório é o job agregador **`ci`**. Deploy em `main` roda o CI inteiro, publica no Pages com `BASE_PATH=/liga-finder/` e faz smoke e2e na URL pública.
- Contrato Scryfall (rede real, funciona no Windows): `pnpm test:contract`.
- **Grafo de código (Graphify):** instale uma vez com `uv tool install graphifyy`. Gere o grafo local com `GRAPHIFY_BACKEND=none graphify extract . --code-only && graphify cluster-only .` (só AST, nada sai da máquina). `graphify-out/` fica fora do git; os hooks em `.claude/settings.json` e a skill `/graphify` estão versionados. Regras de uso na seção "graphify" abaixo.
- **Design (Impeccable):** skill `/impeccable` + agentes `impeccable-*` em `.claude/` (versionados). O detector de design roda via hooks em `.claude/settings.local.json` (pessoal, fora do git): em um clone novo rode `npx impeccable hooks on`. Diagnóstico: `npx impeccable doctor`. Use `/impeccable` para criar, criticar (`critique`), auditar (`audit`) e polir (`polish`) telas — sempre antes de dar uma UI por pronta.

## Convenções

- Idioma do código: inglês; textos de UI: português (pt-BR).
- Commits pequenos e descritivos.
- Não commitar segredos (`.env`, chaves de API).

## Restrições e cuidados

- LigaMagic não tem API pública oficial: preferir deep links/URLs de busca; scraping deve ser leve, com cache e respeitando os termos de uso.
- Reconhecimento deve funcionar com iluminação ruim e cartas em sleeves (reflexo).
- Cartas em português e inglês precisam ser reconhecidas.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, use the graph before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. For a precise structural lookup, run a terse `file:line` command — `graphify def NAME`, `graphify callers NAME` / `graphify callees NAME` (add `--depth 3` for callers of callers), `graphify chain FROM TO`, `graphify importers FILE`, `graphify tests NAME`, or `graphify outline FILE`; `callers` already cross-checks with rg, so do not grep again to confirm. Use `graphify query "<question>"` for a broad question about how a feature spans files. Read raw files only for the lines these commands point to. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
