# F4 — Câmera e captura

**Status:** aprovado · a implementar · **Depende de:** F0

## Objetivo
Tela de câmera com moldura-guia que captura um frame e entrega recortes da carta.

## Requisitos
- `getUserMedia({ video: { facingMode: 'environment', width: {ideal:1920}, height: {ideal:1080} } })`.
- Overlay com proporção de carta 63:88; recorte do frame pela moldura → `ImageBitmap`/canvas.
- Botão "Capturar" (e opcional: captura automática quando imagem estável — pós-MVP).
- Lanterna se `track.getCapabilities().torch` existir (Android Chrome); esconder caso contrário.
- **Fallback** `<input type="file" accept="image/*" capture="environment">` quando: permissão negada, sem `mediaDevices`, ou usuário prefere (iOS, autofoco nativo).
- Estados: pedindo permissão / ativa / negada / sem suporte / erro. Parar tracks ao sair da tela.
- Saída: `{ full: Blob, collectorRegion: Blob, nameRegion: Blob }` — regiões relativas à moldura (rodapé esquerdo ~ 0–45% largura, 92–100% altura; nome ~ 5–75% largura, 3–9% altura). Ajustar com fotos reais.

## Critérios de aceite
- [ ] Unit: `cropRegions(frame, frameRect)` retorna retângulos corretos para frames de tamanhos diferentes (puro, testável).
- [ ] Unit (RTL + mock `mediaDevices`): cada estado renderiza a UI certa; tracks são paradas no unmount.
- [ ] E2E Chromium com `--use-fake-device-for-media-stream --use-file-for-fake-video-capture=e2e/assets/card.y4m`: captura gera imagem não vazia.
- [ ] E2E: permissão negada → mostra botão de fallback de arquivo; upload de `fixtures/cards/*.jpg` segue o fluxo.
- [ ] Manual (checklist no PR): testado em 1 Android Chrome e 1 iPhone Safari reais via URL do Pages.
