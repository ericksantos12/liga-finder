# F2 — Cliente Scryfall

**Status:** implementado · **Depende de:** F0

## Objetivo
Cliente tipado e respeitoso com rate limits para os 3 lookups do MVP.

## API
```ts
getCardBySetNumber(set: string, number: string, lang?: 'en'|'pt'): Promise<Card | null>
getCardByFuzzyName(name: string): Promise<Card | null>
listPrints(oracleId: string): Promise<Card[]>   // search?q=oracleid:<id>&unique=prints&order=released
```
`Card` = subconjunto: `id, oracle_id, name, printed_name, lang, set, set_name, collector_number, image_uris.small/normal, released_at, card_faces`.

## Requisitos
- Fila global: ≥100 ms entre requisições; em 429, backoff exponencial (3 tentativas).
- Headers `Accept: application/json`; sem User-Agent customizado (browser).
- Cache em memória (Map) por URL na sessão; cache persistente fica para F8.
- 404 → `null`; outros erros → erro tipado `ScryfallError`.
- Busca por nome PT: se fuzzy falhar, tentar `search?q=!"<nome>" lang:pt&include_multilingual=true` e devolver a versão EN correspondente.

## Critérios de aceite (Vitest + MSW, sem rede)
- [x] `getCardBySetNumber('mom','123')` monta `/cards/mom/123` e mapeia o JSON fixture.
- [x] 404 → `null`.
- [x] 429 duas vezes, depois 200 → resolve após retentativas (fake timers).
- [x] Duas chamadas simultâneas respeitam intervalo ≥100 ms (fake timers).
- [x] Mesma URL chamada 2x → 1 request (cache).
- [x] `listPrints` ordena por data e pagina (`has_more`).
- [x] Nome PT ("Raio") resolve para "Lightning Bolt".
- [x] Fixtures JSON reais salvas em `src/test/fixtures/scryfall/` (capturadas uma vez, versionadas).
- [x] Teste de contrato opcional `pnpm test:contract` (rede real, roda só no cron semanal do CI).
