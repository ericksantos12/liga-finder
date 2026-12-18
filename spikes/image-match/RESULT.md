# Spike — identificar a edição pela imagem (método 3): resultado

2026-12-17 · plano: `.omc/plans/spike-image-edition-match.md` · código: este diretório (fora de `src/`, CI e build)

## Pergunta

Com o nome da carta e a foto recortada pelos cantos, comparar a foto com a imagem de cada impressão no
Scryfall põe a impressão certa em 1º, inclusive com câmera ruim?

## Resposta curta

- **A arte certa, sim.** Os hashes de imagem acertam a **arte** (o grupo de impressões com o mesmo
  `illustration_id`) em ≥ 95% dos casos, inclusive com a foto degradada. Isso passa o corte de 90% do plano.
- **A impressão exata, não.** Reimpressões com a mesma arte não se separam: nas fotos reais a impressão
  certa nunca ficou sozinha em 1º com segurança. Essas reimpressões são comuns: a arte da FDN 217 se repete
  em 5 das 6 impressões de Dwynen, e a da FDN 242 em 4 das 7 de Lathril.
- **Câmera ruim quebra antes a detecção dos cantos do que a comparação.** O `findCardQuad` falhou em 3 das 4
  fotos reais degradadas e em 32 dos 77 casos sintéticos degradados. Com os cantos acertados à mão, a
  comparação continua acertando a arte.

**Recomendação: seguir**, com escopo menor que "achar a edição". A imagem **filtra o seletor de edição**
(mostra primeiro as impressões com a arte da foto). O **rodapé** (sigla + número), quando legível, continua
escolhendo a impressão exata. Isto vira uma spec própria; o pHash sai de "fora do MVP" em
`docs/specs/00-overview.md:11` só se essa spec for aprovada.

## Como foi medido

- **Referências:** 226 imagens `normal` (488×680) de todas as impressões em papel de 5 cartas
  (`fetch-refs.mjs`; cartas dupla-face e impressões só digitais ficaram fora).
- **Pipeline:** `findCardQuad` → `warpCard` do app → três assinaturas (`main.ts`):
  - **A:** dHash de 64 bits da caixa de arte;
  - **B:** dHash de 64 bits da carta inteira;
  - **C:** histograma HSV 30×32 comparado por Bhattacharyya.
- **Câmera ruim simulada:** lado maior em 640 px, desfoque σ=2, ruído σ=10 com semente fixa, JPEG q=40.
  Quando o `findCardQuad` falha na foto degradada, uso os cantos da foto limpa (simula a pessoa arrastando os
  pontos) e conto a falha à parte.
- **Casos sintéticos:** para Lightning Bolt (34 artes), Counterspell (27) e Llanowar Elves (16), uma impressão
  por arte é colada com perspectiva sobre um fundo, vira "foto" e é comparada com todas as impressões da carta.
- **Determinismo:** rodei duas vezes e o ranking saiu idêntico.

## Fotos reais (4 fotos × limpa/degradada = 8 casos)

"Arte" é a posição do primeiro resultado com a arte certa. "Exata" é a posição da impressão FDN certa.
"Margem" é a melhor distância de arte errada menos a melhor de arte certa: positiva quer dizer que a arte
certa venceu (A e B em bits de 64; C em Bhattacharyya).

| Foto | Cantos achados | A arte / exata / margem | B arte / exata / margem | C arte / exata |
|---|---|---|---|---|
| dwynen photo | sim | 1 / 2 / 17 | 1 / 3 / 6 | 1 / 5 |
| dwynen photo, degradada | **não** | 1 / 2 / 17 | 1 / 5 / 8 | 1 / 5 |
| dwynen nosleeve | sim | 1 / 2 / 15 | 1 / 5 / 6 | 1 / 3 |
| dwynen nosleeve, degradada | **não** | 1 / 2 / 17 | 1 / 5 / 6 | 1 / 5 |
| lathril sun | sim | 1 / 2 / 31 | 1 / 2 / 18 | **2** / 4 |
| lathril sun, degradada | sim | 1 / 3 / 13 | 1 / 1 / 13 | **2** / 3 |
| lathril glare | sim | 1 / 2 / 13 | 1 / 2 / 14 | **2** / 3 |
| lathril glare, degradada | **não** | 1 / 2 / 13 | 1 / 2 / 11 | **2** / 2 |
| **Arte certa em 1º** | | **8/8** | **8/8** | 4/8 |

