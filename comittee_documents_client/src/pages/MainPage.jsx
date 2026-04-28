import { Outlet, Navigate } from "react-router-dom";
import ChatSidebarNavPortal from "../components/ChatSidebarNavPortal";
import { useAuth } from "../context/AuthContext";
import { ChatSidebarProvider } from "../context/ChatSidebarContext";
import { ChatWorkspaceProvider } from "../context/ChatWorkspaceContext";
import SidebarLayout from "../components/SidebarLayout";

export default function MainPage({ onCampus }) {
  const { user } = useAuth();

  if (!user && !onCampus) {
    return <Navigate to="/login" replace />;
  }

  return (
    <ChatSidebarProvider>
      <ChatWorkspaceProvider>
        <ChatSidebarNavPortal />
        <SidebarLayout>
          <Outlet />
        </SidebarLayout>
      </ChatWorkspaceProvider>
    </ChatSidebarProvider>
  );
}
