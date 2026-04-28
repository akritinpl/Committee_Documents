import React, { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";
import api from "../api";
import { useAuth } from "../context/AuthContext";
import { useChatWorkspace } from "../context/ChatWorkspaceContext";



function preprocessCitations(content) {
  return content.replace(/\[(\d+(?:,\s*\d+)*)\]/g, (_, nums) =>
    nums.split(/,\s*/).map(n => `[${n}](#cite-${n})`).join(', ')
  );
}



export default function Chat() {
  const { user, token } = useAuth();
  const navigate = useNavigate();
  const {
    sessionId,
    setSessionId,
    messages,
    setMessages,
    loadSessions,
    abortControllerRef,
    sessionSwitchEpoch,
  } = useChatWorkspace();
  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [pendingAnimateNextAi, setPendingAnimateNextAi] = useState(false);
  const [animatingIndex, setAnimatingIndex] = useState(null);
  const [animatedChars, setAnimatedChars] = useState(0);
  const isTypingAnimationActive = pendingAnimateNextAi || animatingIndex !== null;

  const messagesEndRef = useRef(null);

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
      fullText.length > 1600 ? 4 :
      fullText.length > 900 ? 3 :
      fullText.length > 500 ? 2 : 1;

    const timer = setTimeout(() => {
      setAnimatedChars((prev) => Math.min(prev + step, fullText.length));
    }, 24);

    return () => clearTimeout(timer);
  }, [animatingIndex, animatedChars, messages]);

  // Sidebar / workspace switched session (or New chat) — stop send spinner and typewriter.
  useEffect(() => {
    setIsLoading(false);
    setPendingAnimateNextAi(false);
    setAnimatingIndex(null);
    setAnimatedChars(0);
    setInputValue("");
  }, [sessionSwitchEpoch]);

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!inputValue.trim() || isLoading || isTypingAnimationActive) return;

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
    <div className="flex h-[calc(100vh-3rem)] min-h-0 w-full flex-1 overflow-hidden">
        {/* Main Chat Area — full width */}
        <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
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
                    <div className={`max-w-none ${
                      msg.role === "user"
                        ? "text-[1rem] leading-7"
                        : "prose prose-base max-w-none prose-p:leading-relaxed prose-a:text-G_orange prose-table:w-full prose-table:border-collapse prose-table:border prose-table:border-silver prose-th:border prose-th:border-silver prose-th:bg-alabaster prose-th:text-navy prose-th:p-3 prose-td:border prose-td:border-silver prose-td:p-3 prose-td:align-top"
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
              disabled={isLoading || isTypingAnimationActive}
              placeholder="Ask a question about APPC or committee documents..."
              className="flex-1 px-4 py-3 rounded-lg border border-gray-200 bg-gray-50 text-sm text-blue-950 placeholder-gray-300 outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 focus:bg-white transition disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={isLoading || isTypingAnimationActive || !inputValue.trim()}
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
  );
}
