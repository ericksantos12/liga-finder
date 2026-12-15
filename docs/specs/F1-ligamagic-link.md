# F1 — Construtor de link do LigaMagic

**Status:** pending approval · **Depende de:** F0

## Objetivo
Função pura que, dada uma carta (nome EN, nome PT opcional, sigla Scryfall), gera a URL da página do LigaMagic com a edição selecionada.

## F1.0 — Validação manual (antes de codar)
O usuário abre no navegador e confirma se a edição vem selecionada:
- `https://www.ligamagic.com.br/?view=cards/card&card=Everythingamajig&ed=ust`
- 2 outras cartas de coleções recentes e 1 antiga (ex.: `ed=5e`).
Registrar o resultado neste arquivo. Se `ed=` não funcionar → usar `view=cards/search&card=<nome>` como destino.

## API
```ts
interface CardRef { nameEn: string; namePt?: string; setCode: string } // setCode = Scryfall
function toLigaSetCode(scryfallSet: string): string
function buildLigaMagicUrl(card: CardRef): string
function buildLigaMagicSearchUrl(name: string): string // fallback
```

## Regras
- Base: `https://www.ligamagic.com.br/?view=cards/card`.
- `card` = nome EN, `encodeURIComponent` (cobre `,`, `'`, `//` de cartas dupla-face — usar só a face frontal? **decidir no teste**: LigaMagic usa nome completo `A // B`; validar em F1.0).
- `aux` = nome PT quando houver.
- `ed` = `toLigaSetCode(setCode)`: tabela de overrides (`src/lib/ligamagic/set-overrides.ts`), senão sigla Scryfall em minúsculas.
- Overrides iniciais conhecidos: `5ed→5e` (validar). Tabela cresce conforme bugs reportados.

## Critérios de aceite (testes unitários)
- [ ] `Lightning Bolt` + `m10` → `...&card=Lightning%20Bolt&ed=m10`.
- [ ] Nome com vírgula/apóstrofo (`Atraxa, Praetors' Voice`) é codificado corretamente.
- [ ] Com `namePt`, inclui `&aux=...`.
- [ ] `5ed` → `ed=5e` (override).
- [ ] Sigla desconhecida passa inalterada em minúsculas.
- [ ] Dupla-face segue a regra decidida em F1.0.
- [ ] Cobertura 100% de `src/lib/ligamagic`.
