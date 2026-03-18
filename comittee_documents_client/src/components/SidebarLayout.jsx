import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useEffect, useState } from "react";
import api from "../api";

function SidebarLayout({ children, title, subtitle }) {
  const location = useLocation();
  const { user, logout} = useAuth();


  const isActive = (path) =>
    location.pathname === path
      ? "bg-blue-900 text-white"
      : "text-gray-200 hover:bg-blue-900/70 hover:text-white";
  if (!user) {
    return null;
  }

  console.log()

  return (
    <div className="min-h-screen bg-gray-100 flex">
      <aside className="fixed left-0 top-0 bottom-0 w-60 bg-blue-950 text-white flex flex-col shrink-0">
        <div className="px-5 py-6 border-b border-blue-900">
          <div className="flex flex-col">
            <span className="text-sm font-semibold tracking-wide">
              APPC ChatBot
            </span>
            <span className="text-xs text-blue-200">
              Gettysburg College
            </span>
          </div>
          <div className="mt-4 text-xs text-blue-100">
            Welcome {" "}
            <span className="font-semibold">
              {user.first_name} {user.last_name}
            </span>
          </div>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 text-sm">
          <Link
            to="/chat"
            className={`block px-3 py-2 rounded-lg transition duration-200 ${isActive(
              "/chat"
            )}`}
          >
            Chat
          </Link>

          <Link
            to="/search"
            className={`block px-3 py-2 rounded-lg transition duration-200 ${isActive(
              "/search"
            )}`}
          >
            Search
          </Link>

          {user && JSON.parse(localStorage.getItem('user')).isStaff && (
            <Link
              to="/upload"
              className={`block px-3 py-2 rounded-lg transition duration-200 ${isActive(
                "/upload"
              )}`}
            >
              Upload
            </Link>
          )}
        </nav>

        <div className="px-4 py-4 border-t border-blue-900 text-xs">
          <button
            onClick={logout}
            className="w-full py-2 rounded-lg bg-orange-500 hover:bg-orange-600 active:scale-[0.98] text-white font-semibold shadow-sm shadow-orange-200 transition"
          >
            Logout
          </button>
        </div>
      </aside>

      <main className="flex-1 flex flex-col min-w-0 ml-60 min-h-screen">
        <header className="shrink-0 px-8 py-5 border-b border-gray-200 bg-white">
          <h1 className="text-2xl font-bold text-blue-950">
            {title || "APPC ChatBot"}
          </h1>
          {subtitle && (
            <p className="text-sm text-gray-500 mt-1">{subtitle}</p>
          )}
        </header>
        <div className="flex-1 min-h-0 overflow-auto px-8 py-6">{children}</div>
      </main>
    </div>
  );
}

export default SidebarLayout;

