import { NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import * as cls from "../styles/classes";

function SidebarLayout({ children, title, subtitle }) {
  const location = useLocation();
  const { user, logout } = useAuth();

  const navClass = ({ isActive }) =>
    `block px-3 py-2 rounded-lg font-heading font-bold text-base transition duration-200 ${
      isActive ? "bg-navy text-white" : "text-cornflower hover:bg-navy hover:text-white"
    }`;

  if (!user) return null;

  return (
    <div className="min-h-screen bg-alabaster flex">
      <aside className="fixed left-0 top-0 bottom-0 w-60 bg-sapphire text-white flex flex-col shrink-0">
        <div className="px-5 py-6 border-b border-navy">
          <div className="flex flex-col">
            <span className="text-l font-heading font-bold tracking-wide">APPC ChatBot</span>
            <span className="text-sm text-cornflower">Gettysburg College</span>
          </div>
          <div className="mt-4 text-xs text-cornflower">
            Welcome{" "}
            <span className="font-bold text-white">
              {user.first_name} {user.last_name}
            </span>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-5 space-y-1">
          <NavLink to="/chat" className={navClass}>Chat</NavLink>
          <NavLink to="/search" className={navClass}>Search</NavLink>
          {user && JSON.parse(localStorage.getItem('user')).isStaff && (
            <NavLink to="/upload" className={navClass}>Upload</NavLink>
          )}
        </nav>

        {/* Logout */}
        <div className="px-4 py-4 border-t border-navy">
          <button className={cls.btnPrimary} onClick={logout}>Logout</button>
        </div>

      </aside>

      {/* Main */}
      <main className="flex-1 flex flex-col min-w-0 ml-60 min-h-screen">
        <header className="shrink-0 px-8 py-5 border-b border-silver bg-white">
          <h1 className="font-heading font-bold text-delta text-navy">
            {title || "APPC ChatBot"}
          </h1>
          {subtitle && (
            <p className="font-body text-eta text-grey mt-1">{subtitle}</p>
          )}
        </header>
        <div className="flex-1 min-h-0 overflow-auto px-8 py-6">{children}</div>
      </main>
    </div>
  );
}

export default SidebarLayout;