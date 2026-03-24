import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useEffect, useState } from "react";
import Auth from "./pages/Auth";
import Signup from "./pages/Signup";
import ResetPassword from "./pages/ResetPassword";
import { useAuth } from './context/AuthContext';
import Search from "./pages/Search";
import Chat from "./pages/Chat";

// Server side validation
function App() {
  const { user } = useAuth();
  const [onCampus, setOnCampus] = useState(null);  // null = still checking

  useEffect(() => {
    fetch('/api/checkip/')
      .then(res => res.json())
      .then(data => setOnCampus(data.on_campus))
      .catch(() => setOnCampus(false));
}, []);

  // still checking IP — show nothing until we know
  if (onCampus === null) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <p>Loading...</p>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Routes>

        {/* Root redirect logic:
            - logged in           → /chat
            - on campus, no login → /search (can browse documents)
            - off campus, no login → /login
        */}
        <Route
          path="/"
          element={
            user
              ? <Navigate to="/chat" replace />
              : onCampus
                ? <Navigate to="/search" replace />
                : <Navigate to="/login" replace />
          }
        />

        {/* Login: skip if already logged in */}
        <Route
          path="/login"
          element={user ? <Navigate to="/chat" replace /> : <Auth />}
        />

        {/* Signup: skip if already logged in */}
        <Route
          path="/signup"
          element={user ? <Navigate to="/chat" replace /> : <Signup />}
        />

        {/* Reset password: always accessible */}
        <Route path="/reset-password" element={<ResetPassword />} />

        {/* Search: accessible on campus with or without login
            Off campus users must log in first */}
        <Route
          path="/search"
          element={
            user || onCampus
              ? <Search />   
              : <Navigate to="/login" replace />
          }
        />

        {/* Chat: requires login */}
        <Route
          path="/chat"
          element={
            user
              ? <Chat />   
              : <Navigate to="/login" replace />
          }
        />

      </Routes>
    </BrowserRouter>
  );
}

export default App;