# F5 — OCR

**Status:** em andamento — base, opção 1 e opção 2 + ajuste manual (modo foto) implementados; falta o golden set de fotos reais · **Depende de:** F4

## Objetivo
Extrair texto das regiões do rodapé e do nome no próprio celular. **Motor: PaddleOCR PP-OCRv5** (desde 2026-12-16; antes tesseract.js — ver "Troca para PaddleOCR" no fim).

## Requisitos
- Uma instância do OCR reutilizável (criada uma vez, lazy na primeira captura).
- ~~Pré-processamento em canvas e whitelist do rodapé~~: eram para o Tesseract; o PaddleOCR lê o recorte colorido direto.
- API: `recognizeRegions({collectorRegion, nameRegion}) → { collectorText, nameText, ms }`.
- Modelos e runtime servidos do próprio domínio (cache do SW em F8), não de CDN externo.
- Meta de tempo: ≤ 3 s por captura em celular médio (medido, logado em `console.debug` dev).

## Golden set (núcleo do TDD desta feature)
- `fixtures/cards/` com **≥30 fotos reais** tiradas com celular: mix de recentes (M20+), PT/EN, sleeve, luz ruim, foil, e 5 pré-2019.
- `fixtures/cards/manifest.json`: `{ file, expected: { set, number, nameEn } }`.
- Teste de acurácia roda OCR + F3 nas fotos no navegador (Playwright, como o e2e de `e2e/camera.spec.ts`), já que o PaddleOCR roda em WebAssembly no browser.

## Critérios de aceite
- [x] ~~Unit: pré-processamento é determinístico~~ — removido com o Tesseract (o PaddleOCR lê o recorte direto); no lugar, unit de `linesOf` (montagem das linhas).
- [ ] Golden: **≥80% das fotos M20+** com `{set, number}` exatos via rodapé; **≥90%** com nome correto (fuzzy F2 mockado) — ou seja, ≥90% chegam numa resposta útil.
- [ ] Golden roda no CI em job separado `ocr-accuracy` (path filter `src/features/ocr/**`, `src/lib/collector/**`, `fixtures/**`) e falha se acurácia cair abaixo da meta.
- [ ] Relatório de acurácia publicado como artefato/summary do job.

## Implementação — opção 1 (2026-12-16)
Fotos tortas ou desalinhadas: em vez de detectar a carta (opção 2, OpenCV/jscanify, adiada), as
regiões têm folga e o OCR procura o padrão do rodapé dentro delas; `rotateAuto` do tesseract.js
endireita inclinações pequenas.

- `src/features/ocr/preprocess.ts`: cinza (Rec. 601) → Otsu → texto escuro em fundo branco
  (o rodapé, claro sobre preto, é invertido). `recognizer.ts` escala ×1–3 até ~1600 px.
- `src/features/ocr/recognizer.ts`: um worker (`eng+por`, `OEM.LSTM_ONLY`, `best_int`), criado na
  primeira captura e reaproveitado; capturas simultâneas entram em fila (a de uma tela já fechada é
  pulada). Trabalho que passa de 20 s descarta o worker e a próxima captura cria outro (worker que
  morre depois de iniciar nunca responde). Cache do IndexedDB em `liga-finder/ocr/4.0.0_best_int`
  (o domínio do Pages é compartilhado entre projetos). Rodapé com whitelist,
  nome texto livre, ambos PSM 6. `console.debug` do tempo em dev.
- Arquivos servidos do próprio domínio (`public/ocr/`, copiados de `node_modules` pelo plugin
  `ocrAssets` em `vite.config.ts`): worker 110 KB, um core LSTM ~3,9 MB (o navegador baixa só a
  variante SIMD que suporta), `eng` 2,9 MB + `por` 1,4 MB. tesseract.js entra num chunk separado (17 KB).
- `src/features/ocr/cleanName.ts`: tira as bordas da barra do nome lidas como `[ |` e linhas soltas.
- Regiões (`src/features/camera/crop.ts`): rodapé −4–62% × 84–106% da carta (pode passar da
  borda); nome 1–85% × 1–14% (folga maior puxava a arte para o OCR).

Medição com OCR real (Chromium headless, Counterspell DSC 114 sobre fundo escuro):

| Variante | Nome | Rodapé |
|---|---|---|
| reta, girada 3°, perspectiva leve, deslocada ~4% | ✅ | ✅ DSC 114 · EN |
| girada 6° | ✅ (WebKit: "Counterspel") | ✅ |
| deslocada ~9%, carta a 60% do quadro | ❌ | ✅ |
| girada 10° / 15° | ❌ | ❌ |

