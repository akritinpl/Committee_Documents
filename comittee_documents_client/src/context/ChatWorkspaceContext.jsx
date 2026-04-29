import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import api from "../api";
import { useAuth } from "./AuthContext";

const ChatWorkspaceContext = createContext(null);

function pathIsChat(pathname) {
  return pathname === "/chat" || pathname.endsWith("/chat");
}

export function ChatWorkspaceProvider({ children }) {
  const { token } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const abortControllerRef = useRef(null);

  const [sessions, setSessions] = useState([]);
  const [sessionId, setSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  /** Bumped when the active session is changed from the sidebar so Chat can reset loading / animation state. */
  const [sessionSwitchEpoch, setSessionSwitchEpoch] = useState(0);

  const bumpSessionSwitch = useCallback(() => {
    setSessionSwitchEpoch((e) => e + 1);
  }, []);

  const loadSessions = useCallback(async () => {
    if (!token) return;
    try {
      const { data } = await api.getSessions(token);
      setSessions(data);
    } catch (error) {
      console.error("Failed to load sessions:", error);
    }
  }, [token]);

  // Keep session list fresh across Chat/Search/Upload route switches.
  useEffect(() => {
    if (token) loadSessions();
  }, [token, location.pathname, loadSessions]);

  const handleNewChat = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    bumpSessionSwitch();
    setMessages([]);
    setSessionId(null);
    navigate("/chat");
  }, [navigate, bumpSessionSwitch]);

  const handleDeleteSession = useCallback(async () => {
    const id = confirmDeleteId;
    setConfirmDeleteId(null);
    if (!id || !token) return;
    try {
      await api.deleteSession(id, token);
      setSessions((prev) => prev.filter((s) => s.session_id !== id));
      if (id === sessionId) {
        bumpSessionSwitch();
        setSessionId(null);
        setMessages([]);
      }
    } catch (error) {
      console.error("Failed to delete session:", error);
    }
  }, [confirmDeleteId, token, sessionId, bumpSessionSwitch]);

  const handleSelectSession = useCallback(
    async (id) => {
      if (id === sessionId && pathIsChat(location.pathname)) return;
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      bumpSessionSwitch();
      setMessages([]);
      setSessionId(id);
      navigate("/chat");
      try {
        const { data } = await api.getSessionMessages(id, token);
        setMessages(data);
      } catch (error) {
        console.error("Failed to load session messages:", error);
        setMessages([]);
      }
    },
    [sessionId, location.pathname, token, navigate, bumpSessionSwitch]
  );

  const handleStartRename = useCallback((session) => {
    setEditingId(session.session_id);
    setEditingTitle(session.title);
  }, []);

  const handleRename = useCallback(
    async (id) => {
      const title = editingTitle.trim();
      if (!title) {
        setEditingId(null);
        return;
      }
      try {
        await api.renameSession(id, title, token);
        setSessions((prev) =>
          prev.map((s) => (s.session_id === id ? { ...s, title } : s))
        );
      } catch (error) {
        console.error("Failed to rename session:", error);
      } finally {
        setEditingId(null);
      }
    },
    [editingTitle, token]
  );

  const value = useMemo(
    () => ({
      sessions,
      setSessions,
      sessionId,
      setSessionId,
      messages,
      setMessages,
      loadSessions,
      handleNewChat,
      handleSelectSession,
      handleDeleteSession,
      handleStartRename,
      handleRename,
      editingId,
      editingTitle,
      setEditingTitle,
      setEditingId,
      confirmDeleteId,
      setConfirmDeleteId,
      abortControllerRef,
      sessionSwitchEpoch,
    }),
    [
      sessions,
      sessionId,
      messages,
      loadSessions,
      handleNewChat,
      handleSelectSession,
      handleDeleteSession,
      handleStartRename,
      handleRename,
      editingId,
      editingTitle,
      confirmDeleteId,
      sessionSwitchEpoch,
    ]
  );

  return (
    <ChatWorkspaceContext.Provider value={value}>
      {children}
    </ChatWorkspaceContext.Provider>
  );
}

export function useChatWorkspace() {
  const ctx = useContext(ChatWorkspaceContext);
  if (!ctx) {
    throw new Error("useChatWorkspace must be used within ChatWorkspaceProvider");
  }
  return ctx;
}
