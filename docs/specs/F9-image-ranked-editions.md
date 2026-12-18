# F9 — Edições mais parecidas com o scan

**Status:** proposta (2026-12-17) · **Depende de:** F6 (o scan chega ao seletor), F7 (grade de edições)
· **Base:** spike `spikes/image-match/RESULT.md`

## Objetivo
Depois do scan, quando o rodapé não decide a edição sozinho, mostrar a grade de edições **começando pelas
mais parecidas com a foto**. Cada bolso mostra **o que conferir na carta física** para a pessoa achar a
edição certa sem conhecer as coleções.

O spike mostrou o limite: a imagem acerta a **arte** (≥ 95%, inclusive com câmera ruim), mas não separa
reimpressões com a **mesma arte**. Para essas, quem decide é a pessoa, ajudada pelos selos de diferença,
ou o rodapé, quando legível.

## Comportamento

### 1. Grade ordenada pela foto
- **Seção "Mais parecidas com a sua foto"** no topo: as edições do grupo de arte mais próximo. Se o 2º grupo
  ficar a ≤ 4 bits do 1º (empate técnico), ele entra também.
- **Dentro do grupo:** a edição lida no rodapé (F6) primeiro e marcada (`aria-current`), como já faz a F7;
  as demais em ordem de ano, da mais recente para a mais antiga.
- **Seção "Outras edições":** o resto, na ordem atual da F7. O filtro por sigla, coleção ou ano continua
  valendo nas duas seções.
- **Sem foto** (busca manual) ou **sem miniaturas carregadas:** a ordem da F7, sem mudança.

### 2. Como identificar a edição (em cada bolso)
O que a pessoa consegue conferir olhando a carta física:

| Na carta | No bolso | Fonte no Scryfall |
|---|---|---|
| Símbolo da coleção (à direita da linha de tipo) | o símbolo em SVG, na cor da raridade | `/sets/{code}` → `icon_svg_uri`; `rarity` |
| Rodapé (2015+) | sigla e nº, como hoje | `set`, `collector_number` |
| Ano | ano, como hoje | `released_at` |
| Borda e moldura | selo: "Sem borda", "Borda branca", "Moldura antiga", "Arte estendida", "Showcase" | `border_color`, `frame`, `frame_effects`, `full_art` |
| Carimbos de promo | selo: "Pré-lançamento" (data carimbada), "Promo" | `promo_types` |
| Acabamento | selo: "Só foil", "Etched" | `finishes` |

- **No grupo "Mais parecidas":** cada bolso destaca **só o que difere** das outras edições do mesmo grupo
  (ex.: "Diferença: borda branca"). Se nada difere, mostra "Igual às outras: confira sigla e nº no
  rodapé".
- **Selos são texto**, nunca só cor (WCAG); a arte continua sem tinta nem sobreposição (disciplina da F7).

### 3. Comparar com a foto
- **"Comparar"** em cada bolso do grupo abre a foto recortada do scan ao lado da edição em tamanho
  `normal`.
- **Entre as edições do grupo:** troca deslizando ou pelos botões anterior/próximo.
- **Escolher:** "É esta" leva à tela de resultado da F7.
- **Fechar:** com Esc ou "Voltar", e o foco volta ao bolso de origem.

## Técnica
- **Módulo puro** `src/features/image-match/`:
  - `signature(pixels)` com as assinaturas A (dHash 64 bits da caixa de arte) e B (dHash 64 bits da carta
    inteira), usando o OpenCV já carregado.
  - `rankByArt(photoSig, prints)` agrupa por `illustration_id` e ordena pela soma das distâncias de
    Hamming A+B.
  - O código do spike (`spikes/image-match/main.ts`) é o ponto de partida. C (histograma) fica de fora,
    porque errou entre edições de cores parecidas.