Rodapé 7/9, nome 5/9. Rotação ≥10° pede a opção 2 ou nova foto. Estas variantes são sintéticas:
o golden set (≥30 fotos reais) continua sendo o critério de aceite.

A conferir com o golden set: a inversão (texto claro → escuro) decide pela maioria dos pixels da
região toda; com a região do rodapé passando da carta, mesa clara ou carta de borda branca podem
inverter errado. Nome com custo de mana longo pode trazer um símbolo lido como letra no fim.

## Modo foto — opção 2 + ajuste manual (2026-12-16)
A primeira foto real (Dwynen FDN 0217, sleeve laranja sobre playmat) mostrou que, sem guia na tela,
a carta não fica onde o guia supõe: ocupava ~84% dele e mais para baixo, e o OCR leu "premr" e
nenhum rodapé. Decisão do usuário: detecção automática **e** ajuste manual.

- `src/features/camera/detectCard.ts`: OpenCV.js (`@techstark/opencv-js`, carregado só ao escolher
  uma foto; chunk de 3,95 MB gzip servido pelo próprio domínio). Canny → contornos → maior
  quadrilátero convexo com proporção de carta (altura/largura 1,2–1,65). Em fundo poluído a borda
  externa se funde com o fundo e o resultado costuma ser a moldura interna (2–5% para dentro); as
  regiões do OCR têm folga para isso.
- `src/features/camera/PhotoAdjust.tsx`: a foto com os 4 cantos arrastáveis (toque, mouse; setas do
  teclado, Shift = passo maior). Começa no guia, pula para a detecção se ninguém mexeu antes.
- `src/features/camera/warp.ts`: homografia dos 4 cantos para uma carta plana de 1000 px com 8% de
  margem; as regiões são cortadas dela. A foto é reduzida a 2000 px no maior lado ao ser lida.
- `cleanName` passou a preferir linhas com palavras de ≥3 letras: no WebKit a arte gerava uma
  linha de fragmentos ("Ce NO E oe te od Pp") com mais letras que "Counterspell".

Medição manual com OCR real (Chromium; build de produção; script fora do repo). As imagens do
Counterspell saíram do e2e: ele agora usa só fotos reais (ver "Fotos reais no e2e" abaixo).

| Foto | Opção 1 (guia) | Opção 2 (detecção + carta plana) |
|---|---|---|
| Counterspell: reta, 3°, 6°, perspectiva, deslocada 4% e 9%, pequena | nome 5/7, rodapé 7/7 | 7/7 nos dois |
| Counterspell 10° / 15° | ❌ | ✅ |
| Dwynen (foto real) | "premr" / nada | "Dwynen. Gilt Leaf Daen" / "FON 217 · EN" |

Detecção ~1,5 s e OCR ~1,6 s no desktop (OpenCV já em cache). No WebKit o Dwynen sai
"Gilt eat Daen" / "FOUN 217": **F6 precisa casar código de coleção e nome com tolerância** (O↔D,
letra a mais), confirmando pelo número e pelo nome no Scryfall.

A câmera ao vivo continua usando o guia (a pessoa enquadra); levar a detecção para ela fica para
depois do golden set.

## Fotos reais no e2e e rodapé com limiar local (2026-12-16)

O e2e (Chromium e WebKit) lê 4 fotos de celular de cartas FDN em `e2e/assets`:

| Foto | Nome | Rodapé |
|---|---|---|
| Dwynen 0217, sleeve laranja, playmat | ✅ | `FON 217 · EN` |
| Dwynen 0217, sem sleeve, pano escuro | ✅ | `FON/FDN 217 · EN` |
| Lathril 0242, sleeve, luz do sol | ✅ | `FON 242 · EN` |
| Lathril 0242, sleeve, reflexo forte | ✅ | **foto ruim de propósito**: o teste só exige o nome |

O rodapé das fotos do Lathril saía "CAO 4" / "APPLE 1": o recorte pega o fim da caixa de texto
(clara), e o limiar único (Otsu) ficava entre ela e a borda preta, apagando o texto fino do
rodapé. Agora:

- O rodapé é binarizado com **limiar local** (`binarizeLightText`): cada pixel contra a média da
  vizinhança, só onde a área em volta é escura; a caixa de texto e o sleeve ficam de fora. Se a
  leitura não trouxer um rodapé completo (sigla com idioma, ou `n/total` sem sigla), o OCR tenta de
  novo com o limiar único.
