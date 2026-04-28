import React, { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";
import api from "../api";
import { useAuth } from "../context/AuthContext";



function preprocessCitations(content) {
  return content.replace(/\[(\d+(?:,\s*\d+)*)\]/g, (_, nums) =>
    nums.split(/,\s*/).map(n => `[${n}](#cite-${n})`).join(', ')
  );
}



export default function Chat() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { token } = useAuth();
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [pendingAnimateNextAi, setPendingAnimateNextAi] = useState(false);
  const [animatingIndex, setAnimatingIndex] = useState(null);
  const [animatedChars, setAnimatedChars] = useState(0);

  const messagesEndRef = useRef(null);
  const editInputRef = useRef(null);
  const abortControllerRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Keep the newest animated text in view while it's typing.
  useEffect(() => {
    if (animatingIndex !== null) {
      scrollToBottom();
    }
  }, [animatedChars, animatingIndex]);

  // Start animation only for newly generated AI messages (not loaded history).
  useEffect(() => {
    if (!pendingAnimateNextAi || messages.length === 0) return;
    const lastIndex = messages.length - 1;
    if (messages[lastIndex]?.role !== "ai") return;

    setAnimatingIndex(lastIndex);
    setAnimatedChars(0);
    setPendingAnimateNextAi(false);
  }, [messages, pendingAnimateNextAi]);

  // Typewriter animation loop for the currently animating AI message.
  useEffect(() => {
    if (animatingIndex === null) return;

    const fullText = messages[animatingIndex]?.content || "";
    if (animatedChars >= fullText.length) {
      setAnimatingIndex(null);
      return;
    }

    const step =
      fullText.length > 1600 ? 8 :
        fullText.length > 900 ? 6 :
          fullText.length > 500 ? 4 : 2;

    const timer = setTimeout(() => {
      setAnimatedChars((prev) => Math.min(prev + step, fullText.length));
    }, 10);

    return () => clearTimeout(timer);
  }, [animatingIndex, animatedChars, messages]);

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
    setPendingAnimateNextAi(false);
    setAnimatingIndex(null);
    setAnimatedChars(0);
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
    setPendingAnimateNextAi(false);
    setAnimatingIndex(null);
    setAnimatedChars(0);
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
    if (!inputValue.trim() || isLoading) return;

    const isNewSession = !sessionId;
    const userMessage = { role: "user", content: inputValue };
    setPendingAnimateNextAi(true);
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

      // Sync sidebar from DB on the first message of a new session
      if (isNewSession && data.session_id) {
        await loadSessions();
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


  if (!user) {
    return (
      <div className="mx-auto max-w-3xl py-10">
        <div className="rounded-3xl border border-silver bg-white p-10 text-center shadow-sm">
          <h1 className="text-2xl font-heading font-bold text-navy mb-3">Chat</h1>
          <p className="text-sm text-grey mb-6">
            Please log in to use the APPC ChatBot and ask questions about committee documents.
          </p>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className={"px-5 py-3 bg-G_orange hover:bg-orange-600 text-white rounded-lg font-semibold transition"}
          >
            Login to Chat
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="w-full flex-1 h-[calc(100vh-3rem)] min-h-0 flex gap-4 overflow-hidden">

        {/* Sessions Sidebar */}
        {sessions.length > 0 && (
          <aside className="w-64 shrink-0 flex flex-col">
            <div className="px-1 pt-[17px] pb-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-grey uppercase tracking-wider">Previous chats</span>
              <button
                onClick={handleNewChat}
                className="px-3 py-1 text-xs font-semibold rounded-lg border border-G_orange text-G_orange bg-white hover:bg-orange-200 hover:text-orange-400 transition-colors"
              >
                New chat
              </button>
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
                      <div className={`flex items-center gap-2 rounded-lg px-2 py-2 transition-colors overflow-hidden ${isActive ? "bg-white shadow-sm border-l-2 border-G_orange" : "hover:bg-white border-l-2 border-transparent"
                        }`}>
                        <button
                          onClick={() => handleSelectSession(s.session_id)}
                          onDoubleClick={() => handleStartRename(s)}
                          className={`flex-1 min-w-0 text-left text-sm line-clamp-2 transition-colors ${isActive ? "text-navy font-medium" : "text-grey group-hover:text-navy"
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
                            <polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6" /><path d="M14 11v6" /><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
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
        <section className="flex-1 min-h-0 bg-white rounded-xl shadow-sm border border-gray-200 flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 bg-white z-10 shrink-0">
            <p className="text-sm text-gray-500">
              Start a conversation with the chatbot to get answers from
              uploaded committee documents.
            </p>
          </div>

          {/* Scrollable Message List */}
          <div className="flex-1 min-h-0 px-5 py-4 overflow-y-auto space-y-4">

            {messages.length === 0 ? (
              <div className="h-full rounded-lg bg-gray-50 border border-dashed border-gray-200 flex items-center justify-center text-sm text-gray-400 px-6 text-center">
                Ask a question like "When was MATH 111 approved?"
              </div>
            ) : (
              messages.map((msg, index) => (
                (() => {
                  const isNewestMessage = index === messages.length - 1;
                  const shouldHoldForAnimationStart =
                    msg.role === "ai" &&
                    isNewestMessage &&
                    pendingAnimateNextAi &&
                    animatingIndex === null;

                  const renderedContent =
                    shouldHoldForAnimationStart
                      ? ""
                      : msg.role === "ai" && index === animatingIndex
                        ? msg.content.slice(0, animatedChars)
                        : msg.content;

                  return (
                    <div
                      key={index}
                      className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[85%] p-5 rounded-xl shadow-sm text-sm ${msg.role === "user"
                          ? "bg-blue-50 text-blue-950 border border-blue-100"
                          : "bg-white text-gray-700 border border-gray-200"
                          }`}
                      >
                        {/* Render Markdown Content */}
                        <div className={`max-w-none overflow-x-auto ${msg.role === "user"
                          ? "text-[1rem] leading-7"
                          : "prose prose-base max-w-none prose-p:leading-relaxed prose-a:text-G_orange prose-table:w-full prose-table:border-collapse prose-table:border prose-table:border-black prose-th:border prose-th:border-black prose-th:bg-alabaster prose-th:text-navy prose-th:text-base prose-th:p-3 prose-td:border prose-td:border-black prose-td:text-base prose-td:p-3 prose-td:align-top"
                          }`}>
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            rehypePlugins={[rehypeRaw]}
                            components={{
                              h1: ({ children }) => (
                                <h2 className="text-xl font-bold text-navy mt-4 mb-2">{children}</h2>
                              ),
                              h2: ({ children }) => (
                                <h2 className="text-lg font-bold text-navy mt-4 mb-2">{children}</h2>
                              ),
                              h3: ({ children }) => (
                                <h3 className="text-base font-semibold text-navy mt-3 mb-2">{children}</h3>
                              ),
                              ul: ({ children }) => (
                                <ul className="list-disc pl-6 my-3 space-y-2">{children}</ul>
                              ),
                              ol: ({ children }) => (
                                <ol className="list-decimal pl-6 my-3 space-y-2">{children}</ol>
                              ),
                              li: ({ children }) => (
                                <li className="leading-7">{children}</li>
                              ),
                              a: ({ href, children }) => {
                                const citeMatch = href?.match(/^#cite-(\d+)$/);
                                if (citeMatch) {
                                  const num = parseInt(citeMatch[1]);
                                  const source = msg.sources?.find(s => s.id === num);
                                  if (source) {
                                    return (
                                      <span className="relative group inline-block">
                                        <a
                                          href={source.file_url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="text-G_orange font-semibold text-xs align-super no-underline hover:text-orange-600"
                                        >
                                          [{num}]
                                        </a>
                                        <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 px-2 py-1 bg-gray-800 text-white text-xs rounded whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none z-10 transition-opacity">
                                          {source.filename}
                                        </span>
                                      </span>
                                    );
                                  }
                                  return <sup>[{num}]</sup>;
                                }
                                return <a href={href} target="_blank" rel="noopener noreferrer" className="text-G_orange hover:underline">{children}</a>;
                              }
                            }}
                          >
                            {preprocessCitations(
                              renderedContent
                            )}
                          </ReactMarkdown>
                        </div>
                      </div>
                    </div>
                  );
                })()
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
              title="Send message"
              className="px-6 py-3 bg-G_orange hover:bg-orange-600 active:scale-[0.98] text-white rounded-lg font-medium text-sm transition-all shadow-sm shadow-orange-200 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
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
                className="px-4 py-2 text-sm rounded-lg bg-G_orange hover:bg-red-600 text-white transition-colors"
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
