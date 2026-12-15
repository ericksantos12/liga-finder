# Liga-finder

Leitor de cartas de Magic: The Gathering usando a câmera do celular. Identifica a carta, encontra-a no [LigaMagic](https://www.ligamagic.com.br) e permite escolher a edição correta.

## Casos de uso

1. **Compra presencial** — apontar a câmera para uma carta na loja/evento e ver rapidamente preço e edições no LigaMagic.
2. **Coleção** — escanear cartas e adicioná-las à coleção do usuário no LigaMagic.

## Fluxo principal

1. Abrir câmera → capturar frame da carta.
2. Reconhecer a carta (OCR do nome e/ou matching de imagem).
3. Resolver candidatos (nome → lista de edições; usar Scryfall como base canônica de dados).
4. Usuário confirma a edição.
5. Abrir/consultar a página da carta no LigaMagic (preço) ou adicionar à coleção.

## Stack

**Decisão (2026-12-15): PWA primeiro.**

- Motivo: distribuição por link, sem lojas; fluxo (câmera → OCR → busca → LigaMagic) cabe no navegador; validação rápida.
- Base sugerida: Vite + React + TypeScript; dados de cartas via Scryfall API.
- Plano de escape: se câmera/OCR no browser (especialmente Safari iOS) ficar ruim → empacotar com Capacitor; se precisar de reconhecimento contínuo em tempo real → React Native + Expo + vision-camera.

## Especificações

O MVP está dividido em specs incrementais em `docs/specs/` (visão geral: `docs/specs/00-overview.md`; TDD e CI/CD: `docs/specs/TESTING-AND-CI.md`). Cada spec = um PR; critérios de aceite viram testes antes do código.

## Estrutura do projeto

> A definir no bootstrap (F0) — ver `docs/specs/F0-bootstrap-ci.md`.

## Comandos

> A definir (dev, build, test, lint).

## Convenções

- Idioma do código: inglês; textos de UI: português (pt-BR).
- Commits pequenos e descritivos.
- Não commitar segredos (`.env`, chaves de API).

## Restrições e cuidados

- LigaMagic não tem API pública oficial: preferir deep links/URLs de busca; scraping deve ser leve, com cache e respeitando os termos de uso.
- Reconhecimento deve funcionar com iluminação ruim e cartas em sleeves (reflexo).
- Cartas em português e inglês precisam ser reconhecidas.
