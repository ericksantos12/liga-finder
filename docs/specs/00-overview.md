# Liga-finder MVP — Visão geral

**Status:** aprovado · **Data:** 2026-12-15

## Objetivo do MVP

Abrir a câmera do celular, identificar a **edição exata** de uma carta de Magic e redirecionar o usuário para a página do LigaMagic com essa edição selecionada — para comparar preços presencialmente.

## Fora do escopo do MVP

Coleção/exportação, scan em lote, histórico, login, pHash/offline completo, cartas pré-2019 com precisão de edição (cobertas só via seletor manual).

## Decisões base

| Decisão | Escolha | Por quê |
|---|---|---|
| Plataforma | PWA | Ver CLAUDE.md › Stack |
| Framework | Vite + React + TypeScript (strict) | Ecossistema web, rápido |
| Testes unit/integração | Vitest + Testing Library + MSW | Nativo do Vite; MSW mocka Scryfall sem rede |
| Testes e2e | Playwright (Chromium com câmera fake + WebKit mobile) | Câmera fake via `--use-fake-device-for-media-stream` |
| OCR | PaddleOCR PP-OCRv5 no navegador (ONNX Runtime Web) — antes tesseract.js | Roda no device, sem custo de servidor; bem mais preciso em foto (F5) |
| Dados | Scryfall API | Gratuita, edições + nomes PT |
| CI/CD | GitHub Actions | Padrão; repo ainda sem remote — criar no GitHub |
| Hosting | GitHub Pages (HTTPS, exigido p/ câmera) | Grátis, estático. Alternativa: Vercel (preview por PR) |

## Fluxo

```
[F4 Câmera] → frame recortado → [F5 OCR] → texto rodapé / nome
   → [F3 Parser rodapé] → {set, number}
   → [F2 Scryfall] → carta exata  ─┐
   (falha) → nome → fuzzy → prints → [F7 Seletor de edição]
                                   └→ [F1 Link LigaMagic] → redirect
[F6 Orquestrador] coordena tudo · [F8 PWA] empacota · [F0] infra/CI
```

## Ordem incremental (cada spec = 1 PR pequeno, CI verde)

| # | Spec | Depende de | Entregável visível | Andamento (2026-12-16) |
|---|---|---|---|---|
| F0 | [Bootstrap + CI](F0-bootstrap-ci.md) | — | App "hello" no Pages, CI verde | ✅ |
| F1 | [Link LigaMagic](F1-ligamagic-link.md) | F0 | função pura + tabela de siglas | ✅ |
| F2 | [Cliente Scryfall](F2-scryfall-client.md) | F0 | busca manual por nome funcionando | ✅ |
| F3 | [Parser do rodapé](F3-collector-parser.md) | F0 | função pura | ✅ (também rodapé antes de 2015: só número) |
| F7 | [Seletor de edição + resultado](F7-edition-picker.md) | F1, F2 | **MVP manual**: digita nome → escolhe edição → LigaMagic | ✅ |
| F4 | [Câmera](F4-camera.md) | F0 | preview + captura recortada | ✅ falta teste em celular real |
| F5 | [OCR](F5-ocr.md) | F4 | texto do rodapé/nome a partir da foto | 🟡 implementado; falta golden set (≥30 fotos) e tempo no celular |
| F6 | [Orquestrador de reconhecimento](F6-recognition.md) | F2, F3, F5, F7 | **MVP completo**: foto → LigaMagic | ✅ falta medir no celular real |
| F8 | [PWA instalável](F8-pwa.md) | F6 | instalar na tela inicial, cache | — |
| F9 | [Edições mais parecidas com o scan](F9-image-ranked-editions.md) | F6, F7 | grade começa pelas edições com a arte da foto, com selos para diferenciar | 📝 proposta (spike: `spikes/image-match/RESULT.md`) |

F1/F2/F3 são independentes e podem ser feitos em paralelo. F7 antes da câmera dá um produto utilizável cedo (busca manual).

O golden set da F5 (fotos reais do usuário) pode correr em paralelo à F6: a F6 testa com deps fake e não depende da acurácia final do OCR.

## Estratégia de testes e CI/CD

Ver [TESTING-AND-CI.md](TESTING-AND-CI.md).

## Riscos globais

| Risco | Mitigação |
|---|---|
| URL `&ed=` do LigaMagic não seleciona edição como esperado | Validar manualmente antes de F1 (tarefa F1.0); fallback para `view=cards/search` |
| Siglas LigaMagic ≠ Scryfall (`5e` vs `5ed`) | Resolvido em F1: tabela gerada sigla Scryfall → `edid` do LigaMagic; fora dela, abre a carta sem edição |
| OCR do rodapé ruim no celular real | Golden set de fotos reais (F5) com meta mensurável; fallback nome + seletor. Nas fotos reais a sigla sai com erros (FDN → FON/FOUN): F6 casa sigla com tolerância e confirma por número + nome |
| Safari iOS sem controle de foco/torch | Fallback "Usar foto" (F4): câmera nativa ou foto da galeria |
| Rate limit Scryfall (~2 req/s em search) | Fila + cache em F2 |
| Mudanças no site LigaMagic | Só deep links, zero scraping |
