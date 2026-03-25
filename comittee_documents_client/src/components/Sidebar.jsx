import { NavLink } from "react-router-dom"
import { useAuth } from "../context/AuthContext"

export default function Sidebar() {
  const { user, logout } = useAuth()
  console.log("user in sidebar:", user)

  return (
    <aside className="fixed left-0 top-0 bottom-0 w-60 bg-sapphire text-white flex flex-col">
      
      {/* Header */}
      <div className="px-5 py-6 border-b border-navy">
        <div className="flex flex-col">
          <span className="text-l font-heading font-bold tracking-wide">APPC ChatBot</span>
          <span className="text-sm text-cornflower">Gettysburg College</span>
        </div>
        {user && (
          <div className="mt-4 text-xs text-cornflower">
            Welcome <span className="font-bold text-white">{user.first_name} {user.last_name}</span>
          </div>
        )}
      </div>

      {/* Nav */}
<nav className="flex-1 px-3 py-5 space-y-1">
  <NavLink
    to="/chat"
    className={({ isActive }) =>
      `block px-3 py-2 rounded-lg font-heading font-bold text-base transition duration-200 ${
        isActive ? "bg-navy text-white" : "text-cornflower hover:bg-navy hover:text-white"
      }`
    }
  >
    Chat
  </NavLink>
  <NavLink
    to="/search"
    className={({ isActive }) =>
      `block px-3 py-2 rounded-lg font-heading font-bold text-base transition duration-200 ${
        isActive ? "bg-navy text-white" : "text-cornflower hover:bg-navy hover:text-white"
      }`
    }
  >
    Search
  </NavLink>
</nav>

      {/* Logout */}
      <div className="px-4 py-4 border-t border-sapphire">
        {user ? (
          <button className="btn-primary" onClick={logout}>Logout</button>
        ) : (
            <NavLink to="/login" className="btn-primary block text-center">Login</NavLink>
        )}
      </div>

    </aside>
  )
}