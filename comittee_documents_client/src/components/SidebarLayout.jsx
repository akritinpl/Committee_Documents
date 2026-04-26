import { useState } from "react";
import { NavLink } from "react-router-dom";
import {
  FiChevronLeft,
  FiChevronRight,
  FiLogIn,
  FiLogOut,
  FiMessageSquare,
  FiSearch,
  FiUpload,
} from "react-icons/fi";
import { useAuth } from "../context/AuthContext";
import * as cls from "../styles/classes";

function SidebarLayout({ children, title, subtitle }) {
  const { user, logout, isStaff } = useAuth();
  const [isCollapsed, setIsCollapsed] = useState(false);

  const navClass = ({ isActive }) =>
    `block px-3 py-2 rounded-lg font-heading font-bold text-base transition duration-200 ${
      isActive ? "bg-navy text-white" : "text-cornflower hover:bg-navy hover:text-white"
    }`;

  return (
    <div className="min-h-screen bg-alabaster flex">
      <aside
        className={`fixed left-0 top-0 bottom-0 bg-sapphire text-white flex flex-col shrink-0 transition-all duration-300 ${
          isCollapsed ? "w-16" : "w-60"
        }`}
      >
        <div className="px-5 py-6 border-b border-navy">
          <div className="flex items-start justify-between gap-2">
            {!isCollapsed && (
              <div className="flex flex-col">
                <span className="text-l font-heading font-bold tracking-wide">APPC ChatBot</span>
                <span className="text-sm text-cornflower">Gettysburg College</span>
              </div>
            )}
            <button
              type="button"
              onClick={() => setIsCollapsed((prev) => !prev)}
              className="rounded-md border border-navy px-2 py-1 text-cornflower hover:bg-navy hover:text-white transition"
              aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {isCollapsed ? <FiChevronRight className="w-4 h-4" /> : <FiChevronLeft className="w-4 h-4" />}
            </button>
          </div>
          {!isCollapsed && (
            <div className="mt-4 text-xs text-cornflower">
              {user ? (
                <>
                  Welcome <span className="font-bold text-white">{user.first_name} {user.last_name}</span>
                </>
              ) : (
                <>Browse as a guest on campus</>
              )}
            </div>
          )}
        </div>

        {/* Nav */}
        <nav className={`flex-1 px-3 py-5 space-y-1 ${isCollapsed ? "text-center" : ""}`}>
          <NavLink to="/chat" className={navClass} title={isCollapsed ? "Chat" : undefined}>
            {isCollapsed ? <FiMessageSquare className="inline-block w-5 h-5" /> : "Chat"}
          </NavLink>
          <NavLink to="/search" className={navClass} title={isCollapsed ? "Search documents" : undefined}>
            {isCollapsed ? <FiSearch className="inline-block w-5 h-5" /> : "Search"}
          </NavLink>
          {isStaff && (
            <NavLink to="/upload" className={navClass} title={isCollapsed ? "Upload documents" : undefined}>
              {isCollapsed ? <FiUpload className="inline-block w-5 h-5" /> : "Upload"}
            </NavLink>
          )}
        </nav>

        {/* Auth action */}
        <div className="px-4 py-4 border-t border-navy">
          {user ? (
            <button
              type="button"
              className={cls.btnPrimary}
              onClick={logout}
              title={isCollapsed ? "Log out" : undefined}
            >
              {isCollapsed ? <FiLogOut className="inline-block w-5 h-5" /> : "Logout"}
            </button>
          ) : (
            <NavLink to="/login" className={cls.btnPrimary} title={isCollapsed ? "Log in" : undefined}>
              {isCollapsed ? <FiLogIn className="inline-block w-5 h-5" /> : "Login"}
            </NavLink>
          )}
        </div>

      </aside>

      {/* Main */}
      <main
        className={`flex-1 flex flex-col min-w-0 min-h-screen transition-all duration-300 ${
          isCollapsed ? "ml-16" : "ml-60"
        }`}
      >
        <div className="flex-1 min-h-0 overflow-auto px-8 py-6">
          {title && <h1 className="font-heading font-bold text-delta text-navy mb-1">{title}</h1>}
          {subtitle && <p className="font-body text-eta text-grey mb-4">{subtitle}</p>}
          {children}
        </div>
      </main>
    </div>
  );
}

export default SidebarLayout;