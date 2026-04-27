import { useState, useEffect, useRef, useCallback } from "react"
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
      const docs = res.data.results || []
      setResults(docs)

      if (selectedDoc) {
        const stillPresent = docs.some(d => d.document_id === selectedDoc.document_id)
        if (!stillPresent) {
          setSelectedDoc(docs.length > 0 ? docs[0] : null)
        }
      } else if (docs.length > 0) {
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
    setResults([])
    setIsSearchMode(false)
    setPage(1)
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
          type="button"
          onClick={handleSearch}
          disabled={loading}
          title="Search"
          className="shrink-0 px-2 py-2.5 text-navy hover:text-G_orange transition disabled:opacity-60"
        >
          <SearchIcon />
        </button>
      </div>

      <div className={`bg-white border border-silver rounded-xl shadow-sm p-6 mt-8 space-y-6 transition-all duration-300 ease-in-out ${showFilters ? 'opacity-100 max-h-[500px] overflow-visible' : 'opacity-0 max-h-0 overflow-hidden'}`}>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="flex flex-col gap-2">
            <label className="text-sm font-heading font-semibold text-navy">Subject</label>
            <input type="text" value={subject} onChange={e => setSubject(e.target.value)} placeholder="e.g. HIST" className="px-3 py-2.5 border border-silver rounded-lg text-sm placeholder-silver focus:border-G_orange focus:ring-2 focus:ring-G_orange/10 transition" />
          </div>
          <div className="flex flex-col gap-2">
            <label className="text-sm font-heading font-semibold text-navy">Course Number</label>
            <input type="number" value={courseNumber} onChange={e => setCourseNumber(e.target.value)} placeholder="e.g. 105" className="px-3 py-2.5 border border-silver rounded-lg text-sm placeholder-silver focus:border-G_orange focus:ring-2 focus:ring-G_orange/10 transition" style={{WebkitAppearance: 'none', MozAppearance: 'textfield'}} />
          </div>
          <div className="flex flex-col gap-2 md:col-span-2 lg:col-span-1">
            <label className="text-sm font-heading font-semibold text-navy">Member</label>
            <input type="text" value={members} onChange={e => setMembers(e.target.value)} placeholder="e.g. John Smith" className="px-3 py-2.5 border border-silver rounded-lg text-sm placeholder-silver focus:border-G_orange focus:ring-2 focus:ring-G_orange/10 transition" />
          </div>
          <div className="flex flex-col gap-2">
            <label className="text-sm font-heading font-semibold text-navy">Date From</label>
            <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="px-3 py-2.5 border border-silver rounded-lg text-sm focus:border-G_orange focus:ring-2 focus:ring-G_orange/10 transition" />
          </div>
          <div className="flex flex-col gap-2">
            <label className="text-sm font-heading font-semibold text-navy">Date To</label>
            <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="px-3 py-2.5 border border-silver rounded-lg text-sm focus:border-G_orange focus:ring-2 focus:ring-G_orange/10 transition" />
          </div>
        </div>
        <div className="flex gap-3 justify-end pt-4 border-t border-silver/50">
          <button onClick={handleClear} className="px-4 py-2 text-sm font-heading font-semibold text-grey bg-gray-100 hover:bg-gray-200 rounded-lg transition">Clear</button>
          <button onClick={handleSearch} className="px-4 py-2 text-sm font-heading font-semibold text-white bg-G_orange hover:bg-orange-600 rounded-lg transition">Apply Filters</button>
        </div>
      </div>
    </>
  )

  // Browse mode: full-width document list 
  if (!isSearchMode) {
    return (
      <div className="max-w-5xl mx-auto space-y-4">
        <div className="space-y-2">
          <h1 className="font-heading text-3xl font-bold text-navy">Search Documents</h1>
          <p className="text-sm text-grey">Find committee documents by keyword, course, member, or date.</p>
        </div>

        <div className="flex justify-center">
          <div className="w-full max-w-2xl">
            {searchBar}
          </div>
        </div>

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
                    <button
                      type="button"
                      onClick={() => setPage(p => p - 1)}
                      disabled={page === 1}
                      title="Previous page"
                      className="p-1 rounded text-navy hover:bg-alabaster disabled:opacity-40 disabled:cursor-not-allowed transition"
                    >
                      <ChevronLeft />
                    </button>
                    <span className="text-xs text-grey font-heading">{page} / {totalPages}</span>
                    <button
                      type="button"
                      onClick={() => setPage(p => p + 1)}
                      disabled={page === totalPages}
                      title="Next page"
                      className="p-1 rounded text-navy hover:bg-alabaster disabled:opacity-40 disabled:cursor-not-allowed transition"
                    >
                      <ChevronRight />
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

          {!loading && results.length === 0 && (
            <div className="text-center mt-20">
              <svg className="w-16 h-16 text-silver mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z" />
              </svg>
              <p className="text-lg font-heading font-semibold text-navy mb-2">Search Documents</p>
              <p className="text-sm text-grey">Use the search bar above to find committee documents by keyword, course, member, or date.</p>
            </div>
          )}
        </div>
      </div>
    )
  }

  // Search: two-panel with sticky preview
  if (results.length === 0) {
    return (
      <div className="max-w-5xl mx-auto space-y-4">
        <div className="space-y-2">
          <h1 className="font-heading text-3xl font-bold text-navy">Search Documents</h1>
          <p className="text-sm text-grey">Find committee documents by keyword, course, member, or date.</p>
        </div>

        <div className="flex justify-center">
          <div className="w-full max-w-2xl">
            {searchBar}
          </div>
        </div>

        <div className="mt-20">
          <div className="text-center mt-20">
            <svg className="w-16 h-16 text-silver mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z" />
            </svg>
            <p className="text-lg font-heading font-semibold text-navy mb-2">No Results Found</p>
            <p className="text-sm text-grey">Try adjusting your search criteria or clearing filters.</p>
          </div>
        </div>
      </div>
    )
  }

  return (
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
            {paginated.map((doc, index) => (
              <div
                key={doc?.document_id || index}
                onClick={() => setSelectedDoc(doc)}
                className={`w-full cursor-pointer rounded-xl border-2 p-5 transition-all duration-200 group ${
                  selectedDoc?.document_id === doc?.document_id
                    ? "border-G_orange bg-gradient-to-r from-G_orange/5 to-orange-50 shadow-lg ring-2 ring-G_orange/20"
                    : "border-gray-200 bg-white hover:border-G_orange hover:shadow-md hover:bg-gradient-to-r hover:from-gray-50 hover:to-orange-50/30"
                }`}
              >
                <div className="flex items-center gap-4">
                  <div className={`flex-shrink-0 p-2 rounded-lg transition-colors ${
                    selectedDoc?.document_id === doc?.document_id
                      ? "bg-G_orange/10"
                      : "bg-gray-100 group-hover:bg-G_orange/10"
                  }`}>
                    <FileIcon />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className={`font-heading text-base font-semibold truncate transition-colors ${
                      selectedDoc?.document_id === doc?.document_id
                        ? "text-G_orange"
                        : "text-navy group-hover:text-G_orange"
                    }`}>
                      {doc?.filename || 'Unknown Document'}
                    </h3>
                    <div className="flex flex-col gap-1 mt-2">
                      {doc?.meeting_date && (
                        <p className="text-sm text-gray-600 font-semibold">
                          Meeting Date: {new Date(doc.meeting_date).toLocaleDateString()}
                        </p>
                      )}
                      {doc?.uploaded_at && (
                        <p className="text-sm text-gray-600 font-semibold">
                          Date: {new Date(doc.uploaded_at).toLocaleDateString()}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                    <svg className="w-5 h-5 text-G_orange" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="shrink-0 flex items-center justify-between pt-3 border-t border-silver mt-2">
              <button
                type="button"
                onClick={() => setPage(p => p - 1)}
                disabled={page === 1}
                title="Previous page"
                className="p-1.5 rounded-lg text-navy hover:bg-alabaster disabled:opacity-40 disabled:cursor-not-allowed transition"
              >
                <ChevronLeft />
              </button>
              <span className="text-xs text-grey font-heading">{page} / {totalPages}</span>
              <button
                type="button"
                onClick={() => setPage(p => p + 1)}
                disabled={page === totalPages}
                title="Next page"
                className="p-1.5 rounded-lg text-navy hover:bg-alabaster disabled:opacity-40 disabled:cursor-not-allowed transition"
              >
                <ChevronRight />
              </button>
            </div>
          )}
        </div>

        {/* Drag handle */}
        <div
          onPointerDown={handleDragStart}
          title="Drag to resize panels"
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
                <embed src={blobUrl} type="application/pdf" className="flex-1 w-full border-0" title={selectedDoc.filename} />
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
              <p className="text-sm text-grey">
                {results.length === 0 ? "No documents found matching your search." : "Select a document to preview"}
              </p>
            </div>
          )}
        </div>

      </div>
  )
}
