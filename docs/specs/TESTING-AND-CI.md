# Estratégia de TDD e CI/CD

**Status:** pending approval

## Ciclo TDD por spec
1. Copiar os critérios de aceite da spec como testes (`it.todo` → testes reais) **antes** do código.
2. Rodar e confirmar que falham pelo motivo certo (red).
3. Implementação mínima (green) → refatorar com testes verdes.
4. PR só abre com todos os critérios da spec marcados e CI verde.

## Pirâmide de testes

| Camada | Ferramenta | O que cobre | Onde |
|---|---|---|---|
| Unit (puro) | Vitest | F1, F3, `cropRegions`, reducer de F6 | `src/**/*.test.ts` |
| Integração | Vitest + MSW + RTL | F2 (HTTP mockado), telas F7, componente câmera com `mediaDevices` mock | `src/**/*.test.tsx` |
| Golden/acurácia | Vitest (Node) + tesseract.js | F5 + F3 em fotos reais | `src/features/ocr/*.golden.test.ts` |
| Acessibilidade | vitest-axe | telas F7/F4 | junto dos testes RTL |
| E2E | Playwright (`chromium-mobile`, `webkit-mobile`) | fluxos completos, câmera fake (y4m), offline | `e2e/` |
| Contrato | Vitest com rede real | Scryfall ainda responde no formato esperado | `*.contract.test.ts` (cron) |
| Qualidade web | Lighthouse CI | PWA/perf/a11y | `lighthouserc.json` |

**Regras:**
- Rede real proibida nos testes normais (MSW `onUnhandledRequest: 'error'`).
- Cobertura mínima (Vitest thresholds): `src/lib/**` 95% linhas; global 80%. CI falha abaixo disso.
- Sem `test.only`/`test.skip` em `main` (regra ESLint `vitest/no-focused-tests`, `no-disabled-tests`).
- Bug encontrado → primeiro um teste que reproduz (ex.: novo caso em F3 ou foto no golden set).

## Workflows GitHub Actions

### `.github/workflows/ci.yml` — em `pull_request` e `push` para `main`
Jobs (com cache pnpm, `concurrency` cancelando execuções antigas do mesmo PR):
1. **quality**: `pnpm install --frozen-lockfile` → `lint` → `typecheck` → `format --check`.
2. **unit**: `pnpm test:coverage` → upload do relatório de cobertura (artefato + summary).
3. **build**: `pnpm build` → upload `dist/` como artefato.
4. **e2e** (needs build): instala browsers Playwright (cache) → `pnpm e2e` contra `vite preview` → upload do report HTML em falha.
5. **ocr-accuracy** (path filter via `dorny/paths-filter`): roda golden set; escreve tabela de acurácia no job summary; falha abaixo da meta.
6. **lighthouse** (a partir de F8, needs build): `@lhci/cli autorun` com budgets.

Job agregador **`ci`** (needs todos) = único check obrigatório na branch protection.

### `.github/workflows/deploy.yml` — em `push` para `main` (após `ci` verde)
- Build com `base: '/liga-finder/'` → `actions/upload-pages-artifact` → `actions/deploy-pages`.
- Pós-deploy: smoke e2e (`e2e/smoke.spec.ts`) contra a URL pública.
- `environment: github-pages` (permite aprovação manual se quiser).

### `.github/workflows/preview.yml` (opcional)
Deploy de preview por PR. GitHub Pages não suporta preview nativo — se for desejado, migrar hosting para Vercel/Netlify/Cloudflare Pages (decisão adiada).

### `.github/workflows/nightly.yml` — `schedule` semanal + `workflow_dispatch`
- Testes de contrato Scryfall (rede real).
- Golden OCR completo.
- Abre issue automaticamente se falhar.

### Outros
- `dependabot.yml`: npm + github-actions, semanal, agrupando minors.
- Releases: tags `v0.x` manuais com changelog gerado (pós-MVP: release-please).

## Definition of Done (toda spec)
- [ ] Critérios de aceite da spec viraram testes e passam.
- [ ] `ci` verde; cobertura acima dos limites.
- [ ] Testado manualmente no celular via URL do Pages (quando houver UI).
- [ ] CLAUDE.md/README atualizados se mudou estrutura ou comandos.
