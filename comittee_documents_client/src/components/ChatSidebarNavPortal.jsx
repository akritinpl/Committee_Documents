import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  FiChevronDown,
  FiChevronUp,
  FiEdit2,
  FiSearch,
  FiUpload,
} from "react-icons/fi";
import { NavLink } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useChatSidebar } from "../context/ChatSidebarContext";
import { useChatWorkspace } from "../context/ChatWorkspaceContext";

const utilityNavClass = ({ isActive }) =>
  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors duration-200 ${
    isActive ? "bg-navy text-white" : "text-white/95 hover:bg-white/[0.08]"
  }`;

/** Same visual weight as an inactive nav row — not a “selected” pill (so Search/Upload stay the only route highlights). */
const newChatRowClass =
  "flex w-full shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-white/95 outline-none transition-colors duration-200 hover:bg-white/[0.08] focus-visible:ring-2 focus-visible:ring-white/25 active:scale-[0.99]";

/**
 * Renders the ChatGPT-style sidebar (New chat, Search, Upload, Recents) into SidebarLayout’s mount node.
 * Lives outside route outlets so it stays mounted on Search / Upload / Chat.
 */
export default function ChatSidebarNavPortal() {
  const { user, isStaff } = useAuth();
  const { historyMountEl, chatHistoryOpen, setChatHistoryOpen } = useChatSidebar();
  const {
    sessions,
    sessionId,
    handleNewChat,
    handleSelectSession,
    handleStartRename,
    handleRename,
    editingId,
    editingTitle,
    setEditingTitle,
    setEditingId,
    confirmDeleteId,
    setConfirmDeleteId,
    handleDeleteSession,
  } = useChatWorkspace();

  const editInputRef = useRef(null);

  useEffect(() => {
    if (editingId) editInputRef.current?.focus();
  }, [editingId]);

  const sidebar =
    historyMountEl &&
    createPortal(
      <div className="flex h-full min-h-0 flex-1 flex-col gap-1">
        {user ? (
          <button type="button" onClick={handleNewChat} className={newChatRowClass} title="Start a new conversation">
            <FiEdit2 className="h-4 w-4 shrink-0 opacity-90" aria-hidden />
            New chat
          </button>
        ) : (
          <NavLink to="/chat" className={utilityNavClass} title="Open chat (log in to save history)">
            <FiEdit2 className="h-4 w-4 shrink-0 opacity-90" aria-hidden />
            New chat
          </NavLink>
        )}

        <NavLink to="/search" className={utilityNavClass} title="Search committee documents">
          <FiSearch className="h-4 w-4 shrink-0 opacity-90" aria-hidden />
          Search
        </NavLink>

        {isStaff && (
          <NavLink to="/upload" className={utilityNavClass} title="Upload documents">
            <FiUpload className="h-4 w-4 shrink-0 opacity-90" aria-hidden />
            Upload
          </NavLink>
        )}

        <div className="my-5 shrink-0 border-t border-white/10 pt-5" aria-hidden />

        <button
          type="button"
          onClick={() => setChatHistoryOpen((o) => !o)}
          className="flex w-full shrink-0 items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-white/[0.06]"
          aria-expanded={chatHistoryOpen}
          aria-controls="chat-sidebar-history"
          aria-label={chatHistoryOpen ? "Collapse recent chats" : "Expand recent chats"}
        >
          <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-cornflower/80">
            Recents ({sessions.length})
          </span>
          {chatHistoryOpen ? (
            <FiChevronUp className="h-4 w-4 shrink-0 text-cornflower/90" aria-hidden />
          ) : (
            <FiChevronDown className="h-4 w-4 shrink-0 text-cornflower/90" aria-hidden />
          )}
        </button>

        {chatHistoryOpen && (
          <div
            id="chat-sidebar-history"
            className="flex min-h-0 flex-1 flex-col overflow-y-auto pt-1 pb-3"
          >
            {!user ? (
              <p className="px-1 text-xs leading-relaxed text-cornflower/90">
                Log in to save chats and see them here.
              </p>
            ) : sessions.length === 0 ? (
              <p className="px-1 text-xs leading-relaxed text-cornflower/90">
                No conversations yet. Use New chat to begin.
              </p>
            ) : (
              <ul className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-x-hidden pr-0.5 pb-2">
                {sessions.map((s) => {
                  const isActive = s.session_id === sessionId;
                  return (
                    <li key={s.session_id} className="group/hist">
                      {editingId === s.session_id ? (
                        <input
                          ref={editInputRef}
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onBlur={() => handleRename(s.session_id)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") handleRename(s.session_id);
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          className="w-full rounded-lg border border-G_orange bg-navy/95 px-3 py-2 text-sm text-white outline-none ring-1 ring-G_orange/40"
                        />
                      ) : (
                        <div
                          className={`flex items-center gap-1.5 rounded-lg border-l-[3px] px-2 py-2 transition-all duration-200 ease-out ${
                            isActive
                              ? "border-G_orange bg-white/[0.14] shadow-md shadow-black/20 ring-1 ring-white/15"
                              : "border-transparent bg-transparent shadow-sm shadow-transparent ring-0 ring-transparent hover:-translate-y-px hover:bg-white/[0.1] hover:shadow-lg hover:shadow-black/35 hover:ring-1 hover:ring-white/10"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleSelectSession(s.session_id)}
                            onDoubleClick={() => handleStartRename(s)}
                            className={`min-w-0 flex-1 truncate text-left text-sm font-normal transition-colors ${
                              isActive ? "text-white" : "text-alabaster group-hover/hist:text-white"
                            }`}
                            title={`${s.title}\nDouble-click to rename`}
                          >
                            {s.title}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(s.session_id)}
                            title="Delete chat"
                            className="shrink-0 rounded-md p-1 text-alabaster/70 opacity-100 transition-all hover:bg-red-500/20 hover:text-red-200 md:opacity-0 md:group-hover/hist:opacity-100"
                          >
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              width="12"
                              height="12"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <polyline points="3 6 5 6 21 6" />
                              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                              <path d="M10 11v6" />
                              <path d="M14 11v6" />
                              <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                            </svg>
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>,
      historyMountEl
    );

  return (
    <>
      {sidebar}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
          <div className="flex w-80 flex-col gap-4 rounded-xl bg-white p-6 shadow-lg">
            <p className="text-sm font-bold text-navy">Delete this chat?</p>
            <p className="text-xs text-grey">This conversation will be permanently removed.</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="rounded-lg border border-silver px-4 py-2 text-sm text-grey transition-colors hover:bg-alabaster"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteSession}
                className="rounded-lg bg-G_orange px-4 py-2 text-sm text-white transition-colors hover:bg-red-600"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
