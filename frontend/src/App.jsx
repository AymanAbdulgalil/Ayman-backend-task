import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { RequireAuth, RequireAdmin, RedirectIfAuthed } from "./components/Guards";
import Shell from "./components/Shell";

import Login    from "./pages/Login";
import Signup   from "./pages/Signup";

import UserOverview     from "./pages/user/Overview";
import UserTransactions from "./pages/user/Transactions";
import NewTransaction   from "./pages/user/NewTransaction";

import AdminOverview     from "./pages/admin/Overview";
import AdminTransactions from "./pages/admin/Transactions";
import AdminUsers        from "./pages/admin/Users";

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public */}
          <Route path="/login"  element={<RedirectIfAuthed><Login  /></RedirectIfAuthed>} />
          <Route path="/signup" element={<RedirectIfAuthed><Signup /></RedirectIfAuthed>} />

          {/* User dashboard */}
          <Route path="/dashboard" element={<RequireAuth><Shell role="user"><UserOverview /></Shell></RequireAuth>} />
          <Route path="/dashboard/transactions" element={<RequireAuth><Shell role="user"><UserTransactions /></Shell></RequireAuth>} />
          <Route path="/dashboard/new" element={<RequireAuth><Shell role="user"><NewTransaction /></Shell></RequireAuth>} />

          {/* Admin dashboard */}
          <Route path="/admin" element={<RequireAdmin><Shell role="admin"><AdminOverview /></Shell></RequireAdmin>} />
          <Route path="/admin/transactions" element={<RequireAdmin><Shell role="admin"><AdminTransactions /></Shell></RequireAdmin>} />
          <Route path="/admin/users" element={<RequireAdmin><Shell role="admin"><AdminUsers /></Shell></RequireAdmin>} />

          {/* Fallback */}
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}