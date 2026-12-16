# F7 — Busca manual, seletor de edição e tela de resultado

**Status:** implementado · **Depende de:** F1, F2

## Antes de implementar (design com Impeccable)
Primeira tela real do app: o design é definido aqui, antes do código.
1. `/impeccable shape` das três telas abaixo: fluxo, estados (carregando, erro, sem resultado) e hierarquia; define a identidade visual e gera o `DESIGN.md`.
2. Implementar (`tdd` → `execute`) seguindo o `DESIGN.md`.
3. Antes do PR: `/impeccable critique`, `/impeccable audit` (WCAG 2.2 AA + uso com uma mão, ver `PRODUCT.md`) e `/impeccable polish`.

## Objetivo
Primeiro produto utilizável (sem câmera): digitar nome → escolher edição → abrir LigaMagic. Depois é reutilizado pelo orquestrador (F6).

## Design (shape confirmado em 2026-12-15)
- **Modo:** operar (tarefa). Reconhecimento da edição **pela arte e moldura**.
- **Direção visual — Fichário de cartas:** fundo preto de página de fichário (`#15171C`), bolsos com borda plástica e brilho no topo, texto `#EDEFF2`, um único destaque laranja (`#E8642C`) para seleção e ação principal, fonte do sistema.
- **Gesto característico:** a edição tocada "sai do bolso" (sobe, ganha sombra e borda laranja), como puxar a carta do fichário. Com movimento reduzido, só a borda.
- **Disciplinas:** topo da grade mostra o intervalo de anos à vista (ex.: 2024–2010); arte nunca tingida nem coberta; grade reflui por bolsos inteiros.
- **Em aberto:** fundo escuro sob luz forte de loja. A crítica (2026-12-15) recomenda variante clara via `prefers-color-scheme`; decisão adiada para depois do teste num celular real na loja. Bordas (≥3:1) e número da edição já reforçados.

## Telas
1. **Busca manual**: campo de nome (EN ou PT), debounce 300 ms, mostra a carta via fuzzy. Estados: vazio (dica), carregando, sem resultado, erro de rede com "Tentar de novo".
2. **Seletor de edição**: grade de miniaturas (`image_uris.small`) em bolsos de 3 colunas (mais em telas largas) com sigla, nº e ano; ordenado do mais recente; **filtro por sigla, nome da coleção ou ano**; edição sugerida (de F6) primeiro e marcada (`aria-current`). Estados: 1 a 50+ impressões, filtro sem resultado com "Limpar filtro".
3. **Resultado**: imagem grande da edição escolhida, nome EN/PT, coleção, sigla, nº e ano, botão primário **"Ver no LigaMagic"** (`<a href target="_blank" rel="noopener">` com URL de F1, passando `collectorNumber`) e "Buscar outra". Botão principal fixo embaixo, ao alcance do polegar.
   - Fora da F7: abrir o LigaMagic automaticamente (fica para F6, desligado no MVP).

## Requisitos
- Textos de UI em pt-BR; acessível (labels, foco, contraste AA, alvos ≥44px).
- Mobile-first, funciona em 360px de largura.
- Loading/empty/erro para cada tela.

## Critérios de aceite
- [x] RTL: digitar "Lightning Bolt" (MSW) mostra a carta; selecionar edição `m11` → link `href` igual a `buildLigaMagicUrl` correspondente.
- [x] RTL: digitar "Raio" (PT) chega na mesma carta.
- [x] RTL: edição sugerida aparece primeiro e marcada (`aria-current`).
- [x] RTL: erro de rede mostra mensagem e botão tentar de novo.
- [x] axe (vitest-axe) sem violações nas 3 telas.
- [x] E2E: fluxo manual completo em `chromium-mobile` e `webkit-mobile`.
