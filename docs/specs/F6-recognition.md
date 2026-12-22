# F6 — Orquestrador de reconhecimento

**Status:** implementado (falta medir no celular real) · **Depende de:** F2, F3, F5, F7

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
- **Sigla com erro de leitura:** FDN sai "FON" ou "FOUN". `snapSetCode` (F3) já corrige para a sigla
  conhecida mais próxima; a F6 confirma pela carta com aquele número **e** nome parecido.
- **Nome com letras trocadas:** "Gilt eat Daen", "Flves": a comparação de nome tem de ser tolerante
  (similaridade, não igualdade).
- **Rodapé antigo (antes de 2015):** F3 devolve só `{ number }`, sem `set`. Caminho: fuzzy pelo nome
  → `listPrints` → filtrar pelas impressões com aquele `collector_number`; uma só → match; várias →
  seletor com elas destacadas.
- **Foto ruim** (reflexo forte): o rodapé pode não vir; o nome costuma vir → fallback do passo 3.

## Modelagem
Máquina de estados explícita (reducer ou XState-lite): `idle → capturing → recognizing → (matched | choosing | failed)`. Toda lógica pura em `recognize(deps)(input)` com dependências injetadas (OCR, Scryfall) → testável sem browser.

**Como ficou:** `recognize({ client })(textoDoOcr)` em `src/features/recognition/recognize.ts` devolve
`matched | choosing | failed`. O OCR continua injetado na tela de captura (`CapturePreview`), que mostra o
que foi lido enquanto a busca corre; sem conexão, "Tentar de novo" repete só a busca. Os estados
`idle/capturing/recognizing` são as telas do `App`.

- **Rodapé sem nome lido:** só vale como `matched` se foi lido sem correção; senão, `choosing`.
- **Nome em outro idioma:** se a busca pelo nome chega à mesma carta do rodapé, é `matched`.
- **Carta antes de 2015:** o número só vale como `matched` se o nome achado parece o nome lido. Carta antiga em
  português costuma cair em `choosing`, com a edição do número em destaque.
- **Rodapé de outra carta:** ela entra na grade em destaque, junto das edições do nome lido.

## Critérios de aceite
- [x] Unit com deps fake: rodapé válido + nome consistente → `matched` com a carta certa, **0** chamadas a fuzzy.
- [x] Rodapé `null` → fuzzy → `choosing` com prints.
- [x] Rodapé aponta carta com nome diferente → `choosing` com a edição do rodapé destacada.
- [x] Sigla lida errada ("FON 217" + nome "Dwynen…") → acha FDN 217 pela sigla parecida → `matched`.
- [x] Rodapé sem sigla (`{ number: '87' }`) + nome → prints filtrados pelo número → `matched` (uma) ou `choosing` (várias).
- [x] Tudo falha → `failed`.
- [x] Erro de rede Scryfall → `failed` com mensagem "sem conexão", botão tentar de novo.
- [x] E2E (Playwright, câmera fake com y4m de carta conhecida + MSW/rotas mockadas): captura → tela de resultado com edição correta → link aponta para URL esperada de F1.
- [x] Tempo "Ler carta"→resultado ≤ 5 s no Pixel emulado. Medido no desktop (2026-12-21, Scryfall simulado, sem outros testes em paralelo): ~4 s na primeira leitura, que carrega os modelos, e ~1,4 s nas seguintes. O e2e imprime o tempo, mas não falha por ele: com 8 testes em paralelo a primeira leitura chegou a 10 s.
