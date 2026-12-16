# F7 — Busca manual, seletor de edição e tela de resultado

**Status:** aprovado · a implementar · **Depende de:** F1, F2

## Antes de implementar (design com Impeccable)
Primeira tela real do app: o design é definido aqui, antes do código.
1. `/impeccable shape` das três telas abaixo: fluxo, estados (carregando, erro, sem resultado) e hierarquia; define a identidade visual e gera o `DESIGN.md`.
2. Implementar (`tdd` → `execute`) seguindo o `DESIGN.md`.
3. Antes do PR: `/impeccable critique`, `/impeccable audit` (WCAG 2.2 AA + uso com uma mão, ver `PRODUCT.md`) e `/impeccable polish`.

## Objetivo
Primeiro produto utilizável (sem câmera): digitar nome → escolher edição → abrir LigaMagic. Depois é reutilizado pelo orquestrador (F6).

## Telas
1. **Busca manual**: campo de nome (EN ou PT), debounce 300 ms, mostra a carta via fuzzy.
2. **Seletor de edição**: grade de miniaturas (`image_uris.small`) com nome da coleção, sigla, nº e ano; ordenado do mais recente; edição sugerida (de F6) destacada e no topo.
3. **Resultado**: imagem grande da edição escolhida, nome EN/PT, coleção, botão primário **"Ver no LigaMagic"** (`<a href target="_blank" rel="noopener">` com URL de F1) e "Escanear outra".
   - Opção configurável "abrir LigaMagic automaticamente ao reconhecer com certeza" (default: desligado no MVP; o clique evita pop-up bloqueado).

## Requisitos
- Textos de UI em pt-BR; acessível (labels, foco, contraste AA, alvos ≥44px).
- Mobile-first, funciona em 360px de largura.
- Loading/empty/erro para cada tela.

## Critérios de aceite
- [ ] RTL: digitar "Lightning Bolt" (MSW) mostra a carta; selecionar edição `m10` → link `href` igual a `buildLigaMagicUrl` correspondente.
- [ ] RTL: digitar "Raio" (PT) chega na mesma carta.
- [ ] RTL: edição sugerida aparece primeiro e marcada (`aria-current`).
- [ ] RTL: erro de rede mostra mensagem e botão tentar de novo.
- [ ] axe (vitest-axe) sem violações nas 3 telas.
- [ ] E2E: fluxo manual completo em `chromium-mobile` e `webkit-mobile`.
