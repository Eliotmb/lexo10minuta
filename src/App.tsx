import { useEffect, useMemo, useState } from 'react'
import './App.css'
import { books as seedBooks, featuredBooks, genres, siteStats, type Book, type BookSuggestion } from './data/books'

const BOOKS_STORAGE_KEY = 'lexo10minuta.books'
const SUGGESTIONS_STORAGE_KEY = 'lexo10minuta.suggestions'
const ADMIN_SESSION_KEY = 'lexo10minuta.admin-auth'
const ADMIN_PASSCODE = 'lexo10minuta'

type RouteState = {
  pathname: string
  search: string
}

function normalizeHashPathname(pathname: string): string {
  if (!pathname || pathname === '#') {
    return '/'
  }

  return pathname.startsWith('/') ? pathname : `/${pathname}`
}

function routeFromLocationPath(): RouteState {
  const directBookMatch = window.location.pathname.match(/\/books\/[^/]+/)

  if (directBookMatch?.[0]) {
    return {
      pathname: directBookMatch[0],
      search: window.location.search,
    }
  }

  if (window.location.pathname.endsWith('/admin') || window.location.pathname === '/admin') {
    return {
      pathname: '/admin',
      search: window.location.search,
    }
  }

  return {
    pathname: '/',
    search: window.location.search,
  }
}

