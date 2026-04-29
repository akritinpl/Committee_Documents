import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Auth from "./pages/Auth";
import Signup from "./pages/Signup";
import ResetPassword from "./pages/ResetPassword";
import Chat from "./pages/Chat";
import Upload from "./pages/upload";
import Search from "./pages/Search";
import CostDashboard from "./pages/CostDashboard";
import MainPage from "./pages/MainPage";
import { useAuth } from "./context/AuthContext";
import {ToastContainer} from "react-toastify";
import { useEffect, useState } from "react";
import api from './api';

function App() {
  const { user, isStaff, authReady } = useAuth();
  const [onCampus, setOnCampus] = useState(null);  // null = still checking

  useEffect(() => {
    api.checkOnCampus()
      .then(status => setOnCampus(status))
      .catch(() => setOnCampus(false));
  }, []);


  // still checking IP — show nothing until we know
  if (onCampus === null || !authReady) {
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
        <Route path="/" element={<MainPage onCampus={onCampus} />}>
          <Route
            index
            element={
              user
                ? <Navigate to="chat" replace />
                : onCampus
                  ? <Navigate to="search" replace />
                  : <Navigate to="/login" replace />
            }
          />
          <Route path="chat" element={<Chat />} />
          <Route path="costs" element={isStaff ? <CostDashboard /> : <Navigate to="/chat" replace />} />
          <Route path="search" element={<Search />} />
          <Route
            path="upload"
            element={user ? <Upload /> : <Navigate to="/login" replace />}
          />
        </Route>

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
      </Routes>
    </BrowserRouter>
    <ToastContainer position='top-right' autoClose={3000}/>
    </>
  );
}
      
export default App;
