# F6 — Orquestrador de reconhecimento

**Status:** aprovado · a implementar · **Depende de:** F2, F3, F5, F7

## Objetivo
Coordenar captura → OCR → identificação → resultado, com fallbacks claros.

## Algoritmo
1. OCR das regiões (F5).
2. `parseCollectorLine` (F3). Se ok → `getCardBySetNumber(set, number, lang)` (F2).
   - Encontrou e (se `nameText` disponível) nome bate por similaridade ≥0.6 → **match exato** → tela de resultado com a edição pré-selecionada.
   - Divergência nome × rodapé → tratar como ambíguo (ir ao passo 3, destacando a edição do rodapé).
3. Fallback: `getCardByFuzzyName(nameText)` → `listPrints` → **seletor de edição** (F7).
4. Nada encontrado → "Não reconheci. Tentar de novo / Digitar nome" (busca manual F7).

## Entrada vinda da F5 (o que o OCR entrega de fato)
Medido com fotos reais (F5, 2026-12-16):
- **Sigla com erro de leitura:** FDN sai "FON" ou "FOUN". Antes de desistir do rodapé, tentar siglas
  parecidas (distância de edição ≤1–2, trocas O↔D, U a mais) e aceitar a que tiver a carta com aquele
  número **e** nome parecido.
- **Nome com letras trocadas:** "Gilt eat Daen", "Flves": a comparação de nome tem de ser tolerante
  (similaridade, não igualdade).
- **Rodapé antigo (antes de 2015):** F3 devolve só `{ number }`, sem `set`. Caminho: fuzzy pelo nome
  → `listPrints` → filtrar pelas impressões com aquele `collector_number`; uma só → match; várias →
  seletor com elas destacadas.
- **Foto ruim** (reflexo forte): o rodapé pode não vir; o nome costuma vir → fallback do passo 3.

## Modelagem
Máquina de estados explícita (reducer ou XState-lite): `idle → capturing → recognizing → (matched | choosing | failed)`. Toda lógica pura em `recognize(deps)(input)` com dependências injetadas (OCR, Scryfall) → testável sem browser.

## Critérios de aceite
- [ ] Unit com deps fake: rodapé válido + nome consistente → `matched` com a carta certa, **0** chamadas a fuzzy.
- [ ] Rodapé `null` → fuzzy → `choosing` com prints.
- [ ] Rodapé aponta carta com nome diferente → `choosing` com a edição do rodapé destacada.
- [ ] Sigla lida errada ("FON 217" + nome "Dwynen…") → acha FDN 217 pela sigla parecida → `matched`.
- [ ] Rodapé sem sigla (`{ number: '87' }`) + nome → prints filtrados pelo número → `matched` (uma) ou `choosing` (várias).
- [ ] Tudo falha → `failed`.
- [ ] Erro de rede Scryfall → `failed` com mensagem "sem conexão", botão tentar de novo.
- [ ] E2E (Playwright, câmera fake com y4m de carta conhecida + MSW/rotas mockadas): captura → tela de resultado com edição correta → link aponta para URL esperada de F1.
- [ ] Tempo total captura→resultado ≤ 5 s no Pixel emulado (medido no e2e, soft assert).
