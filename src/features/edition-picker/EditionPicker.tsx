import { useEffect, useMemo, useRef, useState } from 'react'
import { buildLigaMagicUrl } from '../../lib/ligamagic'
import { scryfall, type Card, type ScryfallClient } from '../../lib/scryfall'
import './EditionPicker.css'

interface Props {
  client?: ScryfallClient
  /** Scryfall print id recognized by the scanner (F6); listed first and marked. */
  suggestedPrintId?: string
}

type Status = 'idle' | 'loading' | 'notfound' | 'error' | 'ready'

const DEBOUNCE_MS = 300
/** Time the tapped print stays "pulled out" before the result opens. */
const PULL_MS = 180
const year = (c: Card) => c.released_at.slice(0, 4)
const images = (c: Card) => c.image_uris ?? c.card_faces?.[0]?.image_uris
const printLabel = (c: Card) =>
  `${c.set_name} (${c.set.toUpperCase()}) nº ${c.collector_number}, ${year(c)}`

export function EditionPicker({ client = scryfall, suggestedPrintId }: Props) {
  const [query, setQuery] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState<Status>('idle')
  const [card, setCard] = useState<Card | null>(null)
  const [prints, setPrints] = useState<Card[]>([])
  const [filter, setFilter] = useState('')
  const [selected, setSelected] = useState<Card | null>(null)
  const [pulled, setPulled] = useState<string | null>(null)
  const [namePt, setNamePt] = useState<string | undefined>()
  const [inView, setInView] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const binderRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    const name = query.trim()
    if (!name) return
    let stale = false
    const timer = setTimeout(async () => {
      try {
        const found = await client.getCardByFuzzyName(name)
        if (stale) return
        if (!found) {
          setStatus('notfound')
          return
        }
        const list = await client.listPrints(found.oracle_id)
        if (stale) return
        setCard(found)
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
    const f = filter.trim().toLowerCase()
    const match = (c: Card) =>
      !f || c.set.toLowerCase().includes(f) || c.set_name.toLowerCase().includes(f) || year(c) === f
    const suggested = prints.filter((c) => c.id === suggestedPrintId)
    return [...suggested, ...prints.filter((c) => c.id !== suggestedPrintId)].filter(match)
  }, [prints, filter, suggestedPrintId])

  const yearSpan = (list: Card[]) =>
    list.length > 0
      ? [...new Set([year(list[0] as Card), year(list[list.length - 1] as Card)])].join('–')
      : ''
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

  function pick(c: Card) {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    setPulled(c.id)
    setTimeout(
      () => {
        setPulled(null)
        setNamePt(undefined)
        setSelected(c)
      },
      reduce ? 0 : PULL_MS,
    )
  }

  function search(text: string) {
    setQuery(text)
    setSelected(null)
    setFilter('')
    setStatus(text.trim() ? 'loading' : 'idle')
  }

  function retry() {
    setStatus('loading')
    setAttempt((n) => n + 1)
  }

  function newSearch() {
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
        <p className="picker-note" role="status">
          Nenhuma carta encontrada. Confira a grafia.
        </p>
      )}
      {status === 'error' && (
        <div className="picker-error" role="alert">
          <p>Não foi possível buscar. Confira a conexão.</p>
          <button type="button" className="btn-secondary" onClick={retry}>
            Tentar de novo
          </button>
        </div>
      )}

      {status === 'ready' && card && !selected && (
        <section className="picker-editions" aria-labelledby="card-title">
          <h2 id="card-title" className="picker-title">
            {card.name}
          </h2>
          <p className="picker-sub">
            {prints.length} {prints.length === 1 ? 'edição' : 'edições'}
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
            <div className="picker-note">
              <p>Nenhuma edição com esse filtro.</p>
              <button type="button" className="btn-secondary" onClick={() => setFilter('')}>
                Limpar filtro
              </button>
            </div>
          ) : (
            <>
              <p className="picker-span" aria-label={`Anos listados: ${span}`}>
                {span}
              </p>
              <ul className="binder" aria-label="Edições" ref={binderRef}>
                {shown.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      className="pocket"
                      aria-label={printLabel(c)}
                      aria-current={c.id === suggestedPrintId ? 'true' : undefined}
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
                        <b>{c.set.toUpperCase()}</b>
                        <span>
                          {c.collector_number} · {year(c)}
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
          <h2 id="result-title" className="picker-title">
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
