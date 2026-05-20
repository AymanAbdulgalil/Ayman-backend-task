import { useState } from "react";

// ── Button ──────────────────────────────────────────────────────────────
export function Btn({ children, variant = "primary", size = "md", loading, className = "", ...props }) {
  const base = `btn btn--${variant} btn--${size} ${className}`;
  return (
    <button className={base} disabled={loading || props.disabled} {...props}>
      {loading ? <span className="spinner" /> : children}
    </button>
  );
}

// ── Input ───────────────────────────────────────────────────────────────
export function Input({ label, error, prefix, className = "", ...props }) {
  return (
    <div className={`field ${className}`}>
      {label && <label className="field__label">{label}</label>}
      <div className="field__wrap">
        {prefix && <span className="field__prefix">{prefix}</span>}
        <input className={`field__input ${prefix ? "field__input--prefix" : ""} ${error ? "field__input--error" : ""}`} {...props} />
      </div>
      {error && <span className="field__error">{error}</span>}
    </div>
  );
}

// ── Select ──────────────────────────────────────────────────────────────
export function Select({ label, options = [], error, className = "", ...props }) {
  return (
    <div className={`field ${className}`}>
      {label && <label className="field__label">{label}</label>}
      <select className={`field__input field__select ${error ? "field__input--error" : ""}`} {...props}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      {error && <span className="field__error">{error}</span>}
    </div>
  );
}

// ── Badge ───────────────────────────────────────────────────────────────
export function Badge({ children, color = "default" }) {
  return <span className={`badge badge--${color}`}>{children}</span>;
}

// ── Card ────────────────────────────────────────────────────────────────
export function Card({ children, className = "", glow }) {
  return <div className={`card ${glow ? "card--glow" : ""} ${className}`}>{children}</div>;
}

// ── Tag ─────────────────────────────────────────────────────────────────
export function Tag({ children }) {
  return <span className="tag">{children}</span>;
}

// ── Toast ───────────────────────────────────────────────────────────────
export function Toast({ toasts, remove }) {
  return (
    <div className="toast-stack">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast--${t.type}`} onClick={() => remove(t.id)}>
          <span className="toast__icon">{t.type === "error" ? "✕" : t.type === "warn" ? "⚠" : "✓"}</span>
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
}

export function useToast() {
  const [toasts, setToasts] = useState([]);
  const add = (message, type = "success") => {
    const id = Date.now();
    setToasts((p) => [...p, { id, message, type }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 3500);
  };
  const remove = (id) => setToasts((p) => p.filter((t) => t.id !== id));
  return { toasts, toast: add, remove };
}

// ── Modal ───────────────────────────────────────────────────────────────
export function Modal({ open, onClose, title, children }) {
  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal__header">
          <span className="modal__title">{title}</span>
          <button className="modal__close" onClick={onClose}>✕</button>
        </div>
        <div className="modal__body">{children}</div>
      </div>
    </div>
  );
}

// ── Confirm ─────────────────────────────────────────────────────────────
export function Confirm({ open, onClose, onConfirm, message, danger }) {
  return (
    <Modal open={open} onClose={onClose} title="Confirm">
      <p style={{ marginBottom: "1.5rem", color: "var(--text)" }}>{message}</p>
      <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end" }}>
        <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
        <Btn variant={danger ? "danger" : "primary"} onClick={() => { onConfirm(); onClose(); }}>Confirm</Btn>
      </div>
    </Modal>
  );
}

// ── Table ───────────────────────────────────────────────────────────────
export function Table({ columns, rows, onRowClick, empty = "No data." }) {
  if (!rows?.length) return <div className="table-empty">{empty}</div>;
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>{columns.map((c) => <th key={c.key}>{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.id || i} onClick={() => onRowClick?.(row)} className={onRowClick ? "table__row--clickable" : ""}>
              {columns.map((c) => (
                <td key={c.key}>{c.render ? c.render(row[c.key], row) : row[c.key] ?? "—"}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Loader ───────────────────────────────────────────────────────────────
export function Loader({ text = "loading..." }) {
  return (
    <div className="loader-wrap">
      <span className="loader__dot" />
      <span className="loader__dot" />
      <span className="loader__dot" />
      <span className="loader__text">{text}</span>
    </div>
  );
}

// ── StatCard ─────────────────────────────────────────────────────────────
export function StatCard({ label, value, sub, color }) {
  return (
    <div className={`stat-card stat-card--${color || "default"}`}>
      <div className="stat-card__label">{label}</div>
      <div className="stat-card__value">{value ?? "—"}</div>
      {sub && <div className="stat-card__sub">{sub}</div>}
    </div>
  );
}