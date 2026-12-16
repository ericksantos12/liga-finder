# F3 — Parser da linha de colecionador (rodapé)

**Status:** implementado · **Depende de:** F0

## Objetivo
Função pura que extrai `{ set?, number, lang? }` do texto OCR do rodapé da carta.

## Formato alvo
```
0123 R          ← número (com ou sem /total) + raridade
MOM • PT  ☆     ← sigla + idioma (+ foil ★)
```
Cartas antes de 2015 (ex.: M11) não têm sigla escrita, só o símbolo; o número vem no fim da linha de copyright:
```
™ & © 1993–2010 Wizards of the Coast LLC 87/249   ← só número/total
```
Variações: `123/281 C`, `0045`, sigla de 3–5 caracteres alfanuméricos (`MH3`, `PLST`, `SPG`), número com sufixo (`123a`, `★`), idioma `EN|PT|ES|JP|...`.

## API
```ts
parseCollectorLine(ocrText: string): { set?: string; number: string; lang?: string; confidence: 'high'|'low' } | null
```

## Regras
- Normalizar erros comuns de OCR: `O↔0`, `I/l↔1`, `S↔5` **somente** no campo numérico; `•`, `·`, `-` como separadores.
- Remover zeros à esquerda do número (`0123` → `123`) — Scryfall usa sem zeros.
- `confidence: 'low'` se houve correção de caracteres ou sigla ambígua; orquestrador (F6) pode validar contra Scryfall.
- Quando há o par "número / SIGLA • IDIOMA", lê só essas duas linhas (dígitos soltos em volta não viram número).
- Sem sigla com idioma, um número `n/total` é lido como rodapé antigo: `{ number, confidence: 'low' }` sem `set` (F6 busca por nome + número).
- Retorna `null` se não achar sigla + número nem `n/total`.
- `snapSetCode(lida)` troca uma sigla que não existe pela sigla real mais próxima (`fon`/`foun` → `fdn`). Siglas reais: todas as do Scryfall (`src/lib/collector/set-codes.ts`, gerado por `pnpm gen:set-codes`), então uma sigla que existe nunca é trocada. Distância de edição em que letras que o OCR confunde (O/D/0/Q, I/L/1/T, S/5, B/8, U/V…) custam meio; sigla de 3 letras só aceita uma troca dessas (≤0,5), mais longas até 1,5; e a melhor precisa ganhar da segunda por ≥0,5. Sem isso, nada é trocado.
- Sigla e idioma colados sem separador (`FDNENIOHANNES`) são separados só no começo da linha logo abaixo da linha do número, onde o rodapé fica (palavras como "TOKEN" ou "GREEN" na caixa de texto não são tocadas).

## Critérios de aceite (tabela de casos — teste parametrizado `it.each`)
- [x] ≥25 casos de texto, incluindo: formato limpo, `/total`, zeros à esquerda, `O` no lugar de `0`, ruído extra (texto do artista/copyright), foil, idiomas PT/EN, siglas de 4 letras, lixo total → `null`.
- [ ] Casos vêm de saídas reais de OCR coletadas em F5 (adicionados conforme aparecem — teste de regressão).
- [x] Cobertura 100% de `src/lib/collector`.
