import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Auth from "./pages/Auth";
import Signup from "./pages/Signup";
import ResetPassword from "./pages/ResetPassword";
import Chat from "./pages/Chat";
import Upload from "./pages/upload";
import Search from "./pages/Search";
import { useAuth } from "./context/AuthContext";
import {ToastContainer} from "react-toastify";

function App() {
  const { user } = useAuth();

  return (
    <>
    <BrowserRouter>
      <Routes>
        {/* Root: send logged-in users to chat, others to login */}
        <Route
          path="/"
          element={
            user ? <Navigate to="/chat" replace /> : <Navigate to="/login" replace />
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
          element={user ? <Search /> : <Navigate to="/login" />}
        />
      </Routes>
    </BrowserRouter>
    <ToastContainer position='top-right' autoClose={3000}/>
    </>
  );
}

export default App;