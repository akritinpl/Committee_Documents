import { createContext, useContext, useMemo, useState, useCallback } from "react";

const ChatSidebarContext = createContext(null);

export function ChatSidebarProvider({ children }) {
  const [historyMountEl, setHistoryMountElState] = useState(null);
  const [chatHistoryOpen, setChatHistoryOpen] = useState(true);

  const setHistoryMountEl = useCallback((el) => {
    setHistoryMountElState((prev) => (prev === el ? prev : el));
  }, []);

  const value = useMemo(
    () => ({
      historyMountEl,
      setHistoryMountEl,
      chatHistoryOpen,
      setChatHistoryOpen,
    }),
    [historyMountEl, setHistoryMountEl, chatHistoryOpen]
  );

  return (
    <ChatSidebarContext.Provider value={value}>{children}</ChatSidebarContext.Provider>
  );
}

export function useChatSidebar() {
  const ctx = useContext(ChatSidebarContext);
  if (!ctx) {
    throw new Error("useChatSidebar must be used within ChatSidebarProvider");
  }
  return ctx;
}
