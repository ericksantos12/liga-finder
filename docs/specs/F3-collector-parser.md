# F3 — Parser da linha de colecionador (rodapé)

**Status:** pending approval · **Depende de:** F0

## Objetivo
Função pura que extrai `{ set, number, lang? }` do texto OCR do canto inferior esquerdo da carta (formato M20+, 2019 em diante).

## Formato alvo
```
0123 R          ← número (com ou sem /total) + raridade
MOM • PT  ☆     ← sigla + idioma (+ foil ★)
```
Variações: `123/281 C`, `0045`, sigla de 3–5 caracteres alfanuméricos (`MH3`, `PLST`, `SPG`), número com sufixo (`123a`, `★`), idioma `EN|PT|ES|JP|...`.

## API
```ts
parseCollectorLine(ocrText: string): { set: string; number: string; lang?: string; confidence: 'high'|'low' } | null
```

## Regras
- Normalizar erros comuns de OCR: `O↔0`, `I/l↔1`, `S↔5` **somente** no campo numérico; `•`, `·`, `-` como separadores.
- Remover zeros à esquerda do número (`0123` → `123`) — Scryfall usa sem zeros.
- `confidence: 'low'` se houve correção de caracteres ou sigla ambígua; orquestrador (F6) pode validar contra Scryfall.
- Retorna `null` se não achar sigla + número.

## Critérios de aceite (tabela de casos — teste parametrizado `it.each`)
- [ ] ≥25 casos de texto, incluindo: formato limpo, `/total`, zeros à esquerda, `O` no lugar de `0`, ruído extra (texto do artista/copyright), foil, idiomas PT/EN, siglas de 4 letras, lixo total → `null`.
- [ ] Casos vêm de saídas reais de OCR coletadas em F5 (adicionados conforme aparecem — teste de regressão).
- [ ] Cobertura 100% de `src/lib/collector`.
