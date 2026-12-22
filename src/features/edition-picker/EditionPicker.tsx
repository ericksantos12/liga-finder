import { useEffect, useMemo, useRef, useState } from 'react'
import { buildLigaMagicUrl } from '../../lib/ligamagic'
import { scryfall, type Card, type ScryfallClient } from '../../lib/scryfall'
import type { Found } from '../recognition/recognize'
import './EditionPicker.css'

interface Props {
  client?: ScryfallClient
  /** What the scanner recognized (F6): opens on its edition, or on the grid to pick one. */
  found?: Found
  /** Focus the name field on mount (coming back from the camera). */
  autoFocus?: boolean
}

type Status = 'idle' | 'loading' | 'notfound' | 'error' | 'ready'

const DEBOUNCE_MS = 300
/** Time the tapped print stays "pulled out" before the result opens. */
const PULL_MS = 180
const year = (c: Card) => c.released_at.slice(0, 4)
const images = (c: Card) => c.image_uris ?? c.card_faces?.[0]?.image_uris
const MIN_CHARS = 3
// Starts with the visible pocket text so voice control ("SLC 114") matches (WCAG 2.5.3).
const printLabel = (c: Card) =>
  `${c.set.toUpperCase()} ${c.collector_number} · ${year(c)}, ${c.set_name}`
const noZeros = (s: string) => s.replace(/^0+(?=\d)/, '')
// Every word must match the set code, collection name, year or collector number ("M11 0149").
const matchesFilter = (c: Card, filter: string) =>
  filter
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every(
      (t) =>
        c.set.toLowerCase().includes(t) ||
        c.set_name.toLowerCase().includes(t) ||
        year(c) === t ||
        noZeros(c.collector_number.toLowerCase()) === noZeros(t),
    )

