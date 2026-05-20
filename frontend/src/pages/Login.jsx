import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Input, Btn } from "../components/ui";
import "./auth.css";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm]   = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const set = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const me = await login(form);
      navigate(me?.role === "admin" ? "/admin" : "/dashboard");
    } catch (err) {
      setError(err.message || "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-bg" />

      <div className="auth-card">
        <div className="auth-logo">◈</div>
        <h1 className="auth-title">Sign In</h1>

        {error && <div className="auth-error">{error}</div>}

        <form onSubmit={handleSubmit} className="auth-form">
          <Input
            label="Email"
            value={form.email}
            onChange={set("email")}
            placeholder="root@localhost"
            autoComplete="email"
            required
          />
          <Input
            label="Password"
            type="password"
            value={form.password}
            onChange={set("password")}
            placeholder="••••••••"
            autoComplete="current-password"
            required
          />
          <Btn type="submit" variant="primary" size="lg" loading={loading} style={{ width: "100%" }}>
            AUTHENTICATE
          </Btn>
        </form>

        <p className="auth-footer">
          No account? <Link to="/signup">Register here</Link>
        </p>

        <div className="auth-status-bar">
          <span className="auth-status-dot" />
          <span>API: http://localhost:8000</span>
        </div>
      </div>
    </div>
  );
}