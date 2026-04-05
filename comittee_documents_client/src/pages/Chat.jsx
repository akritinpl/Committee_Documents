import React, { useState, useRef, useEffect } from "react";
import SidebarLayout from "../components/SidebarLayout";
import ReactMarkdown from "react-markdown";
import api from "../api";
import { useAuth } from "../context/AuthContext";

export default function Chat() {
  const { token } = useAuth();
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const messagesEndRef = useRef(null);
  const editInputRef = useRef(null);
  const abortControllerRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Load sessions whenever the token becomes available
  useEffect(() => {
    if (token) loadSessions();
  }, [token]);

  // Reset chat state on mount
  useEffect(() => {
    handleNewChat();
  }, []);

  // Focus the rename input when it appears
  useEffect(() => {
    if (editingId) editInputRef.current?.focus();
  }, [editingId]);

  const loadSessions = async () => {
    try {
      const { data } = await api.getSessions(token);
      setSessions(data);
    } catch (error) {
      console.error("Failed to load sessions:", error);
    }
  };

  const handleNewChat = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsLoading(false);
    setMessages([]);
    setInputValue("");
    setSessionId(null);
  };

  const handleDeleteSession = async () => {
    const id = confirmDeleteId;
    setConfirmDeleteId(null);
    try {
      await api.deleteSession(id, token);
      setSessions((prev) => prev.filter((s) => s.session_id !== id));
      if (id === sessionId) handleNewChat();
    } catch (error) {
      console.error("Failed to delete session:", error);
    }
  };

  const handleSelectSession = async (id) => {
    if (id === sessionId) return;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsLoading(false);
    setMessages([]);
    setInputValue("");
    setSessionId(id);
    try {
      const { data } = await api.getSessionMessages(id, token);
      setMessages(data);
    } catch (error) {
      console.error("Failed to load session messages:", error);
    }
  };

  const handleStartRename = (session) => {
    setEditingId(session.session_id);
    setEditingTitle(session.title);
  };

  const handleRename = async (id) => {
    const title = editingTitle.trim();
    if (!title) { setEditingId(null); return; }
    try {
      await api.renameSession(id, title, token);
      setSessions((prev) =>
        prev.map((s) => s.session_id === id ? { ...s, title } : s)
      );
    } catch (error) {
      console.error("Failed to rename session:", error);
    } finally {
      setEditingId(null);
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!inputValue.trim()) return;

    const userMessage = { role: "user", content: inputValue };
    setMessages((prev) => [...prev, userMessage]);
    setInputValue("");
    setIsLoading(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const { data } = await api.sendChatQuery(
        { query: userMessage.content, session_id: sessionId },
        token,
        controller.signal
      );

      if (data.session_id) setSessionId(data.session_id);

      if (data.session_id) {
        setSessions((prev) => {
          const exists = prev.some((s) => s.session_id === data.session_id);
          if (!exists) {
            // First message — add session to sidebar (cap at 10)
            const newSession = { session_id: data.session_id, title: data.session_title || "New Chat" };
            return [newSession, ...prev].slice(0, 10);
          }
          if (data.session_title) {
            return prev.map((s) =>
              s.session_id === data.session_id ? { ...s, title: data.session_title } : s
            );
          }
          return prev;
        });
      }

      setMessages((prev) => [
        ...prev,
        { role: "ai", content: data.answer, sources: data.sources },
      ]);
    } catch (error) {
      if (error.name === "AbortError") return;
      console.error("Error calling chat API:", error);
      setMessages((prev) => [
        ...prev,
        { role: "ai", content: "**Error:** Could not connect to the document server." },
      ]);
    } finally {
      if (!controller.signal.aborted) setIsLoading(false);
    }
  };

  return (
    <SidebarLayout
      title="Chat"
      subtitle="Ask questions about committee documents using the APPC ChatBot."
    >
      <div className="w-full flex-1 h-[calc(100vh-7rem)] max-h-[900px] flex gap-4">

        {/* Sessions Sidebar */}
        {sessions.length > 0 && (
        <aside className="w-52 shrink-0 flex flex-col">
          <div className="px-1 pt-[17px] pb-3 flex items-center justify-between">
            <span className="text-xs font-semibold text-grey uppercase tracking-wider">Previous chats</span>
            <div className="relative group/newchat">
              <button
                onClick={handleNewChat}
                className="w-6 h-6 flex items-center justify-center rounded-md text-grey hover:text-navy hover:bg-white transition-colors text-lg leading-none"
              >
                +
              </button>
              <span className="pointer-events-none absolute right-0 top-full mt-1 px-2 py-1 text-xs bg-navy text-white rounded whitespace-nowrap opacity-0 group-hover/newchat:opacity-100 transition-opacity">
                New chat
              </span>
            </div>
          </div>
          <ul className="flex-1 overflow-y-auto space-y-0.5">
            {sessions.map((s) => {
              const isActive = s.session_id === sessionId;
              return (
                <li key={s.session_id} className="group">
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
                      className="w-full px-3 py-2.5 text-sm text-navy bg-white rounded-lg outline-none border border-orange-300 shadow-sm"
                    />
                  ) : (
                    <div className={`flex items-center gap-2 rounded-lg px-2 py-2 transition-colors ${
                      isActive ? "bg-white shadow-sm border-l-2 border-orange-500" : "hover:bg-white border-l-2 border-transparent"
                    }`}>
                      <button
                        onClick={() => handleSelectSession(s.session_id)}
                        onDoubleClick={() => handleStartRename(s)}
                        className={`flex-1 min-w-0 text-left text-sm truncate transition-colors ${
                          isActive ? "text-navy font-medium" : "text-grey group-hover:text-navy"
                        }`}
                        title={`${s.title}\nDouble-click to rename`}
                      >
                        {s.title}
                      </button>
                      <button
                        onClick={() => setConfirmDeleteId(s.session_id)}
                        title="Delete chat"
                        className="shrink-0 opacity-0 group-hover:opacity-100 transition-opacity p-0.5 rounded text-silver hover:text-red-500"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
                        </svg>
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </aside>
        )}

        {/* Main Chat Area */}
        <section className="flex-1 bg-white rounded-xl shadow-sm border border-gray-200 flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 bg-white z-10 shrink-0">
            <p className="text-sm text-gray-500">
              Start a conversation with the chatbot to get answers from
              uploaded committee documents.
            </p>
          </div>

          {/* Scrollable Message List */}
          <div className="flex-1 px-5 py-4 overflow-y-auto space-y-4">

            {messages.length === 0 ? (
              <div className="h-full rounded-lg bg-gray-50 border border-dashed border-gray-200 flex items-center justify-center text-sm text-gray-400 px-6 text-center">
                Ask a question like "When was MATH 111 approved?"
              </div>
            ) : (
              messages.map((msg, index) => (
                <div
                  key={index}
                  className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[75%] p-4 rounded-xl shadow-sm text-sm ${msg.role === "user"
                        ? "bg-blue-50 text-blue-950 border border-blue-100"
                        : "bg-white text-gray-700 border border-gray-200"
                      }`}
                  >
                    {/* Render Markdown Content */}
                    <div className="prose prose-sm max-w-none prose-p:leading-relaxed prose-a:text-orange-500">
                      <ReactMarkdown>{msg.content}</ReactMarkdown>
                    </div>

                    {/* Source Chips for AI Messages */}
                    {msg.sources && msg.sources.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-gray-100">
                        <span className="text-xs font-semibold text-gray-400 mb-2 block uppercase tracking-wider">
                          Sources
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {msg.sources.map((source) => (
                            <a
                              key={source.id}
                              href={source.file_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center px-2 py-1 rounded bg-orange-50 text-orange-600 border border-orange-100 hover:bg-orange-100 hover:border-orange-200 text-xs font-medium transition-colors"
                              title={`Meeting Date: ${source.meeting_date}`}
                            >
                              [{source.id}] {source.filename}
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}

            {/* Loading Indicator */}
            {isLoading && (
              <div className="flex justify-start">
                <div className="bg-white border border-gray-200 p-4 rounded-xl shadow-sm flex items-center gap-3">
                  <div className="flex space-x-1">
                    <div className="w-2 h-2 bg-orange-400 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                    <div className="w-2 h-2 bg-orange-400 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                    <div className="w-2 h-2 bg-orange-400 rounded-full animate-bounce"></div>
                  </div>
                  <span className="text-sm text-gray-400 italic">
                    Searching archives...
                  </span>
                </div>
              </div>
            )}

            {/* Invisible div to scroll to */}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Form */}
          <form
            onSubmit={handleSendMessage}
            className="px-5 py-4 border-t border-gray-100 flex gap-3 bg-white z-10 shrink-0"
          >
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              disabled={isLoading}
              placeholder="Ask a question about APPC or committee documents..."
              className="flex-1 px-4 py-3 rounded-lg border border-gray-200 bg-gray-50 text-sm text-blue-950 placeholder-gray-300 outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 focus:bg-white transition disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={isLoading || !inputValue.trim()}
              className="px-6 py-3 bg-orange-500 hover:bg-orange-600 active:scale-[0.98] text-white rounded-lg font-medium text-sm transition-all shadow-sm shadow-orange-200 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span>Send</span>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M22 2L11 13" />
                <path d="M22 2l-7 20-4-9-9-4 20-7z" />
              </svg>
            </button>
          </form>
        </section>
      </div>

      {/* Delete confirmation modal */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
          <div className="bg-white rounded-xl shadow-lg p-6 w-80 flex flex-col gap-4">
            <p className="text-sm text-navy font-bold">Delete this chat?</p>
            <p className="text-xs text-grey">This conversation will be permanently removed.</p>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setConfirmDeleteId(null)}
                className="px-4 py-2 text-sm rounded-lg border border-silver text-grey hover:bg-alabaster transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteSession}
                className="px-4 py-2 text-sm rounded-lg bg-red-500 hover:bg-red-600 text-white transition-colors"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </SidebarLayout>
  );
}
