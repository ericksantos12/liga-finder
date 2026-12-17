# F4 — Câmera e captura

**Status:** implementado · falta teste manual em aparelho real · **Depende de:** F0

## Objetivo
Tela de câmera que captura um frame, acha a carta nele (F5) e entrega recortes da carta. ~~Moldura-guia~~ removida em 2026-12-17 (ver "Captura sem enquadrar").

## Requisitos
- `getUserMedia({ video: { facingMode: 'environment', width: {ideal:1920}, height: {ideal:1080} } })`.
- ~~Overlay com proporção de carta 63:88; recorte do frame pela moldura~~ → desde 2026-12-17 o quadro inteiro vai para a detecção e o ajuste dos cantos.
- Botão "Capturar" (e opcional: captura automática quando imagem estável — pós-MVP).
- Lanterna se `track.getCapabilities().torch` existir (Android Chrome); esconder caso contrário.
- **Fallback** `<input type="file" accept="image/*">` quando: permissão negada, sem `mediaDevices`, ou usuário prefere (iOS, autofoco nativo). Sem `capture`: com ele o celular abre direto a câmera e não deixa escolher uma foto da galeria; sem ele o sistema oferece câmera **e** galeria (corrigido em 2026-12-16).
- Estados: pedindo permissão / ativa / negada / sem suporte / erro. Parar tracks ao sair da tela.
- Saída: `{ full: Blob, collectorRegion: Blob, nameRegion: Blob }` — regiões relativas à moldura (rodapé esquerdo ~ 0–45% largura, 92–100% altura; nome ~ 5–75% largura, 3,5–11% altura — ajustado com o Counterspell DSC 114 em 2026-12-16).

## Critérios de aceite
- [x] Unit: `cropRegions(frame, frameRect)` retorna retângulos corretos para frames de tamanhos diferentes (puro, testável).
- [x] Unit (RTL + mock `mediaDevices`): cada estado renderiza a UI certa; tracks são paradas no unmount.
- [x] E2E Chromium com `--use-fake-device-for-media-stream --use-file-for-fake-video-capture=e2e/assets/card.y4m`: captura gera imagem não vazia.
- [x] E2E: permissão negada → mostra botão de fallback de arquivo; upload de uma foto real (`e2e/assets/dwynen-fdn-217-photo.jpg`) segue o fluxo.
- [ ] Manual (checklist no PR): testado em 1 Android Chrome e 1 iPhone Safari reais via URL do Pages.

## Notas de implementação (2026-12-16)
- Fotos do e2e: fotos reais de celular (Dwynen e Lathril, FDN) em `e2e/assets`; as do Counterspell DSC 114 saíram em 2026-12-16. O vídeo da câmera falsa (`card.y4m`) segue sintético.
- Regiões de nome/rodapé são estimativas (`src/features/camera/crop.ts`); ajustar com fotos reais na F5.
- ~~Foto enviada é recortada pela moldura centralizada~~ — a F5 detecta a carta (foto e câmera).
- Até a F5, a captura mostra a prévia dos recortes e leva para a busca pelo nome.

## Lente principal (2026-12-17)

Pedir `facingMode: 'environment'` deixa o navegador abrir qualquer câmera de trás. Num Android real
ele abriu a **ultra-wide (0.5×)**: imagem mais aberta, pouco foco de perto, bordas curvas, e um ponto
no sensor dessa lente que não aparece na câmera nativa (que usa a principal). Agora
`openBackCamera` abre a câmera de trás, lista as câmeras (os nomes só vêm depois da permissão) e,
se o navegador abriu outra, troca para a principal (`mainBackCamera`):

- Android: nomes `camera2 <id>, facing back`; a principal é a de menor id (0 por convenção).
- iPhone e outros: descarta ultra-wide, tele, macro, profundidade; prefere "Back Camera".
- Sem nomes ou sem câmera de trás identificável: fica a escolha do navegador.
- Muitos celulares não abrem duas câmeras de trás ao mesmo tempo: a primeira para antes, e volta se
  a principal falhar.

Falta conferir num celular real (Android com ultra-wide e iPhone).

## Captura sem enquadrar + arrasto pelos quartos (2026-12-17)

- "Capturar" pega o **quadro inteiro** do vídeo (reduzido a ≤2000 px; inclui as bordas que o
  `object-fit: cover` esconde na tela) e abre o mesmo ajuste de cantos do modo foto: detecção
  automática (OpenCV) + cantos arrastáveis → "Ler carta" → carta desentortada → OCR. A câmera
  desliga durante o ajuste e volta no "Voltar". A moldura laranja saiu; a dica é "Aponte para a
  carta e toque em Capturar". "Capturar" só age quando o vídeo já tem imagem (`readyState ≥ 2`).
- No ajuste, arrastar em **qualquer ponto de um quarto** move o canto daquele quarto pelo
  deslocamento do dedo (o dedo não cobre o canto). Os quartos se dividem no **centro da carta**
  (média dos cantos), não no meio da foto, porque o quadro inteiro raramente tem a carta no centro;
  linhas tracejadas mostram a divisão e o canto em movimento fica destacado. Arrastar a alça leva o
  canto até o dedo; as setas do teclado continuam funcionando.
- Um arrasto por vez, pelo dedo que começou: um segundo dedo e botões que não são o principal são
  ignorados; tocar já conta como mexer (a detecção não desfaz o canto em movimento).
- Lente: a escolhida fica guardada na página (o "Voltar" reabre direto nela); câmera ocupada tenta
  de novo após 250 ms; permissão negada não é pedida de novo.