- **Por que C erra Lathril:** o histograma confunde com a FDN 410 (borderless), que tem as mesmas cores.
- **Limite das fotos reais:** com só 2 ou 3 artes por carta, mesmo um chute acertaria a arte com frequência.
  O que conta aqui é a **margem**: 6 a 31 bits de folga, inclusive no reflexo degradado
  (`out/lathril-fdn-242-glare-degraded.png`, onde o nome nem é legível).

## Casos sintéticos (77 artes distintas × limpa/degradada)

| Assinatura | Arte certa em 1º, limpa | Arte certa em 1º, degradada |
|---|---|---|
| A — arte | 76/77 (99%) | 73/77 (95%) |
| B — carta inteira | 77/77 (100%) | 75/77 (97%) |
| C — histograma | 77/77 (100%) | 76/77 (99%) |

- **Onde errou:** impressões showcase/Secret Lair com molduras diferentes (`sld-1879`, `slz-305`, `tle-32`,
  `slz-81`). Ali a caixa de arte fixa de A pega a moldura em vez da arte.
- **Por que é otimista:** a "foto" vem do mesmo arquivo da referência. Por isso a separação de impressões
  com a mesma arte (18 a 24 de 24) **não vale** como evidência: as fotos reais mostram que isso não se
  sustenta.

## Detecção dos cantos (achado colateral)

| Conjunto | Limpa | Degradada |
|---|---|---|
| Sintético | 75/77 | 45/77 |
| Fotos reais | 4/4 | 1/4 |

O desfoque e a resolução baixa apagam a borda que o Canny (limiares 40/120) procura. É o primeiro ponto a
falhar com câmera ruim, antes do OCR e antes da comparação de imagem.

## Tempo (desktop, Chromium)

| Etapa | Tempo |
|---|---|
| Assinatura A+B+C de uma imagem | ~4,8 ms |
| Foto inteira: cantos + recorte + assinatura + ranking | 30–63 ms |
| Download de uma referência `normal` (~80 KB) | ~150 ms, mais a pausa de 120 ms pedida pelo Scryfall |

Uma carta com 70 impressões custa ~10 s de download sem cache. Na spec, as referências precisam vir em
miniatura (`small`, ~15 KB), só das artes distintas, ou de um índice pré-calculado.

## Miniatura `small` em vez de `normal` (2026-12-17)

`IMG=small` nos dois scripts usa a miniatura de 146×204 px (~15 KB, a mesma que a grade da F7 já mostra)
como referência:

| Assinatura | Fotos reais | Sintéticos limpos | Sintéticos degradados |
|---|---|---|---|
| A — arte, `normal` → `small` | 8/8 → 8/8 (margem mín. 13 → 13) | 76 → 75 de 77 | 73 → 73 de 77 |
| B — carta, `normal` → `small` | 8/8 → 8/8 (margem mín. 6 → 9) | 77 → 76 de 77 | 75 → 74 de 77 |

São 3,6 MB em vez de 26 MB para as 226 referências. O CDN (`cards.scryfall.io`) e os símbolos
(`svgs.scryfall.io`) respondem `Access-Control-Allow-Origin: *`, então o navegador pode ler os pixels.
Spec que segue daqui: `docs/specs/F9-image-ranked-editions.md`.

## O que não foi testado

- Celular real (só o Chromium desktop).
- Mais que 2 cartas reais. O conjunto de ≥ 30 fotos continua sendo o próximo passo para confirmar.
- Cartas antigas (moldura de 1993/1997), dupla-face, foil com reflexo forte, carta em português (a arte é a
  mesma, então em tese funciona).
- O caso em que o OCR do nome falha. O método parte do nome: na foto degradada com reflexo, o nome está
  ilegível, então nesse caso o fluxo inteiro ainda falha.

## Para a spec, se seguir

1. **Assinaturas:** usar A + B juntas. Descartar C, que erra entre impressões de cores parecidas.
2. **Resultado:** a saída é "artes mais prováveis" para ordenar o `EditionPicker`, não uma edição escolhida
   sozinha.
3. **Detecção dos cantos em foto ruim:** melhorar antes, ou pedir o ajuste manual que já existe.

## Reproduzir

```
node spikes/image-match/fetch-refs.mjs   # baixa as referências em cache/ (fora do git)
node spikes/image-match/run.mjs          # escreve out/results.json e os PNGs recortados
IMG=small node spikes/image-match/fetch-refs.mjs && IMG=small node spikes/image-match/run.mjs   # com miniaturas
```