- **Referências:**
  - **Imagens:** as miniaturas `image_uris.small` que a grade já baixa, carregadas com
    `crossOrigin="anonymous"`. O CDN responde `Access-Control-Allow-Origin: *` (conferido em 2026-12-17).
    Com `small`, o resultado do spike foi o mesmo de `normal` (8/8 nas fotos reais; 95–99% nos sintéticos).
  - **Uma assinatura por arte:** uma por `illustration_id`. Lightning Bolt tem 70 edições e 34 artes.
  - **Prioridade de carga:** as miniaturas fora da tela carregam em segundo plano, com prioridade baixa.
- **Foto:** o recorte que a F4/F6 já produz (cantos detectados ou ajustados pela pessoa).
- **Tipos:** `Card` (`src/lib/scryfall/types.ts`) ganha `illustration_id`, `border_color`, `frame`,
  `frame_effects`, `full_art`, `promo_types`, `finishes` e `rarity`. O cliente da F2 deixa de descartá-los.
- **Símbolos das coleções:** `/sets` uma vez, guardado no cache da F2 (1 requisição, não uma por coleção).
- **Fallback:** cartas sem `illustration_id` ou dupla-face entram em "Outras edições".

## Critérios de aceite
- [ ] **Unit (assinatura):** `signature` de duas miniaturas da mesma arte (fixtures do spike) fica a ≤ 10
      bits; de artes diferentes, a ≥ 20 bits.
- [ ] **Unit (ranking):** `rankByArt` agrupa por `illustration_id`, põe o grupo mais próximo primeiro e, no
      empate técnico (≤ 4 bits), inclui o 2º grupo.
- [ ] **Unit (selos):** `differences(grupo)` devolve só os selos que diferem dentro do grupo, em pt-BR; num
      grupo sem diferença, devolve o aviso "confira sigla e nº".
- [ ] **Unit (golden do spike):** as 4 fotos reais de `e2e/assets/` põem a arte certa em 1º, com assinaturas
      das referências salvas como fixture (sem rede).
- [ ] **RTL:** com uma assinatura de foto que casa com a arte X, a seção "Mais parecidas com a sua foto"
      lista o grupo X; sem foto, a grade fica igual à da F7.
- [ ] **RTL:** a edição do rodapé aparece primeiro no grupo e marcada (`aria-current`).
- [ ] **RTL:** "Comparar" mostra foto e edição lado a lado, troca entre as edições do grupo, "É esta" leva
      ao resultado, e Esc devolve o foco ao bolso.
- [ ] **axe:** sem violações na grade e em "Comparar".
- [ ] **E2E** (`chromium-mobile` e `webkit-mobile`): scan da foto `lathril-fdn-242-sun.jpg` com o rodapé
      ilegível (simulado) mostra o grupo da FDN 242 em "Mais parecidas".
- [ ] **Tempo:** com as miniaturas carregadas, o ranking leva ≤ 300 ms no desktop. Medir também no celular
      real e registrar aqui.

## Riscos

| Risco | Mitigação |
|---|---|
| Mesma arte em várias edições | Selos de diferença + "Comparar" + rodapé quando legível; a imagem nunca escolhe sozinha |
| Câmera ruim: `findCardQuad` falha (3 de 4 fotos degradadas no spike) | A pessoa ajusta os cantos (F4); melhorar a detecção fica fora desta spec |
| OCR do nome falha: sem nome, não há lista de edições | Fora de escopo (exigiria índice offline); cai na busca manual |
| Moldura antiga ou showcase desloca a caixa de arte | A assinatura B (carta inteira) compensa; erros do spike foram nesses casos |
| Muitas edições (Counterspell: 79) | Uma assinatura por arte; miniaturas `small` (~15 KB); carga em segundo plano |
| Amostra pequena (2 cartas reais) | Validar com o golden set de ≥ 30 fotos da F5 antes de marcar como implementado |

## Fora de escopo
Índice offline de todas as cartas, identificação sem o nome, embeddings (CLIP), detectar foil pela foto,
melhorar a detecção dos cantos.
