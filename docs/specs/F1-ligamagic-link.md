# F1 — Construtor de link do LigaMagic

**Status:** implementado · **Depende de:** F0

## Objetivo
Função pura que, dada uma carta (nome EN, nome PT opcional, sigla Scryfall), gera a URL da página do LigaMagic com a edição selecionada.

## F1.0 — Validação manual (antes de codar)
O usuário abre no navegador e confirma se a edição vem selecionada:
- `https://www.ligamagic.com.br/?view=cards/card&card=Everythingamajig&ed=ust`
- 2 outras cartas de coleções recentes e 1 antiga (ex.: `ed=5e`).
Registrar o resultado neste arquivo. Se `ed=` não funcionar → usar `view=cards/search&card=<nome>` como destino.

### Resultado (2026-12-15, validado à mão)
| Link | Resultado |
|---|---|
| Lightning Bolt `ed=5e` | abriu a carta numa edição padrão, não a 5ª |
| Lightning Bolt + `aux=Relâmpago` `ed=m11` | abriu a carta numa edição padrão, não a M11 |
| Sheoldred, the Apocalypse `ed=dmu` | abriu em Dominaria United (pode ser só a edição padrão dela) |
| Llanowar Elves `ed=m19` | abriu a carta numa edição padrão, não a M19 |
| Delver of Secrets // Insectile Aberration `ed=isd` | carta não encontrada |

- **Dupla-face:** o nome completo `A // B` não funciona → URLs usam só a face frontal (implementado).
- **`ed=` com a sigla do Scryfall não seleciona a edição.** O LigaMagic usa um ID numérico próprio por edição (`edid`) mais o número de coleção: `&ed=<edid>&num=<nº>`.
- Segunda rodada, com `edid`: Bolt M11 (`ed=230&num=149`), Llanowar M19 (`ed=471744&num=314`), Delver ISD só com a face frontal (`ed=175&num=51`) e Bolt M11 sem `num` (`ed=230`) → **todos abriram a edição certa**.

## API
```ts
interface CardRef { nameEn: string; namePt?: string; setCode: string; collectorNumber?: string } // Scryfall
function buildLigaMagicUrl(card: CardRef): string
function buildLigaMagicSearchUrl(name: string): string // fallback
```

## Regras
- Base: `https://www.ligamagic.com.br/?view=cards/card`.
- `card` = nome EN, só a face frontal em cartas dupla-face, `encodeURIComponent`.
- `aux` = nome PT quando houver (também só a face frontal).
- `ed` = `edid` do LigaMagic, vindo de `src/lib/ligamagic/edition-ids.ts` (sigla Scryfall → `edid`).
  - Arquivo **gerado** por `pnpm gen:edition-ids <ligamagic_edicoes.csv>`: cruza o CSV de edições do LigaMagic (`edid,sigla,ano,nome`) com `/sets` do Scryfall por sigla + nome, ou só nome quando a sigla difere (ex.: `5ed`→`5e`, `lrw`→`lw`). Mesma sigla com nome diferente (ex.: `cma`) não usa a sigla. O CSV não é versionado.
  - Cobertura em 2026-12-15: 484 de 1.008 coleções em papel; 242 de 268 coleções principais (núcleo, expansões, Masters, Commander, Duel Decks etc.). Fora: promos, fichas, memorabilia e 64 siglas em conflito.
- `num` = número de coleção (opcional; sem ele o LigaMagic abre a edição, sem fixar a impressão).
- Coleção fora da tabela → página da carta sem `ed`; o usuário escolhe a edição no LigaMagic.

## Critérios de aceite (testes unitários)
- [x] `Lightning Bolt` + `m11` + nº `149` → `...&card=Lightning%20Bolt&ed=230&num=149`.
- [x] Sigla que difere no LigaMagic (`5ed`) e sigla em conflito (`cma`) usam o `edid` certo.
- [x] Sem número de coleção → só `ed`; coleção fora da tabela → sem `ed`.
- [x] Nome com vírgula/apóstrofo (`Atraxa, Praetors' Voice`) é codificado corretamente.
- [x] Com `namePt`, inclui `&aux=...`.
- [x] Dupla-face usa só a face frontal.
- [x] Cobertura 100% de `src/lib/ligamagic`.
