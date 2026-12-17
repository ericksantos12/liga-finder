<h3 align="center">🔍 Liga-finder</h3>

<div align="center">

  [![Status](https://img.shields.io/badge/status-em%20desenvolvimento-yellow.svg)]()
  [![CI](https://github.com/ericksantos12/liga-finder/actions/workflows/ci.yml/badge.svg)](https://github.com/ericksantos12/liga-finder/actions/workflows/ci.yml)
  [![Deploy](https://github.com/ericksantos12/liga-finder/actions/workflows/deploy.yml/badge.svg)](https://github.com/ericksantos12/liga-finder/actions/workflows/deploy.yml)
  [![GitHub Issues](https://img.shields.io/github/issues/ericksantos12/liga-finder.svg)](https://github.com/ericksantos12/liga-finder/issues)
  [![GitHub Pull Requests](https://img.shields.io/github/issues-pr/ericksantos12/liga-finder.svg)](https://github.com/ericksantos12/liga-finder/pulls)
  [![PWA](https://img.shields.io/badge/plataforma-PWA-5A0FC8.svg)]()

</div>

---

<p align="center"> Aponte a câmera do celular para uma carta de Magic: The Gathering e vá direto para a página dela no LigaMagic, já na edição certa.
    <br>
</p>

## 📝 Sumário
- [Sobre](#about)
- [Primeiros passos](#getting_started)
- [Rodando os testes](#tests)
- [Uso](#usage)
- [Deploy](#deployment)
- [Construído com](#built_using)
- [Roadmap](#roadmap)
- [Contribuindo](#contributing)
- [Autores](#authors)
- [Agradecimentos](#acknowledgement)

## 🧐 Sobre <a name = "about"></a>
Quem compra cartas de Magic presencialmente (lojas, eventos, feiras) precisa comparar o preço pedido com a cotação do [LigaMagic](https://www.ligamagic.com.br) — e cada **edição** de uma carta tem um preço diferente. Digitar o nome e procurar a edição certa no celular, carta por carta, é lento.

O **Liga-finder** é um PWA que abre a câmera, lê o rodapé da carta (sigla da coleção + número de colecionador) e o nome, identifica a impressão exata via [Scryfall](https://scryfall.com/docs/api) e abre a página do LigaMagic com aquela edição selecionada. Funciona no navegador de iPhone e Android, sem instalar nada pela loja.

**Diferenciais pretendidos:** edição exata (não só o nome), iOS + Android via link, sem login e sem anúncios, suporte a cartas em português.

> ⚠️ **Status:** em desenvolvimento. Já funciona a busca manual (nome → edição → LigaMagic) e a leitura da carta pela câmera ou por foto (nome e rodapé via OCR). Falta ligar a leitura à busca (F6) — veja o [Roadmap](#roadmap).

## 🏁 Primeiros passos <a name = "getting_started"></a>

### Pré-requisitos
- [Node.js](https://nodejs.org/) 22+
- [pnpm](https://pnpm.io/) 9+
- Um celular com câmera para testes reais (a câmera exige HTTPS ou `localhost`)

### Instalando
```bash
git clone https://github.com/ericksantos12/liga-finder.git
cd liga-finder
pnpm install
pnpm dev
```
Para testar no celular, use a versão publicada no GitHub Pages (HTTPS é obrigatório para a câmera) ou `pnpm dev --host` com um túnel HTTPS.

## 🔧 Rodando os testes <a name = "tests"></a>
O projeto segue **TDD**: os critérios de aceite de cada especificação viram testes antes do código. Estratégia completa em [docs/specs/TESTING-AND-CI.md](docs/specs/TESTING-AND-CI.md).

```bash
pnpm test            # unitários + integração (Vitest, MSW — sem rede)
pnpm test:coverage   # com cobertura (mín. 95% em src/lib, 80% global)
pnpm exec playwright install chromium webkit  # uma vez
pnpm e2e             # end-to-end (Playwright, câmera simulada, Chromium + WebKit mobile)
```

### Testes end-to-end
Simulam o fluxo completo no celular — câmera falsa com vídeo de uma carta conhecida, reconhecimento e link final do LigaMagic — em perfis Pixel e iPhone.

### Testes de acurácia do OCR
Um conjunto de fotos reais de cartas (`fixtures/cards/`) mede a taxa de acerto do reconhecimento; o CI falha se ela cair abaixo da meta.

### Estilo de código
```bash
pnpm lint && pnpm typecheck && pnpm format:check
```

## 🎈 Uso <a name="usage"></a>
1. Abra o app no celular e permita o acesso à câmera.
2. Aponte para a carta e toque em **Capturar**: o app acha a carta na foto; confira os cantos (arraste-os, ou arraste em qualquer ponto do quarto de cada canto) e toque em **Ler carta**.
3. Se a edição for reconhecida com certeza, toque em **Ver no LigaMagic**.
4. Se houver dúvida, escolha a edição na grade de miniaturas.
5. Sem câmera? Use a busca manual pelo nome (em inglês ou português).

## 🚀 Deploy <a name = "deployment"></a>
Push na `main` com CI verde publica automaticamente no **GitHub Pages** via GitHub Actions (`deploy.yml`), seguido de um smoke test na URL pública.

## ⛏️ Construído com <a name = "built_using"></a>
- [Vite](https://vitejs.dev/) + [React](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/) — app web
- [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) (PP-OCRv5, via `@paddleocr/paddleocr-js` e ONNX Runtime Web) — OCR no próprio dispositivo
- [OpenCV.js](https://docs.opencv.org/) — encontrar a carta na foto
- [Scryfall API](https://scryfall.com/docs/api) — dados e edições das cartas
- [vite-plugin-pwa](https://vite-pwa-org.netlify.app/) — PWA / offline
- [Vitest](https://vitest.dev/), [Testing Library](https://testing-library.com/), [MSW](https://mswjs.io/), [Playwright](https://playwright.dev/) — testes
- [GitHub Actions](https://github.com/features/actions) + [GitHub Pages](https://pages.github.com/) — CI/CD e hospedagem

## 🗺️ Roadmap <a name = "roadmap"></a>
Cada item é uma especificação independente, entregue em um PR pequeno. Visão geral em [docs/specs/00-overview.md](docs/specs/00-overview.md).

- [x] [F0 — Bootstrap + CI/CD](docs/specs/F0-bootstrap-ci.md)
- [x] [F1 — Link do LigaMagic com edição](docs/specs/F1-ligamagic-link.md)
- [x] [F2 — Cliente Scryfall](docs/specs/F2-scryfall-client.md)
- [x] [F3 — Parser do rodapé (coleção + número)](docs/specs/F3-collector-parser.md)
- [x] [F7 — Busca manual e seletor de edição](docs/specs/F7-edition-picker.md)
- [x] [F4 — Câmera](docs/specs/F4-camera.md) — falta teste manual em celular real
- [ ] [F5 — OCR](docs/specs/F5-ocr.md) — implementado (câmera e foto com detecção da carta e ajuste dos cantos); falta o golden set de ≥30 fotos reais e medir no celular
- [ ] [F6 — Orquestrador de reconhecimento](docs/specs/F6-recognition.md) — **próximo**
- [ ] [F8 — PWA instalável](docs/specs/F8-pwa.md)

**Pós-MVP:** scan em lote, exportação para a coleção do LigaMagic, histórico de visita à loja, reconhecimento offline por imagem para cartas antigas.

## 🤝 Contribuindo <a name = "contributing"></a>
1. Escolha uma spec em `docs/specs/` e abra uma branch.
2. Escreva os testes dos critérios de aceite primeiro.
3. Abra um PR — o check `ci` precisa estar verde.

Código em inglês, textos de interface em pt-BR.

## ✍️ Autores <a name = "authors"></a>
- [@ericksantos12](https://github.com/ericksantos12) — Ideia e desenvolvimento

## 🎉 Agradecimentos <a name = "acknowledgement"></a>
- [Scryfall](https://scryfall.com) pela API aberta de cartas.
- [LigaMagic](https://www.ligamagic.com.br) — o Liga-finder não é afiliado ao LigaMagic; apenas gera links para o site.
- Magic: The Gathering é marca da Wizards of the Coast. Projeto de fã, sem afiliação.
- Template de README: [The Documentation Compendium](https://github.com/race2infinity/The-Documentation-Compendium).
