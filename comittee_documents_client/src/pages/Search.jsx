import { useState } from "react"
import SidebarLayout from "../components/SidebarLayout"
import api from "../api"
import * as cls from "../styles/classes"

export default function Search() {
  const [query, setQuery] = useState("")
  const [subject, setSubject] = useState("")
  const [courseNumber, setCourseNumber] = useState("")
  const [members, setMembers] = useState("")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)

  async function handleSearch() {
    setLoading(true)
    setSearched(true)

    const params = new URLSearchParams()
    if (query)        params.append("q", query)
    if (subject)      params.append("subject", subject)
    if (courseNumber) params.append("number", courseNumber)
    if (members)      params.append("members", members)
    if (dateFrom)     params.append("date_from", dateFrom)
    if (dateTo)       params.append("date_to", dateTo)

    try {
      const res = await api.get(`/search/?${params}`)
      setResults(res.data.results)
    } catch (err) {
      console.error("Search failed:", err)
    } finally {
      setLoading(false)
    }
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
    setResults([])
    setSearched(false)
  }

  return (
    // Fix 1: Use title/subtitle props instead of duplicating the header manually
    <SidebarLayout
      title="Search Documents"
      subtitle="Find committee documents by keyword, course, member, or date."
    >
      <div className="max-w-3xl space-y-6">

        {/* Search bar */}
        <div className="bg-white rounded-xl shadow-sm border border-silver p-6">
          <h2 className="font-heading font-bold text-epsilon text-navy mb-4">Search</h2>
          <div className="flex gap-3">
            <input
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Search by keyword or topic..."
              className="flex-1 px-4 py-2.5 rounded-lg border border-silver bg-alabaster text-sm text-navy placeholder-grey outline-none focus:border-G_orange focus:ring-2 focus:ring-G_orange/20 focus:bg-white transition"
            />
            <button onClick={handleSearch} className="px-4 py-2.5 bg-G_orange hover:brightness-90 active:scale-[0.98] text-white text-eta font-heading font-semibold rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed">
              Search
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-xl shadow-sm border border-silver p-6">
          <h2 className="font-heading font-bold text-epsilon text-navy mb-4">Filters</h2>
          <div className="grid grid-cols-2 gap-4">

            {/* Subject */}
            <div className="flex flex-col gap-1">
              <label className="text-eta font-heading font-bold text-grey uppercase tracking-wide">
                Subject
              </label>
              <input
                type="text"
                value={subject}
                onChange={e => setSubject(e.target.value)}
                placeholder="e.g. HIST"
                className="px-3 py-2 rounded-lg border border-silver bg-alabaster text-sm text-navy placeholder-grey outline-none focus:border-G_orange focus:ring-2 focus:ring-G_orange/20 focus:bg-white transition"
              />
            </div>

            {/* Course number */}
            <div className="flex flex-col gap-1">
              <label className="text-eta font-heading font-bold text-grey uppercase tracking-wide">
                Course Number
              </label>
              <input
                type="number"
                value={courseNumber}
                onChange={e => setCourseNumber(e.target.value)}
                placeholder="e.g. 105"
                className="px-3 py-2 rounded-lg border border-silver bg-alabaster text-sm text-navy placeholder-grey outline-none focus:border-G_orange focus:ring-2 focus:ring-G_orange/20 focus:bg-white transition"
              />
            </div>

            {/* Member */}
            <div className="flex flex-col gap-1">
              <label className="text-eta font-heading font-bold text-grey uppercase tracking-wide">
                Member
              </label>
              <input
                type="text"
                value={members}
                onChange={e => setMembers(e.target.value)}
                placeholder="e.g. John Smith"
                className="px-3 py-2 rounded-lg border border-silver bg-alabaster text-sm text-navy placeholder-grey outline-none focus:border-G_orange focus:ring-2 focus:ring-G_orange/20 focus:bg-white transition"
              />
            </div>

            {/* Date from */}
            <div className="flex flex-col gap-1">
              <label className="text-eta font-heading font-bold text-grey uppercase tracking-wide">
                Date From
              </label>
              <input
                type="date"
                value={dateFrom}
                onChange={e => setDateFrom(e.target.value)}
                className="px-3 py-2 rounded-lg border border-silver bg-alabaster text-sm text-navy outline-none focus:border-G_orange focus:ring-2 focus:ring-G_orange/20 focus:bg-white transition"
              />
            </div>

            {/* Date to */}
            <div className="flex flex-col gap-1">
              <label className="text-eta font-heading font-bold text-grey uppercase tracking-wide">
                Date To
              </label>
              <input
                type="date"
                value={dateTo}
                onChange={e => setDateTo(e.target.value)}
                className="px-3 py-2 rounded-lg border border-silver bg-alabaster text-sm text-navy outline-none focus:border-G_orange focus:ring-2 focus:ring-G_orange/20 focus:bg-white transition"
              />
            </div>

          </div>

          {/* Filter actions */}
          <div className="flex gap-3 mt-5 justify-end">
          <button onClick={handleClear} className={cls.btnGhost}>
              Clear
            </button>
            <button onClick={handleSearch} className={cls.btnSecondary}>
              Apply Filters
            </button>
          </div>
        </div>

        {/* Results */}
        {loading && (
          <p className="text-sm text-grey font-body">Searching...</p>
        )}

        {!loading && searched && results.length === 0 && (
          <p className="text-sm text-grey font-body">No documents found.</p>
        )}

        {!loading && results.length > 0 && (
          <div className="space-y-3">
            <p className="text-eta text-grey font-heading uppercase tracking-wide">
              {results.length} result{results.length !== 1 ? "s" : ""}
            </p>
            {results.map(doc => (
              <div
                key={doc.document_id}
                className="bg-white rounded-xl shadow-sm border border-silver p-5 hover:border-G_orange transition"
              >
                <div className="flex justify-between items-start">
                  <div>
                    <p className="font-heading font-bold text-zeta text-navy">{doc.filename}</p>
                    <p className="text-eta text-grey mt-1">{doc.meeting_date}</p>
                  </div>
                  {doc.uploaded_by && (
                    <span className="text-eta text-grey">Uploaded by {doc.uploaded_by}</span>
                  )}
                </div>

                {doc.courses_mentioned?.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-3">
                    {doc.courses_mentioned.map(course => (
                      <span
                        key={course}
                        className="px-2 py-0.5 bg-alabaster border border-silver rounded text-eta text-grey font-heading"
                      >
                        {course}
                      </span>
                    ))}
                  </div>
                )}

                {doc.present_members?.length > 0 && (
                  <p className="text-eta text-grey mt-2">
                    Present: {doc.present_members.map(m => m.name).join(", ")}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

      </div>
    </SidebarLayout>
  )
}