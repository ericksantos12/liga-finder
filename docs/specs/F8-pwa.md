# F8 — PWA instalável

**Status:** aprovado · a implementar · **Depende de:** F6

## Objetivo
Instalar na tela inicial e abrir rápido na loja, mesmo com rede ruim.

## Requisitos
- `vite-plugin-pwa` (Workbox): manifest (nome "Liga-finder", ícones 192/512 + maskable, `display: standalone`, `start_url`, tema).
- Precache do shell do app + modelos e runtime do OCR (`ocr/models/*.tar`, `ocr/ort/*.wasm`, ~20 MB com gzip; avaliar cache sob demanda em vez de precache).
- Runtime cache Scryfall: `StaleWhileRevalidate` para `/cards/*` (24 h, max 500 entradas); imagens `CacheFirst` (7 dias, max 300).
- Prompt de atualização quando houver nova versão ("Nova versão disponível — atualizar").
- Offline sem cache da carta → mensagem clara "Sem conexão" (OCR ainda roda, mostra nome/sigla lidos e link montado se possível).

## Critérios de aceite
- [ ] Lighthouse CI (job no `ci.yml`): PWA installable ✓, Performance ≥85, Accessibility ≥95 (mobile).
- [ ] E2E: segunda visita com `context.setOffline(true)` carrega o app shell.
- [ ] E2E: carta já consultada abre offline a partir do cache.
- [ ] Manual: instalar no Android e iOS, abrir pela tela inicial, câmera funciona em standalone.
