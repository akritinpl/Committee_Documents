import { Outlet, Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import SidebarLayout from "../components/SidebarLayout";

export default function MainPage({ onCampus }) {
  const { user } = useAuth();

  if (!user && !onCampus) {
    return <Navigate to="/login" replace />;
  }

  return (
    <SidebarLayout>
      <Outlet />
    </SidebarLayout>
  );
}
