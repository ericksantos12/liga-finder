# F0 — Bootstrap do projeto + CI/CD

**Status:** pending approval · **Depende de:** —

## Objetivo
Esqueleto do app com toda a cadeia de qualidade funcionando antes da primeira feature.

## Escopo
- Vite + React + TS (`strict: true`), pnpm.
- ESLint (typescript-eslint, react-hooks, jsx-a11y) + Prettier.
- Vitest + @testing-library/react + jsdom + MSW + `@vitest/coverage-v8`.
- Playwright (projetos: `chromium-mobile` Pixel 7, `webkit-mobile` iPhone 14).
- Husky + lint-staged (lint + testes relacionados no pre-commit).
- Workflows GitHub Actions: `ci.yml`, `deploy.yml` (ver TESTING-AND-CI.md).
- Dependabot (npm + actions, semanal).
- `.gitignore`, `.nvmrc` (Node 22), `README.md` mínimo.

## Estrutura de pastas

```
src/
  app/            # rotas/telas (App.tsx, screens/)
  features/
    camera/       # F4
    ocr/          # F5
    recognition/  # F6
    edition-picker/ # F7
  lib/
    ligamagic/    # F1 (puro)
    scryfall/     # F2
    collector/    # F3 (puro)
  test/           # setup, msw handlers, fixtures
e2e/              # Playwright
fixtures/cards/   # fotos reais para golden tests (F5)
.github/workflows/
```

## Scripts (`package.json`)
`dev`, `build`, `preview`, `lint`, `typecheck`, `test` (vitest run), `test:watch`, `test:coverage`, `e2e`, `format`.

## Critérios de aceite
- [ ] `pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm e2e` passam localmente.
- [ ] Um teste unitário de exemplo e um teste e2e ("página carrega e mostra título Liga-finder") existem e passam.
- [ ] PR no GitHub dispara `ci.yml`; todos os jobs verdes.
- [ ] Push em `main` publica no GitHub Pages; URL HTTPS abre o app no celular.
- [ ] Branch protection em `main`: exige `ci` verde (configurado pelo usuário no GitHub).
- [ ] CLAUDE.md atualizado com estrutura e comandos.

## TDD
Primeiro o e2e de fumaça (falha: app não existe) → scaffold → verde.