- O parser (F3) lê só o par "número / SIGLA • IDIOMA" quando ele existe, ignorando dígitos soltos
  em volta (`PF 4`), e aceita o rodapé das cartas antes de 2015 (ver F3).

## Troca para PaddleOCR (2026-12-16)

O Tesseract lia a sigla do rodapé errada nas fotos reais (FDN → "FON"/"FOUN") e trocava letras do
nome ("Gilt eat Daen", "Flves"). Trocado pelo **PaddleOCR PP-OCRv5** no navegador
(`@paddleocr/paddleocr-js`, Apache-2.0), priorizando acurácia sobre tempo.

Comparação nos recortes reais de nome e rodapé das 4 fotos (Chromium, desktop; WebKit igual):

| Motor | Download | Nome | Rodapé | Tempo do rodapé |
|---|---|---|---|---|
| tesseract.js (antes) | ~4 MB | "Gilt eat Daen", "Flves" | FON / FOUN, número às vezes errado | ~1,5 s |
| **PP-OCRv5 mobile + reconhecimento latino** | 12 MB de modelos | 4/4 exatos | 4/4 `FDN` + número certo | ~1,3 s |
| PP-OCRv5 mobile (multilíngue) / inglês | 12–20 MB | 4/4 | 4/4 | ~1–1,5 s |
| PP-OCRv6 small | 30 MB | 4/4 (linha inteira) | 4/4 | ~1,9 s |
| PP-OCRv5 server | 165 MB | 4/4 | 4/4 | ~13 s |

Escolha: **PP-OCRv5 mobile (detecção) + `latin_PP-OCRv5_mobile_rec`**: acerta tanto quanto os maiores e
é o único que garante os acentos dos nomes em português.

Como funciona:

- O OCR roda num **worker próprio** (`src/features/ocr/ocr.worker.ts`), fora da tela principal: a tela
  não trava durante a leitura e uma leitura travada é interrompida encerrando o worker (o próximo
  começa com um wasm novo). O worker do próprio SDK não é usado: ele traz ONNX Runtime 1.24 e
  OpenCV 4.10 embutidos, fora de compasso com o runtime servido.
- A página decodifica os recortes em pixels (`ImageData`) e os transfere ao worker, que monta o
  `cv.Mat` para o PaddleOCR (o SDK decodificaria com um canvas do DOM, que o worker não tem; e o
  `OffscreenCanvas` só existe no Safari 16.4+).
- `recognizer.ts` cria o worker na primeira captura e lê os dois recortes numa chamada; `linesOf`
  remonta os pedaços em linhas (dois pedaços são da mesma linha quando o meio de cada um cai na
  altura do outro; a linha mantém a altura do primeiro pedaço) e descarta pedaços com confiança < 0,5.
- Tempo limite: carregar os modelos 120 s (a primeira captura baixa e compila tudo), cada leitura 30 s.
- Modelos: `.tar` oficiais (ONNX) versionados em `models/ocr/` (não estão no npm); o plugin
  `ocr-assets` do Vite copia para `public/ocr/models/` junto com o wasm do ONNX Runtime
  (`ort-wasm-simd-threaded.jsep.wasm`, 28 MB / ~7 MB gzip). Nada vem de CDN (o e2e verifica,
  incluindo as requisições do worker). O plugin `drop-unused-ocr-files` tira do build o worker
  pré-montado do SDK e uma segunda cópia do wasm, que ninguém carrega.
- ONNX Runtime em WebAssembly com **1 thread**: threads exigem os cabeçalhos COOP/COEP, que o GitHub
  Pages não envia.
- O SDK pede OpenCV.js ^4.10; um `pnpm.overrides` usa o 5.0 da detecção da carta (uma versão só).
- O parser (F3) ganhou: sigla e idioma colados sem separador (`FDNENIOHANNES` → `FDN • EN`).
- `snapSetCode` (F3) continua como rede de segurança para siglas lidas erradas.

Pendências:

- **OpenCV baixado duas vezes no modo foto**: a detecção da carta roda na página e o OCR no worker,
  cada um com seu OpenCV (~4 MB gzip cada, só na primeira vez). Próximo passo: rodar a detecção no
  mesmo worker (também tira a detecção da tela principal) e começar a carregar o OCR quando a câmera
  abre.

A medir no celular: tempo da primeira leitura (download ~20 MB com gzip + compilação) e das seguintes.

