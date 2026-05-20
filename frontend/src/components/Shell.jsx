import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const NAV_USER = [
  { to: "/dashboard",               icon: "⬡", label: "Overview"     },
  { to: "/dashboard/transactions",  icon: "⇄", label: "Transactions"  },
  { to: "/dashboard/new",           icon: "+", label: "New Tx"        },
];

const NAV_ADMIN = [
  { to: "/admin",                   icon: "⬡", label: "Overview"      },
  { to: "/admin/transactions",      icon: "⇄", label: "Transactions"  },
  { to: "/admin/users",             icon: "◈", label: "Users"         },
];

export default function Shell({ children, role = "user" }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const nav = role === "admin" ? NAV_ADMIN : NAV_USER;

  function handleLogout() {
    logout();
    navigate("/login");
  }

  return (
    <div className={`shell ${collapsed ? "shell--collapsed" : ""}`}>
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="sidebar__top">
          <div className="sidebar__brand">
            <span className="sidebar__logo">{role === "admin" ? "⬡" : "◈"}</span>
            {!collapsed && (
              <span className="sidebar__brand-text">
                {role === "admin" ? "ADMIN" : "DASHBOARD"}
                <span className="sidebar__brand-dot" />
              </span>
            )}
          </div>
          <button className="sidebar__toggle" onClick={() => setCollapsed(!collapsed)}>
            {collapsed ? "›" : "‹"}
          </button>
        </div>

        <nav className="sidebar__nav">
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/dashboard" || item.to === "/admin"}
              className={({ isActive }) => `sidebar__link ${isActive ? "sidebar__link--active" : ""}`}
            >
              <span className="sidebar__link-icon">{item.icon}</span>
              {!collapsed && <span className="sidebar__link-label">{item.label}</span>}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar__bottom">
          {!collapsed && (
            <div className="sidebar__user">
              <div className="sidebar__user-name">{user?.email || "user"}</div>
              <div className="sidebar__user-role">{user?.role || role}</div>
            </div>
          )}
          <button className="sidebar__logout" onClick={handleLogout} title="Logout">⏻</button>
        </div>
      </aside>

      {/* Main */}
      <main className="shell__main">{children}</main>
    </div>
  );
}