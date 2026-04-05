import React, { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import api from "../api"; // Uses your teammate's API wrapper
import { useAuth } from "../context/AuthContext";

export default function Chat() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const messagesEndRef = useRef(null);

  // Auto-scroll to the newest message
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!inputValue.trim()) return;

    const userMessage = { role: "user", content: inputValue };
    setMessages((prev) => [...prev, userMessage]);
    setInputValue("");
    setIsLoading(true);

    try {
      // Call the endpoint via the api.js helper
      const { data } = await api.sendChatQuery({ query: userMessage.content });

      const aiMessage = {
        role: "ai",
        content: data.answer,
        sources: data.sources,
      };

      setMessages((prev) => [...prev, aiMessage]);
    } catch (error) {
      console.error("Error calling chat API:", error);
      setMessages((prev) => [
        ...prev,
        {
          role: "ai",
          content: "**Error:** Could not connect to the document server.",
        },
      ]);
    } finally {
      setIsLoading(false);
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
            className={"px-5 py-3 bg-orange-500 hover:bg-orange-600 text-white rounded-lg font-semibold transition"}
          >
            Login to Chat
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full flex-1 h-[calc(100vh-7rem)] max-h-[900px] flex flex-col">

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
                  className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"
                    }`}
                >
                  <div
                    className={`max-w-[75%] p-4 rounded-xl shadow-sm text-sm ${msg.role === "user"
                        ? "bg-blue-50 text-blue-950 border border-blue-100" // User style matching theme
                        : "bg-white text-gray-700 border border-gray-200"   // AI style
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
  );
}