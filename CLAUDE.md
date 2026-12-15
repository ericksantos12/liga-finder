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
| `pnpm e2e` | Playwright; sobe build+preview sozinho. `BASE_URL=...` roda contra uma URL publicada |
| `pnpm lint` / `pnpm typecheck` | oxlint / tsc |
| `pnpm format` / `pnpm format:check` | Prettier (markdown fora) |

- Pre-commit (Husky + lint-staged): oxlint + Prettier + `vitest related` nos arquivos staged.
- CI: o check obrigatório é o job agregador **`ci`**. Deploy em `main` roda o CI inteiro, publica no Pages com `BASE_PATH=/liga-finder/` e faz smoke e2e na URL pública.
- Contrato Scryfall (rede real): `SCRYFALL_CONTRACT=1 pnpm vitest run client.contract`.

## Convenções

- Idioma do código: inglês; textos de UI: português (pt-BR).
- Commits pequenos e descritivos.
- Não commitar segredos (`.env`, chaves de API).

## Restrições e cuidados

- LigaMagic não tem API pública oficial: preferir deep links/URLs de busca; scraping deve ser leve, com cache e respeitando os termos de uso.
- Reconhecimento deve funcionar com iluminação ruim e cartas em sleeves (reflexo).
- Cartas em português e inglês precisam ser reconhecidas.
