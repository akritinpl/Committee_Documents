import { useState, useEffect, useRef, useCallback } from "react"
import SidebarLayout from "../components/SidebarLayout"
import api from "../api"
import * as cls from "../styles/classes"

const PAGE_SIZE = 10

const SearchIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z" />
  </svg>
)

const FilterIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4h18M7 12h10M11 20h2" />
  </svg>
)

const ChevronLeft = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
  </svg>
)

const ChevronRight = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
  </svg>
)

const FileIcon = () => (
  <svg className="w-4 h-4 shrink-0 text-silver" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
  </svg>
)

const EyeIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.477 0 8.268 2.943 9.542 7-1.274 4.057-5.065 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
  </svg>
)

export default function Search() {
  const [query, setQuery] = useState("")
  const [subject, setSubject] = useState("")
  const [courseNumber, setCourseNumber] = useState("")
  const [members, setMembers] = useState("")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [showFilters, setShowFilters] = useState(false)
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [isSearchMode, setIsSearchMode] = useState(false)
  const [selectedDoc, setSelectedDoc] = useState(null)
  const [blobUrl, setBlobUrl] = useState(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [leftWidth, setLeftWidth] = useState(384) // px, matches w-96
  const containerRef = useRef(null)

  const handleDragStart = useCallback((e) => {
    e.preventDefault()
    const handle = e.currentTarget
    handle.setPointerCapture(e.pointerId)

    function onMove(e) {
      if (!containerRef.current) return
      const rect = containerRef.current.getBoundingClientRect()
      const newWidth = e.clientX - rect.left
      setLeftWidth(Math.min(Math.max(newWidth, 280), 600))
    }

    function onUp() {
      handle.removeEventListener("pointermove", onMove)
      handle.removeEventListener("pointerup", onUp)
      handle.removeEventListener("pointercancel", onUp)
    }

    handle.addEventListener("pointermove", onMove)
    handle.addEventListener("pointerup", onUp)
    handle.addEventListener("pointercancel", onUp)
  }, [])

  const totalPages = Math.ceil(results.length / PAGE_SIZE)
  const paginated = results.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const hasActiveFilters = !!(query || subject || courseNumber || members || dateFrom || dateTo)

  useEffect(() => {
    fetchResults({})
  }, [])

  useEffect(() => {
    if (!selectedDoc?.file_url) {
      setBlobUrl(null)
      return
    }
    let revoked = false
    setPreviewLoading(true)
    setBlobUrl(null)
    fetch(selectedDoc.file_url)
      .then(r => r.blob())
      .then(blob => {
        if (revoked) return
        setBlobUrl(URL.createObjectURL(blob))
      })
      .catch(() => {})
      .finally(() => { if (!revoked) setPreviewLoading(false) })
    return () => {
      revoked = true
      setBlobUrl(prev => { if (prev) URL.revokeObjectURL(prev); return null })
      setPreviewLoading(false)
    }
  }, [selectedDoc])

  async function fetchResults({ q, subj, num, mem, from, to, hasFilters = false }) {
    setLoading(true)
    setPage(1)

    const params = new URLSearchParams()
    if (q)    params.append("q", q)
    if (subj) params.append("subject", subj)
    if (num)  params.append("number", num)
    if (mem)  params.append("members", mem)
    if (from) params.append("date_from", from)
    if (to)   params.append("date_to", to)

    try {
      const res = await api.searchDocs(params)
      const docs = res.data.results
      setResults(docs)

      if (selectedDoc) {
        const stillPresent = docs.some(d => d.document_id === selectedDoc.document_id)
        if (!stillPresent) {
          setSelectedDoc(hasFilters && docs.length > 0 ? docs[0] : null)
        }
      } else if (hasFilters && docs.length > 0) {
        setSelectedDoc(docs[0])
      }
    } catch (err) {
      console.error("Search failed:", err)
    } finally {
      setLoading(false)
    }
  }

  function handleSearch() {
    const hasFilters = hasActiveFilters
    setIsSearchMode(hasFilters)
    fetchResults({ q: query, subj: subject, num: courseNumber, mem: members, from: dateFrom, to: dateTo, hasFilters })
  }

  function handleKeyDown(e) {
    if (e.key === "Enter") handleSearch()
  }

  function handleClear() {
    setQuery("")
    setSubject("")
    setCourseNumber("")
    setMembers("")
    setDateFrom("")
    setDateTo("")
    setShowFilters(false)
    setSelectedDoc(null)
    fetchResults({})
  }

  function handleBackToBrowse() {
    setQuery("")
    setSubject("")
    setCourseNumber("")
    setMembers("")
    setDateFrom("")
    setDateTo("")
    setIsSearchMode(false)
    setSelectedDoc(null)
    fetchResults({})
  }

  // Search bar 
  const searchBar = (
    <>
      <div className="mb-10 flex items-center bg-white border border-silver rounded-xl shadow-sm overflow-hidden focus-within:border-G_orange focus-within:ring-2 focus-within:ring-G_orange/10 transition">
        <span className="pl-4 text-navy shrink-0"><SearchIcon /></span>
        <input
          type="text"
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Search by keyword..."
          className="flex-1 px-3 py-2.5 text-sm text-black placeholder-silver bg-transparent outline-none"
        />
        {hasActiveFilters && (
          <button onClick={handleClear} title="Clear" className="shrink-0 px-2 py-2.5 text-grey hover:text-black transition">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
        <div className="flex items-center border-l border-silver/60 shrink-0">
          <button
            onClick={() => setShowFilters(v => !v)}
            title="Toggle filters"
            className={`px-2 py-2.5 transition ${showFilters ? "text-G_orange" : "text-navy hover:text-black"}`}
          >
            <FilterIcon />
          </button>
        </div>
        <button
          onClick={handleSearch}
          disabled={loading}
          className="shrink-0 px-2 py-2.5 text-navy hover:text-G_orange transition disabled:opacity-60"
        >
          <SearchIcon />
        </button>
      </div>

      {showFilters && (
        <div className="bg-white border border-silver rounded-xl shadow-sm p-4 mt-8 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className={cls.labelClass}>Subject</label>
              <input type="text" value={subject} onChange={e => setSubject(e.target.value)} placeholder="e.g. HIST" className={cls.inputClass + " py-1.5"} />
            </div>
            <div className="flex flex-col gap-1">
              <label className={cls.labelClass}>Course No.</label>
              <input type="number" value={courseNumber} onChange={e => setCourseNumber(e.target.value)} placeholder="e.g. 105" className={cls.inputClass + " py-1.5"} />
            </div>
            <div className="flex flex-col gap-1 col-span-2">
              <label className={cls.labelClass}>Member</label>
              <input type="text" value={members} onChange={e => setMembers(e.target.value)} placeholder="e.g. John Smith" className={cls.inputClass + " py-1.5"} />
            </div>
            <div className="flex flex-col gap-1">
              <label className={cls.labelClass}>Date From</label>
              <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className={cls.inputClass + " py-1.5"} />
            </div>
            <div className="flex flex-col gap-1">
              <label className={cls.labelClass}>Date To</label>
              <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className={cls.inputClass + " py-1.5"} />
            </div>
          </div>
          <div className="flex gap-2 justify-end">
            <button onClick={handleClear} className={cls.btnGhost}>Clear</button>
            <button onClick={handleSearch} className={cls.btnSecondary}>Apply</button>
          </div>
        </div>
      )}
    </>
  )

  // Browse mode: full-width document list 
  if (!isSearchMode) {
    return (
      <SidebarLayout title="Search Documents" subtitle="Find committee documents by keyword, course, member, or date.">
        <div className="max-w-3xl ml-10 space-y-4">
          {searchBar}

          <div className="mt-20">
            {loading && <p className="text-xs text-grey">Loading…</p>}

            {!loading && results.length > 0 && (
              <>
                <div className="bg-white rounded-xl border border-silver shadow-sm overflow-hidden mt-8">
                  <div className="grid grid-cols-[1fr_40px] gap-6 px-6 py-3 bg-alabaster border-b border-silver">
                    <span className={cls.labelClass}>Title</span>
                    <span />
                  </div>
                  {paginated.map((doc, i) => (
                    <div
                      key={doc.document_id}
                      className={`grid grid-cols-[1fr_40px] gap-6 items-center px-6 py-4 ${i < paginated.length - 1 ? "border-b border-silver" : ""} hover:bg-alabaster/50 transition`}
                    >
                      <div className="min-w-0 flex items-center gap-3">
                        <FileIcon />
                        <a
                          href={doc.file_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-heading text-sm text-black hover:text-G_orange hover:underline truncate block"
                        >
                          {doc.filename}
                        </a>
                      </div>
                      <button
                        onClick={() => { setIsSearchMode(true); setSelectedDoc(doc) }}
                        title="Preview"
                        className="p-1.5 rounded-lg text-navy hover:text-G_orange hover:bg-alabaster transition"
                      >
                        <EyeIcon />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-end gap-4 mt-3">
                  <p className={cls.labelClass}>{results.length} document{results.length !== 1 ? "s" : ""}</p>
                  {totalPages > 1 && (
                    <div className="flex items-center gap-2">
                      <button onClick={() => setPage(p => p - 1)} disabled={page === 1} className="p-1 rounded text-navy hover:bg-alabaster disabled:opacity-40 disabled:cursor-not-allowed transition">
                        <ChevronLeft />
                      </button>
                      <span className="text-xs text-grey font-heading">{page} / {totalPages}</span>
                      <button onClick={() => setPage(p => p + 1)} disabled={page === totalPages} className="p-1 rounded text-navy hover:bg-alabaster disabled:opacity-40 disabled:cursor-not-allowed transition">
                        <ChevronRight />
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </SidebarLayout>
    )
  }

  // Search: two-panel with sticky preview
  return (
    <SidebarLayout title="Search Documents" subtitle="Find committee documents by keyword, course, member, or date.">
      <div ref={containerRef} className="flex h-full">

        {/* Left panel */}
        <div className="flex flex-col shrink-0 min-h-0" style={{ width: leftWidth }}>
          <div className="shrink-0">{searchBar}</div>

          <div className="shrink-0 mt-8 mb-3 min-h-[1.25rem]">
            {loading && <p className="text-xs text-grey">Searching…</p>}
            {!loading && results.length === 0 && <p className="text-xs text-grey">No documents found.</p>}
            {!loading && results.length > 0 && (
              <p className={cls.labelClass}>{results.length} result{results.length !== 1 ? "s" : ""}</p>
            )}
          </div>

          <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 min-h-0">
            {paginated.map(doc => (
              <button
                key={doc.document_id}
                onClick={() => setSelectedDoc(doc)}
                className={`w-full text-left rounded-xl border px-3 py-3 transition ${
                  selectedDoc?.document_id === doc.document_id
                    ? "border-G_orange bg-G_orange/5 shadow-sm"
                    : "border-silver bg-white hover:border-G_orange hover:shadow-sm"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <FileIcon />
                  <p className="font-heading text-sm font-semibold text-black truncate leading-snug">
                    {doc.filename}
                  </p>
                </div>
              </button>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="shrink-0 flex items-center justify-between pt-3 border-t border-silver mt-2">
              <button onClick={() => setPage(p => p - 1)} disabled={page === 1} className="p-1.5 rounded-lg text-navy hover:bg-alabaster disabled:opacity-40 disabled:cursor-not-allowed transition">
                <ChevronLeft />
              </button>
              <span className="text-xs text-grey font-heading">{page} / {totalPages}</span>
              <button onClick={() => setPage(p => p + 1)} disabled={page === totalPages} className="p-1.5 rounded-lg text-navy hover:bg-alabaster disabled:opacity-40 disabled:cursor-not-allowed transition">
                <ChevronRight />
              </button>
            </div>
          )}
        </div>

        {/* Drag handle */}
        <div
          onPointerDown={handleDragStart}
          className="w-2 mx-2 shrink-0 flex items-center justify-center cursor-col-resize group"
        >
          <div className="w-0.5 h-12 rounded-full bg-silver group-hover:bg-G_orange transition" />
        </div>

        {/* Right panel */}
        <div className="flex-1 min-w-0 bg-white rounded-xl border border-silver overflow-hidden flex flex-col">
          {selectedDoc ? (
            <>
              <div className="shrink-0 px-5 py-3 border-b border-silver bg-white flex items-center gap-3">
                <button onClick={handleBackToBrowse} className="flex items-center gap-1 text-xs font-heading font-semibold text-navy hover:text-G_orange transition shrink-0">
                  <ChevronLeft />
                  All documents
                </button>
                <div className="flex-1 min-w-0 border-l border-silver pl-3">
                  <p className="font-heading text-sm font-bold text-navy truncate">{selectedDoc.filename}</p>
                </div>
                <a
                  href={selectedDoc.file_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 text-xs font-heading font-semibold text-G_orange hover:underline whitespace-nowrap"
                >
                  Open ↗
                </a>
              </div>

              {previewLoading && (
                <div className="flex-1 flex items-center justify-center">
                  <p className="text-xs text-grey">Loading preview…</p>
                </div>
              )}
              {!previewLoading && blobUrl && (
                <iframe src={blobUrl} title={selectedDoc.filename} className="flex-1 w-full border-0" />
              )}
              {!previewLoading && !blobUrl && (
                <div className="flex-1 flex items-center justify-center">
                  <p className="text-xs text-grey">
                    Preview unavailable.{" "}
                    <a href={selectedDoc.file_url} target="_blank" rel="noopener noreferrer" className="text-G_orange hover:underline">
                      Open file ↗
                    </a>
                  </p>
                </div>
              )}
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 select-none">
              <svg className="w-14 h-14 text-silver" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <p className="text-sm text-grey">Select a document to preview</p>
            </div>
          )}
        </div>

      </div>
    </SidebarLayout>
  )
}
