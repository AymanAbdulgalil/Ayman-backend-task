import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Input, Btn } from "../components/ui";
import "./auth.css";

export default function Signup() {
  const { signup } = useAuth();
  const navigate = useNavigate();
  const [form, setForm]   = useState({ email: "", password: "", confirm: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const set = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (form.password !== form.confirm) { setError("Passwords do not match"); return; }
    if (form.password.length < 8) { setError("Password must be at least 8 characters"); return; }
    setLoading(true);
    try {
      const { email, password } = form;
      await signup({ email, password });
      navigate("/dashboard");
    } catch (err) {
      setError(err.message || "Registration failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-bg" />

      <div className="auth-card">
        <div className="auth-logo">⬡</div>
        <h1 className="auth-title">Register</h1>
        <p className="auth-sub">Create a new account</p>

        {error && <div className="auth-error">{error}</div>}

        <form onSubmit={handleSubmit} className="auth-form">
          <Input label="Email"  type="email" value={form.email} onChange={set("email")} placeholder="john@example.com" required />
          <Input label="Password"     type="password" value={form.password} onChange={set("password")} placeholder="Min 8 chars" required />
          <Input label="Confirm Password" type="password" value={form.confirm}  onChange={set("confirm")}  placeholder="Repeat password" required />
          <Btn type="submit" variant="primary" size="lg" loading={loading} style={{ width: "100%" }}>
            CREATE ACCOUNT
          </Btn>
        </form>

        <p className="auth-footer">
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </div>
  );
}