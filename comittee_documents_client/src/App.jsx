import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Auth from "./pages/Auth";
import Signup from "./pages/Signup";
import ResetPassword from "./pages/ResetPassword";
import { useAuth } from './context/AuthContext';

function App() {
  const { user } = useAuth();

  return (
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
        <Route path="/chat" element={
          user ? <h1>Welcome {user.first_name}!</h1> : <Navigate to="/login" />
        } />
      </Routes>
    </BrowserRouter>
  );
}

export default App;