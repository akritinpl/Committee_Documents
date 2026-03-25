import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Auth from "./pages/Auth";
import Signup from "./pages/Signup";
import ResetPassword from "./pages/ResetPassword";
import Chat from "./pages/Chat";
import Upload from "./pages/upload";
import Search from "./pages/Search";
import { useAuth } from "./context/AuthContext";
import {ToastContainer} from "react-toastify";
import { useEffect, useState } from "react";

function App() {
  const { user } = useAuth();
  const [onCampus, setOnCampus] = useState(null);  // null = still checking
  
  useEffect(() => {
    fetch('/authentication/v1/checkip/')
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
    <>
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

        {/* Auth pages: if already logged in, always go to chat */}
        <Route
          path="/login"
          element={user ? <Navigate to="/chat" replace /> : <Auth />}
        />

        <Route
          path="/signup"
          element={user ? <Navigate to="/chat" replace /> : <Signup />}
        />

        <Route path="/reset-password" element={<ResetPassword />} />
        <Route
          path="/chat"
          element={user ? <Chat /> : <Navigate to="/login" />}
        />
        <Route
          path="/upload"
          element={user ? <Upload /> : <Navigate to="/login" />}
        />
        <Route
          path="/search"
          element={user || onCampus ? <Search /> : <Navigate to="/login" replace />}
        />
      </Routes>
    </BrowserRouter>
    <ToastContainer position='top-right' autoClose={3000}/>
    </>
  );
}
      
export default App;