function getRouteState(): RouteState {
  const rawHash = window.location.hash.replace(/^#/, '')

  if (!rawHash) {
    return routeFromLocationPath()
  }

  const [hashPathname, ...hashSearchParts] = rawHash.split('?')
  const hashSearch = hashSearchParts.join('?')

  return {
    pathname: normalizeHashPathname(hashPathname),
    search: hashSearch ? `?${hashSearch}` : '',
  }
}

function navigate(pathWithOptionalSearch: string) {
  const normalized = pathWithOptionalSearch.startsWith('/') ? pathWithOptionalSearch : `/${pathWithOptionalSearch}`
  window.location.hash = normalized
}

function createSlug(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
}

function normalizeBookReadTime(book: Book): Book {
  return book.readTime === '10 min' ? book : { ...book, readTime: '10 min' }
}

function mergeBookWithSeed(book: Book): Book {
  const seed = seedBooks.find((entry) => entry.slug === book.slug)

  if (!seed) {
    return normalizeBookReadTime(book)
  }

  return {
    ...book,
    ...seed,
    readTime: '10 min',
    article: seed.article ?? book.article,
  }
}

function loadStoredBooks(): Book[] {
  const raw = window.localStorage.getItem(BOOKS_STORAGE_KEY)

  if (!raw) {
    return seedBooks.map(normalizeBookReadTime)
  }

  try {
    const parsed = JSON.parse(raw) as Book[]

    return Array.isArray(parsed) && parsed.length > 0
      ? parsed.map(mergeBookWithSeed)
      : seedBooks.map(normalizeBookReadTime)
  } catch {
    return seedBooks.map(normalizeBookReadTime)
  }
}

function loadStoredSuggestions(): BookSuggestion[] {
  const raw = window.localStorage.getItem(SUGGESTIONS_STORAGE_KEY)

  if (!raw) {
    return []
  }

  try {
    const parsed = JSON.parse(raw) as BookSuggestion[]

    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function loadAdminSession(): boolean {
  return window.localStorage.getItem(ADMIN_SESSION_KEY) === 'true'
}

function App() {
  const [route, setRoute] = useState<RouteState>(() => getRouteState())
  const [books, setBooks] = useState<Book[]>(() => loadStoredBooks())
  const [suggestions, setSuggestions] = useState<BookSuggestion[]>(() => loadStoredSuggestions())
  const [adminAuthed, setAdminAuthed] = useState<boolean>(() => loadAdminSession())

  useEffect(() => {
    window.localStorage.setItem(BOOKS_STORAGE_KEY, JSON.stringify(books))
  }, [books])

  useEffect(() => {
    window.localStorage.setItem(SUGGESTIONS_STORAGE_KEY, JSON.stringify(suggestions))
  }, [suggestions])

  useEffect(() => {
    window.localStorage.setItem(ADMIN_SESSION_KEY, String(adminAuthed))
  }, [adminAuthed])

  useEffect(() => {
    const onRouteChange = () => setRoute(getRouteState())

    window.addEventListener('hashchange', onRouteChange)
    window.addEventListener('popstate', onRouteChange)

    // Ensure there is always a hash route for shareable/refresh-safe navigation on static hosting.
    if (!window.location.hash) {
      const initial = getRouteState()
      window.location.replace(`#${initial.pathname}${initial.search}`)
    }

    return () => {
      window.removeEventListener('hashchange', onRouteChange)
      window.removeEventListener('popstate', onRouteChange)
    }
  }, [])

  const searchParams = new URLSearchParams(route.search)
  const selectedGenre = searchParams.get('zhanri') ?? 'Te gjitha'
  const query = searchParams.get('k')?.trim().toLowerCase() ?? ''

  const currentBook = useMemo(
    () => books.find((book) => `/books/${book.slug}` === route.pathname),
    [route.pathname],
  )

  const filteredBooks = useMemo(() => {
    return books.filter((book) => {
      const matchesGenre = selectedGenre === 'Te gjitha' || book.genre === selectedGenre
      const haystack = [book.title, book.author, book.genre, book.summary, book.highlights.join(' ')]
        .join(' ')
        .toLowerCase()

      return matchesGenre && (query.length === 0 || haystack.includes(query))
    })
  }, [query, selectedGenre])

  if (currentBook) {
    return <BookDetailPage book={currentBook} onNavigate={navigate} />
  }

  if (route.pathname === '/admin') {
    return (
      <AdminPage
        books={books}
        suggestions={suggestions}
        onNavigate={navigate}
        adminAuthed={adminAuthed}
        onAuthenticate={(value) => setAdminAuthed(value)}
        onLogout={() => setAdminAuthed(false)}
        onAddBook={(book) => setBooks((current) => [book, ...current])}
        onRemoveBook={(slug) => setBooks((current) => current.filter((book) => book.slug !== slug))}
        onSaveSuggestion={(suggestion) => setSuggestions((current) => [suggestion, ...current])}
      />
    )
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <button className="brand" type="button" onClick={() => navigate('/')}>
          <span>Lexo10Minuta</span>
          <strong>Libra në shqip</strong>
        </button>

        <nav aria-label="Navigimi kryesor" className="topnav">
          <button type="button" onClick={() => navigate('/')} className="nav-link active">
            Zbulo
          </button>
          <a className="nav-link" href="#katalogu">
            Katalogu
          </a>
          <button
            type="button"
            className="nav-link"
            onClick={() => document.getElementById('suggest-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          >
            Sugjero një libër
          </button>
        </nav>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Përmbledhje të shkurtra, të qarta, në shqip</p>
          <h1>Një bibliotekë moderne për të zbuluar librat më me ndikim.</h1>
          <p className="lead">
            Faqe e frymëzuar nga përvoja e zbulimit të <a href="https://www.threeminutebooks.com/" target="_blank" rel="noopener noreferrer">Three Minute Books</a>, por e ndërtuar për lexuesit
            shqipfolës me përmbledhje, vlerësime dhe zhanre të filtrueshme. E gjitha kjo, me ndihmën e inteligjencës artificiale për të përmbledhur idetë kryesore të librave më me ndikim në botë dhe për t'i bërë ato të qasshme për lexuesit shqipfolës.
          </p>

          <div className="hero-actions">
            <button
              type="button"
              className="primary-action"
              onClick={() => {
                window.requestAnimationFrame(() => {
                  document.getElementById('katalogu')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                })
              }}
            >
              Shfleto katalogun
            </button>
            <button type="button" className="secondary-action" onClick={() => navigate('/books/atomic-habits')}>
              Hap një libër
            </button>
          </div>

          <div className="stats" aria-label="Statistika të faqes">
            {siteStats.map((stat) => (
              <article key={stat.label}>
                <strong>{stat.value}</strong>
                <span>{stat.label}</span>
              </article>
            ))}
          </div>
        </div>

        <aside className="feature-panel" aria-label="Librat e rekomanduar">
          <p className="panel-label">Të rekomanduara sot</p>
          <div className="feature-list">
            {featuredBooks.map((book) => (
              <button
                key={book.slug}
                type="button"
                className="feature-card"
                onClick={() => navigate(`/books/${book.slug}`)}
              >
                <span className="feature-cover" style={{ background: book.coverGradient }} />
                <span>
                  <strong>{book.title}</strong>
                  <small>{book.author}</small>
                </span>
              </button>
            ))}
          </div>
        </aside>
      </section>

      <section className="discover" id="katalogu">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Zbulo</p>
            <h2>{filteredBooks.length} përmbledhje të gatshme për lexim</h2>
          </div>
          <p>
            Filtri aktiv: <strong>{selectedGenre === 'Te gjitha' ? 'Të gjitha zhanret' : selectedGenre}</strong>
          </p>
        </div>

        <form
          className="search-bar"
          onSubmit={(event) => {
            event.preventDefault()
            const data = new FormData(event.currentTarget)
            const nextQuery = String(data.get('k') ?? '').trim()
            const nextGenre = String(data.get('zhanri') ?? 'Te gjitha')
            const params = new URLSearchParams()

            if (nextQuery) {
              params.set('k', nextQuery)
            }

            if (nextGenre !== 'Te gjitha') {
              params.set('zhanri', nextGenre)
            }

            navigate(params.toString() ? `/?${params.toString()}` : '/')
          }}
        >
          <input
            name="k"
            type="search"
            placeholder="Kërko autor, titull ose ide..."
            defaultValue={searchParams.get('k') ?? ''}
          />

          <select name="zhanri" defaultValue={selectedGenre}>
            <option value="Te gjitha">Të gjitha zhanret</option>
            {genres.map((genre) => (
              <option key={genre} value={genre}>
                {genre}
              </option>
            ))}
          </select>

          <button type="submit">Filtro</button>
        </form>

        <div className="genre-pills" role="list" aria-label="Zhanret">
          {genres.map((genre) => {
            const active = selectedGenre === genre

            return (
              <button
                key={genre}
                type="button"
                className={active ? 'pill active' : 'pill'}
                onClick={() => {
                  const params = new URLSearchParams(route.search)
                  params.set('zhanri', genre)
                  navigate(params.toString() ? `/?${params.toString()}` : '/')
                }}
              >
                {genre}
              </button>
            )
          })}
        </div>

        <section className="book-grid" aria-label="Lista e librave">
          {filteredBooks.map((book) => (
            <article key={book.slug} className="book-card">
              <button
                type="button"
                className="book-cover"
                style={{ background: book.coverGradient }}
                onClick={() => navigate(`/books/${book.slug}`)}
              >
                <strong>{book.title}</strong>
                <small>{book.author}</small>
              </button>

              <div className="book-card-body">
                <div className="book-meta">
                  <span>{book.genre}</span>
                  <span>{book.readTime}</span>
                </div>
                <p>{book.summary}</p>
                <div className="book-actions">
                  <button type="button" onClick={() => navigate(`/books/${book.slug}`)}>
                    Hap përmbledhjen
                  </button>
                </div>
              </div>
            </article>
          ))}
        </section>
      </section>

      <section className="suggest-cms-grid">
        <section className="suggest-panel" id="suggest-form">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Sugjero një libër</p>
              <h2>Na dërgo titullin dhe autorët</h2>
            </div>
          </div>

          <SuggestionForm
            onSave={(value) => {
              setSuggestions((current) => [value, ...current])
            }}
          />
        </section>
      </section>
    </main>
  )
}

function BookDetailPage({
  book,
  onNavigate,
}: {
  book: Book
  onNavigate: (pathname: string) => void
}) {
  return (
    <main className="detail-shell">
      <button className="back-link" type="button" onClick={() => onNavigate('/')}>
        ← Kthehu te zbulimi
      </button>

      <section className="detail-hero">
        <div className="detail-cover" style={{ background: book.coverGradient }}>
          <strong>{book.title}</strong>
          <small>{book.author}</small>
        </div>

        <div className="detail-copy">
          <p className="eyebrow">{book.genre}</p>
          <h1>{book.title}</h1>
          <p className="lead">{book.summary}</p>

          <div className="detail-facts">
            <article>
              <strong>{book.score}</strong>
              <span>Vlerësim editorial</span>
            </article>
            <article>
              <strong>{book.readTime}</strong>
              <span>Koha e leximit</span>
            </article>
            <article>
              <strong>{book.takeaways.length}</strong>
              <span>Ide kryesore</span>
            </article>
          </div>

        </div>
      </section>

      <section className="detail-content">
        <article>
          <h2>Çfarë do të marrësh</h2>
          <ul>
            {book.takeaways.map((point: string) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </article>

        <article>
          <h2>Për kë është ky libër</h2>
          <p>{book.audience}</p>
        </article>

        <article>
          <h2>Përmbledhje e shpejtë</h2>
          <p>{book.quickTake}</p>
        </article>
      </section>

      {book.article ? (
        <section className="long-read">
          <div className="section-heading">
            <div>
              <p className="eyebrow">10 minutë lexim</p>
              <h2>{book.title} në shqip</h2>
            </div>
          </div>

          <article className="long-read-card">
            <p>{book.article.intro}</p>

            {book.article.sections.map((section) => (
              <div key={section.heading} className="long-read-section">
                <h3>{section.heading}</h3>
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
                {section.bullets ? (
                  <ul>
                    {section.bullets.map((bullet) => (
                      <li key={bullet}>{bullet}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ))}

            <p>{book.article.conclusion}</p>
            {book.article.sourceLabel ? (
              <p className="article-source">
                {book.article.sourceUrl ? (
                  <a href={book.article.sourceUrl} target="_blank" rel="noreferrer">
                    {book.article.sourceLabel}
                  </a>
                ) : (
                  book.article.sourceLabel
                )}
              </p>
            ) : null}
            {book.article.references?.length ? (
              <div className="article-references">
                <p className="article-references-title">Referenca</p>
                <ul>
                  {book.article.references.map((reference) => (
                    <li key={reference.url}>
                      <a href={reference.url} target="_blank" rel="noreferrer">
                        {reference.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </article>
        </section>
      ) : null}
    </main>
  )
}

function SuggestionForm({
  onSave,
}: {
  onSave: (value: BookSuggestion) => void
}) {
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [status, setStatus] = useState<string | null>(null)

  return (
    <form
      className="stack-form"
      onSubmit={(event) => {
        event.preventDefault()

        const value: BookSuggestion = {
          id: crypto.randomUUID(),
          title: title.trim(),
          author: author.trim(),
          createdAt: new Date().toISOString(),
        }

        if (!value.title || !value.author) {
          setStatus('Plotëso titullin dhe autorin.')
          return
        }

        onSave(value)
        setTitle('')
        setAuthor('')
        setStatus('Sugjerimi u ruajt në ruajtjen lokale.')
      }}
    >
      <label>
        <span>Titulli</span>
        <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="p.sh. Atomic Habits" />
      </label>

      <label>
        <span>Autorët</span>
        <input value={author} onChange={(event) => setAuthor(event.target.value)} placeholder="p.sh. James Clear" />
      </label>

      <button type="submit">Dërgo</button>
      {status ? <p className="form-status">{status}</p> : null}
    </form>
  )
}

function CmsBookForm({
  onSave,
}: {
  onSave: (book: Book) => void
}) {
  const [form, setForm] = useState({
    title: '',
    author: '',
    genre: 'Biznes',
    summary: '',
  })
  const [status, setStatus] = useState<string | null>(null)

  return (
    <form
      className="stack-form"
      onSubmit={(event) => {
        event.preventDefault()

        if (!form.title.trim() || !form.author.trim() || !form.summary.trim()) {
          setStatus('Titulli, autori dhe përmbledhja janë të detyrueshme.')
          return
        }

        const book: Book = {
          slug: createSlug(form.title),
          title: form.title.trim(),
          author: form.author.trim(),
          genre: form.genre,
          badge: 'CUSTOM',
          readTime: '10 min',
          score: '9.0',
          summary: form.summary.trim(),
          highlights: ['Shtuar nga CMS'],
          takeaways: ['Përmbledhje e shtuar nga ekipi.'],
          quickTake: form.summary.trim(),
          audience: 'Për lexuesit e platformës.',
          coverGradient: 'linear-gradient(135deg, #1f2937 0%, #0f766e 55%, #f59e0b 100%)',
        }

        onSave(book)
        setForm({ title: '', author: '', genre: 'Biznes', summary: '' })
        setStatus('Libri u shtua në CMS lokal dhe u ruajt.')
      }}
    >
      <label>
        <span>Titulli</span>
        <input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
      </label>

      <label>
        <span>Autori</span>
        <input value={form.author} onChange={(event) => setForm({ ...form, author: event.target.value })} />
      </label>

      <label>
        <span>Zhanri</span>
        <select value={form.genre} onChange={(event) => setForm({ ...form, genre: event.target.value })}>
          {genres.map((genre) => (
            <option key={genre} value={genre}>
              {genre}
            </option>
          ))}
        </select>
      </label>

      <label>
        <span>Përmbledhje</span>
        <textarea
          rows={4}
          value={form.summary}
          onChange={(event) => setForm({ ...form, summary: event.target.value })}
        />
      </label>

      <button type="submit">Ruaj librin</button>
      {status ? <p className="form-status">{status}</p> : null}
    </form>
  )
}

function AdminPage({
  books,
  suggestions,
  onNavigate,
  adminAuthed,
  onAuthenticate,
  onLogout,
  onAddBook,
  onRemoveBook,
  onSaveSuggestion,
}: {
  books: Book[]
  suggestions: BookSuggestion[]
  onNavigate: (pathname: string) => void
  adminAuthed: boolean
  onAuthenticate: (value: boolean) => void
  onLogout: () => void
  onAddBook: (book: Book) => void
  onRemoveBook: (slug: string) => void
  onSaveSuggestion: (suggestion: BookSuggestion) => void
}) {
  if (!adminAuthed) {
    return (
      <main className="detail-shell">
        <button className="back-link" type="button" onClick={() => onNavigate('/')}>
          ← Kthehu te zbulimi
        </button>

        <section className="admin-panel auth-panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">CMS i mbrojtur</p>
              <h2>Hyrje për administratorin</h2>
            </div>
          </div>

          <form
            className="stack-form"
            onSubmit={(event) => {
              event.preventDefault()
              const formData = new FormData(event.currentTarget)
              const code = String(formData.get('passcode') ?? '').trim()

              if (code === ADMIN_PASSCODE) {
                onAuthenticate(true)
              }
            }}
          >
            <label>
              <span>Kodi i hyrjes</span>
              <input name="passcode" type="password" placeholder="Shkruaj kodin" autoComplete="current-password" />
            </label>

            <button type="submit">Hyr në CMS</button>
            <p className="form-status">CMS është i fshehur për lexuesit. Hyrja kërkon kodin e administratorit.</p>
          </form>
        </section>
      </main>
    )
  }

  return (
    <main className="detail-shell">
      <button className="back-link" type="button" onClick={() => onNavigate('/')}>
        ← Kthehu te zbulimi
      </button>

      <div className="admin-toolbar">
        <p>CMS aktiv</p>
        <button type="button" className="secondary-action" onClick={onLogout}>
          Dil
        </button>
      </div>

      <section className="admin-grid">
        <article className="admin-panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">CMS</p>
              <h2>Menaxho librat</h2>
            </div>
          </div>

          <CmsBookForm onSave={onAddBook} />

          <div className="admin-list">
            {books.map((book) => (
              <div key={book.slug} className="admin-row">
                <div>
                  <strong>{book.title}</strong>
                  <p>{book.author}</p>
                </div>
                <button type="button" onClick={() => onRemoveBook(book.slug)}>
                  Hiq
                </button>
              </div>
            ))}
          </div>
        </article>

        <article className="admin-panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Sugjerimet</p>
              <h2>Shfaq të gjitha propozimet</h2>
            </div>
          </div>

          <SuggestionForm onSave={onSaveSuggestion} />

          <div className="admin-list">
            {suggestions.length === 0 ? <p className="empty-state">Nuk ka ende sugjerime të ruajtura.</p> : null}
            {suggestions.map((suggestion) => (
              <div key={suggestion.id} className="admin-row">
                <div>
                  <strong>{suggestion.title}</strong>
                  <p>{suggestion.author}</p>
                </div>
                <span>{new Date(suggestion.createdAt).toLocaleDateString('sq-AL')}</span>
              </div>
            ))}
          </div>
        </article>
      </section>
    </main>
  )
}

export default App