export function EditionPicker({ client = scryfall, found, autoFocus }: Props) {
  const [query, setQuery] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState<Status>(found ? 'ready' : 'idle')
  const [card, setCard] = useState<Card | null>(found?.card ?? null)
  const [prints, setPrints] = useState<Card[]>(found?.prints ?? [])
  const [suggestedIds, setSuggestedIds] = useState<string[]>(found?.suggestedIds ?? [])
  const [filter, setFilter] = useState('')
  const [selected, setSelected] = useState<Card | null>(
    found?.status === 'matched' ? found.card : null,
  )
  const [pulled, setPulled] = useState<string | null>(null)
  const [namePt, setNamePt] = useState<string | undefined>()
  const [inView, setInView] = useState<string | null>(null)
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [lastPicked, setLastPicked] = useState<string | null>(selected?.id ?? null)
  const inputRef = useRef<HTMLInputElement>(null)
  const queryRef = useRef(query)
  useEffect(() => {
    queryRef.current = query
  }, [query])
  const resultTitleRef = useRef<HTMLHeadingElement>(null)
  const gridTitleRef = useRef<HTMLHeadingElement>(null)
  const binderRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    const name = query.trim()
    if (name.length < MIN_CHARS) return
    let stale = false
    const timer = setTimeout(async () => {
      try {
        const hit = await client.getCardByFuzzyName(name)
        if (stale) return
        if (!hit) {
          const names = await client.suggestNames(name).catch(() => [])
          if (stale) return
          setSuggestions(names)
          setStatus('notfound')
          return
        }
        const list = await client.listPrints(hit.oracle_id)
        if (stale) return
        setCard(hit)
        setPrints(list)
        setStatus('ready')
      } catch {
        if (!stale) setStatus('error')
      }
    }, DEBOUNCE_MS)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [query, attempt, client])

  const shown = useMemo(() => {
    const match = (c: Card) => matchesFilter(c, filter)
    const isSuggested = (c: Card) => suggestedIds.includes(c.id)
    return [...prints.filter(isSuggested), ...prints.filter((c) => !isSuggested(c))].filter(match)
  }, [prints, filter, suggestedIds])

  // The scanner may add the footer's card, which has another name: not an edition of this one.
  const editions = prints.filter((c) => c.name === card?.name).length

  // Not first and last: suggested editions come first, out of year order.
  const yearSpan = (list: Card[]) => {
    const years = list.map(year).sort()
    return [...new Set([years.at(-1), years[0]])].join('–')
  }
  const span = inView ?? yearSpan(shown)

  // Years of the pockets currently on screen, so the guide row follows the scroll.
  useEffect(() => {
    const list = binderRef.current
    if (!list || typeof IntersectionObserver === 'undefined') return
    const visible = new Set<Element>()
    const items = [...list.children]
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) visible.add(e.target)
        else visible.delete(e.target)
      }
      const onScreen = items.flatMap((el, i) => (visible.has(el) && shown[i] ? [shown[i]] : []))
      setInView(onScreen.length ? yearSpan(onScreen) : null)
    })
    items.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [shown, selected])

  // Scryfall only gives the Portuguese name on a Portuguese printing; try this one's.
  useEffect(() => {
    if (!selected) return
    let stale = false
    client
      .getCardBySetNumber(selected.set, selected.collector_number, 'pt')
      .then((pt) => !stale && setNamePt(pt?.printed_name))
      .catch(() => {})
    return () => {
      stale = true
    }
  }, [selected, client])

  // Coming from the scanner with editions to pick from: land on the grid, not the search field.
  useEffect(() => gridTitleRef.current?.focus(), [])

  // Keyboard and screen-reader users land on the step they just opened (WCAG 2.4.3).
  useEffect(() => {
    if (selected) {
      resultTitleRef.current?.focus({ preventScroll: true })
      resultTitleRef.current?.closest('section')?.scrollIntoView?.({ block: 'start' })
    } else if (lastPicked)
      binderRef.current?.querySelector<HTMLElement>(`[data-print="${lastPicked}"]`)?.focus()
  }, [selected, lastPicked])

  function pick(c: Card) {
    // The dimmed grid belongs to the previous search; never open it while a new one loads.
    if (status !== 'ready') return
    setLastPicked(c.id)
    const pickedFor = query
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    setPulled(c.id)
    setTimeout(
      () => {
        setPulled(null)
        setNamePt(undefined)
        if (queryRef.current === pickedFor) setSelected(c)
      },
      reduce ? 0 : PULL_MS,
    )
  }

  function search(text: string) {
    setQuery(text)
    setSelected(null)
    setLastPicked(null)
    setSuggestedIds([])
    setFilter('')
    setStatus(text.trim().length >= MIN_CHARS ? 'loading' : 'idle')
  }

  function retry() {
    setStatus('loading')
    setAttempt((n) => n + 1)
  }

  function newSearch() {
    setCard(null)
    search('')
    inputRef.current?.focus()
  }

  return (
    <div className="picker">
      <div className="picker-search">
        <label htmlFor="card-name" className="picker-label">
          Nome da carta
        </label>
        <input
          id="card-name"
          ref={inputRef}
          autoFocus={autoFocus}
          className="picker-input"
          type="search"
          autoComplete="off"
          enterKeyHint="search"
          placeholder="Lightning Bolt, Raio…"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </div>

      {status === 'idle' && (
        <p className="picker-note">
          Digite o nome em português ou inglês para achar a edição certa e ver o preço no LigaMagic.
        </p>
      )}
      {status === 'loading' && (
        <p className="picker-note" role="status">
          Buscando…
        </p>
      )}
      {status === 'notfound' && (
        <div className="picker-note" role="status">
          {suggestions.length > 0 ? (
            <>
              <p>Nenhuma carta com esse nome. Você quis dizer:</p>
              <ul className="picker-suggestions">
                {suggestions.map((name) => (
                  <li key={name}>
                    <button type="button" className="btn-secondary" onClick={() => search(name)}>
                      {name}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p>Nenhuma carta encontrada. Confira a grafia.</p>
          )}
        </div>
      )}
      {status === 'error' && (
        <div className="picker-error" role="alert">
          <p>Não foi possível buscar. Confira a conexão.</p>
          <button type="button" className="btn-secondary" onClick={retry}>
            Tentar de novo
          </button>
        </div>
      )}

      {(status === 'ready' || status === 'loading') && card && !selected && (
        <section
          className="picker-editions"
          aria-labelledby="card-title"
          aria-busy={status === 'loading'}
          inert={status === 'loading'}
        >
          <h2 id="card-title" className="picker-title" ref={gridTitleRef} tabIndex={-1}>
            {card.name}
          </h2>
          <p className="picker-sub">
            {editions} {editions === 1 ? 'edição' : 'edições'}
            {suggestedIds.length > 0 && '. Em destaque, o que o rodapé da foto indica'}
          </p>
          <label htmlFor="edition-filter" className="picker-label">
            Filtrar edições
          </label>
          <input
            id="edition-filter"
            className="picker-input picker-input--small"
            type="search"
            autoComplete="off"
            placeholder="Sigla, coleção ou ano"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          {shown.length === 0 ? (
            <div className="picker-note" role="status">
              <p>Nenhuma edição com esse filtro.</p>
              <button type="button" className="btn-secondary" onClick={() => setFilter('')}>
                Limpar filtro
              </button>
            </div>
          ) : (
            <>
              <p className="picker-span">
                <span className="visually-hidden">Anos à vista: </span>
                {span}
              </p>
              <ul className="binder" aria-label="Edições" ref={binderRef}>
                {shown.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      className="pocket"
                      aria-label={
                        c.name === card.name ? printLabel(c) : `${printLabel(c)}, ${c.name}`
                      }
                      aria-current={suggestedIds.includes(c.id) ? 'true' : undefined}
                      data-print={c.id}
                      data-pulled={pulled === c.id || undefined}
                      onClick={() => pick(c)}
                    >
                      {images(c) ? (
                        <img
                          src={images(c)?.small}
                          alt=""
                          loading="lazy"
                          width={146}
                          height={204}
                        />
                      ) : (
                        <span className="pocket-noart">Sem imagem</span>
                      )}
                      <span className="pocket-meta">
                        {c.name !== card.name && <span>{c.name}</span>}
                        <b>{c.set.toUpperCase()}</b>
                        <span>
                          {c.collector_number} <span className="pocket-year">· {year(c)}</span>
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {status === 'ready' && card && selected && (
        <section className="picker-result" aria-labelledby="result-title">
          {images(selected) && (
            <img
              className="result-art"
              src={images(selected)?.normal}
              alt={`${selected.name}, ${selected.set_name}`}
              width={488}
              height={680}
            />
          )}
          <h2 id="result-title" className="picker-title" ref={resultTitleRef} tabIndex={-1}>
            {selected.name}
          </h2>
          {namePt && <p className="picker-sub">{namePt}</p>}
          <p className="result-set">
            {selected.set_name} · <b>{selected.set.toUpperCase()}</b> nº {selected.collector_number}{' '}
            · {year(selected)}
          </p>
          <div className="result-actions">
            <button type="button" className="btn-secondary" onClick={() => setSelected(null)}>
              Outras edições
            </button>
            <button type="button" className="btn-secondary" onClick={newSearch}>
              Buscar outra
            </button>
          </div>
          <div className="result-bar">
            <a
              className="btn-primary"
              href={buildLigaMagicUrl({
                nameEn: selected.name,
                namePt,
                setCode: selected.set,
                collectorNumber: selected.collector_number,
              })}
              target="_blank"
              rel="noopener noreferrer"
            >
              Ver no LigaMagic
            </a>
          </div>
        </section>
      )}
    </div>
  )
}
