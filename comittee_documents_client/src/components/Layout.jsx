import Sidebar from "./Sidebar"

export default function Layout({ username, children }) {
  return (
    <div className="min-h-screen bg-alabaster flex">
      <Sidebar username={username} />
      <main className="flex-1 flex flex-col min-w-0 ml-60 min-h-screen">
        {children}
      </main>
    </div>
  )
}