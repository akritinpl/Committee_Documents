import SidebarLayout from "../components/SidebarLayout";

function Search() {
  return (
    <SidebarLayout
      title="Search Documents"
      subtitle="Find committee documents and answers quickly."
    >
      <div className="max-w-2xl">
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-blue-950 mb-3">
            Search
          </h2>
          <div className="flex gap-3 mb-4">
            <input
              type="text"
              placeholder="Search by keyword, committee, or topic..."
              className="w-full px-4 py-2.5 rounded-lg border border-gray-200 bg-gray-50 text-sm text-blue-950 placeholder-gray-300 outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 focus:bg-white transition"
            />
            <button className="px-4 py-2.5 bg-orange-500 hover:bg-orange-600 active:scale-[0.98] text-white text-sm font-semibold rounded-lg shadow-sm shadow-orange-200 transition">
              Search
            </button>
          </div>
          <p className="text-sm text-gray-400">
            Search functionality will be wired to the backend later. This page
            already uses the shared left navigation with Upload, Search, and
            Chat.
          </p>
        </div>
      </div>
    </SidebarLayout>
  );
}

export default Search;

