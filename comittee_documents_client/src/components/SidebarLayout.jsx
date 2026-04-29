import { useState } from "react";
import { NavLink } from "react-router-dom";
import { MdCalculate } from "react-icons/md";
import {
  FiChevronLeft,
  FiChevronRight,
  FiEdit2,
  FiLogIn,
  FiLogOut,
  FiSearch,
  FiUpload,
} from "react-icons/fi";
import { useAuth } from "../context/AuthContext";
import { useChatSidebar } from "../context/ChatSidebarContext";
import { useChatWorkspace } from "../context/ChatWorkspaceContext";
import * as cls from "../styles/classes";

function SidebarLayout({ children, title, subtitle }) {
  const { user, logout, isStaff } = useAuth();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const { setHistoryMountEl } = useChatSidebar();
  const { handleNewChat } = useChatWorkspace();

  const navClass = ({ isActive }) =>
    `block px-3 py-2 rounded-lg font-heading font-bold text-base transition duration-200 ${
      isActive ? "bg-navy text-white" : "text-cornflower hover:bg-navy hover:text-white"
    }`;

  /** Collapsed rail: same compose icon as expanded “New chat”; logged-in users run handleNewChat (clears thread). */
  const collapsedNewChatClass =
    "block w-full px-3 py-2 rounded-lg font-heading font-bold text-base transition duration-200 text-cornflower hover:bg-navy hover:text-white";

  return (
    <div className="min-h-screen bg-alabaster flex">
      <aside
        className={`fixed left-0 top-0 bottom-0 z-40 flex shrink-0 flex-col overflow-x-hidden overflow-y-auto bg-sapphire text-white transition-[width] duration-300 ease-in-out motion-reduce:transition-none ${
          isCollapsed ? "w-16" : "w-60"
        }`}
      >
        <div
          className={`shrink-0 border-b border-navy transition-[padding] duration-300 ease-in-out motion-reduce:transition-none ${
            isCollapsed ? "px-2 py-4" : "px-5 py-6"
          }`}
        >
          <div
            className={`flex items-start gap-2 ${isCollapsed ? "justify-center" : "justify-between"}`}
          >
            {!isCollapsed && (
              <div className="min-w-0 flex-1">
                <div className="flex flex-col">
                  <span className="text-l font-heading font-bold tracking-wide">APPC ChatBot</span>
                  <span className="text-sm text-cornflower">Gettysburg College</span>
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={() => setIsCollapsed((prev) => !prev)}
              className="shrink-0 rounded-md border border-navy px-2 py-1 text-cornflower transition-colors hover:bg-navy hover:text-white"
              aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {isCollapsed ? <FiChevronRight className="w-4 h-4" /> : <FiChevronLeft className="w-4 h-4" />}
            </button>
          </div>
          <div
            className={`overflow-hidden text-xs text-cornflower transition-[opacity,max-height,margin] duration-200 ease-out motion-reduce:transition-none ${
              isCollapsed ? "mt-0 max-h-0 opacity-0" : "mt-4 max-h-24 opacity-100"
            }`}
            aria-hidden={isCollapsed}
          >
            {user ? (
              <>
                Welcome <span className="font-bold text-white">{user.first_name} {user.last_name}</span>
              </>
            ) : (
              <>Browse as a guest on campus</>
            )}
          </div>
        </div>

        {/* Nav: portal (expanded) or icon stack (collapsed) */}
        <nav
          className={`flex min-h-0 flex-1 flex-col gap-1 px-3 py-5 transition-[padding] duration-300 ease-in-out motion-reduce:transition-none ${
            isCollapsed ? "text-center" : ""
          }`}
        >
          <div
            ref={setHistoryMountEl}
            id="chat-sidebar-mount"
            className={
              isCollapsed
                ? "hidden"
                : "flex min-h-0 flex-1 flex-col overflow-hidden transition-opacity duration-200 ease-out motion-reduce:transition-none"
            }
            aria-hidden={isCollapsed}
          />
          {isCollapsed ? (
            <>
              {user ? (
                <button
                  type="button"
                  onClick={handleNewChat}
                  className={collapsedNewChatClass}
                  title="New chat"
                  aria-label="New chat"
                >
                  <FiEdit2 className="inline-block w-5 h-5" />
                </button>
              ) : (
                <NavLink to="/chat" className={navClass} title="New chat" aria-label="New chat">
                  <FiEdit2 className="inline-block w-5 h-5" />
                </NavLink>
              )}
              <NavLink to="/search" className={navClass} title="Search documents">
                <FiSearch className="inline-block w-5 h-5" />
              </NavLink>
              {isStaff && (
                <NavLink to="/upload" className={navClass} title="Upload documents">
                  <FiUpload className="inline-block w-5 h-5" />
                </NavLink>
              )}
              <div className="min-h-0 flex-1" aria-hidden />
            </>
          ) : null}
        </nav>

        {/* Auth action */}
        <div className="px-4 py-4 border-t border-navy">
          {user ? (
            <>
              {isStaff && (
                <NavLink
                  to="/costs"
                  className={`mb-2 flex items-center justify-center rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                    isCollapsed
                      ? "text-cornflower hover:bg-navy hover:text-white"
                      : "text-cornflower hover:bg-navy hover:text-white"
                  }`}
                  title={isCollapsed ? "Cost Estimator" : undefined}
                >
                  {isCollapsed ? <MdCalculate size={20} className="inline-block shrink-0" /> : "Cost Estimator"}
                </NavLink>
              )}
              <button
                type="button"
                className={cls.btnPrimary}
                onClick={logout}
                title={isCollapsed ? "Log out" : undefined}
              >
                {isCollapsed ? <FiLogOut className="inline-block w-5 h-5" /> : "Logout"}
              </button>
            </>
          ) : (
            <NavLink to="/login" className={cls.btnPrimary} title={isCollapsed ? "Log in" : undefined}>
              {isCollapsed ? <FiLogIn className="inline-block w-5 h-5" /> : "Login"}
            </NavLink>
          )}
        </div>

      </aside>

      {/* Main */}
      <main
        className={`flex min-h-screen min-w-0 flex-1 flex-col transition-[margin] duration-300 ease-in-out motion-reduce:transition-none ${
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