# F5 — OCR

**Status:** aprovado · a implementar · **Depende de:** F4

## Objetivo
Extrair texto das regiões do rodapé e do nome com tesseract.js, rodando em Web Worker.

## Requisitos
- tesseract.js com worker reutilizável (criado uma vez, lazy na primeira captura); idiomas `eng` (+ `por` para nome).
- Pré-processamento em canvas: escala ×2–3 do rodapé, escala de cinza, binarização (Otsu ou adaptativa), contraste.
- Rodapé: `tessedit_char_whitelist` = `A-Z0-9/•·★☆ ` e PSM de linha única/bloco.
- API: `recognizeRegions({collectorRegion, nameRegion}) → { collectorText, nameText, ms }`.
- Arquivos de idioma servidos do próprio domínio (cache do SW em F8), não de CDN externo.
- Meta de tempo: ≤ 3 s por captura em celular médio (medido, logado em `console.debug` dev).

## Golden set (núcleo do TDD desta feature)
- `fixtures/cards/` com **≥30 fotos reais** tiradas com celular: mix de recentes (M20+), PT/EN, sleeve, luz ruim, foil, e 5 pré-2019.
- `fixtures/cards/manifest.json`: `{ file, expected: { set, number, nameEn } }`.
- Teste `ocr.golden.test.ts` (Vitest em Node com tesseract.js) roda pré-processamento + OCR + F3 e mede acurácia.

## Critérios de aceite
- [ ] Unit: pré-processamento é determinístico (snapshot de histograma/hash da imagem resultante).
- [ ] Golden: **≥80% das fotos M20+** com `{set, number}` exatos via rodapé; **≥90%** com nome correto (fuzzy F2 mockado) — ou seja, ≥90% chegam numa resposta útil.
- [ ] Golden roda no CI em job separado `ocr-accuracy` (path filter `src/features/ocr/**`, `src/lib/collector/**`, `fixtures/**`) e falha se acurácia cair abaixo da meta.
- [ ] Relatório de acurácia publicado como artefato/summary do job.
