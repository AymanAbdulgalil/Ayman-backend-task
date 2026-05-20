import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { transactions } from "../../api/client";
import { Input, Select, Btn, Card, useToast, Toast } from "../../components/ui";

const TYPE_OPTS = [
  { value: "buy",        label: "Buy"        },
  { value: "sell",       label: "Sell"       },
  { value: "deposit",    label: "Deposit"    },
  { value: "withdrawal", label: "Withdrawal" },
];

export default function NewTransaction() {
  const navigate = useNavigate();
  const { toasts, toast, remove } = useToast();
  const [loading, setLoading] = useState(false);
  const [result, setResult]   = useState(null);
  const [form, setForm] = useState({
    tx_type:  "buy",
    amount:   "",
    asset:    "",
    note:     "",
  });

  const set = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setResult(null);
    try {
      const payload = { tx_type: form.tx_type, amount: form.amount, asset: form.asset, note: form.note || undefined };
      const res = await transactions.create(payload);
      setResult({ ok: true, data: res });
      toast("Transaction created!", "success");
    } catch (err) {
      setResult({ ok: false, data: err });
      toast(err.message || "Failed to create transaction", "error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <Toast toasts={toasts} remove={remove} />

      <div className="page-header">
        <div>
          <h1 className="page-title">New Transaction</h1>
          <p className="page-sub">POST /transactions</p>
        </div>
        <Btn variant="ghost" size="sm" onClick={() => navigate("/dashboard/transactions")}>← Back</Btn>
      </div>

      <div className="grid-2" style={{ alignItems: "start" }}>
        <Card>
          <div className="section-title">Transaction Details</div>
          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            <Select label="Type" options={TYPE_OPTS} value={form.tx_type} onChange={set("tx_type")} />
            
            <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: "0.75rem" }}>
              <Input label="Amount" type="number" step="0.01" min="0"
                value={form.amount} onChange={set("amount")} placeholder="0.00" required />
              
              <Input 
                label="Asset" 
                value={form.asset} 
                onChange={(e) => setForm(p => ({ ...p, asset: e.target.value.toUpperCase() }))} 
                placeholder="USD" 
                required 
              />
            </div>
            
            <Input label="Description / Note" value={form.note} onChange={set("note")} placeholder="Payment for..." />
            
            <div style={{ display: "flex", gap: "0.75rem", marginTop: "0.5rem" }}>
              <Btn type="submit" variant="primary" loading={loading}>Submit Transaction</Btn>
              <Btn 
                type="button" 
                variant="ghost" 
                onClick={() => setForm({ tx_type: "buy", amount: "", asset: "", note: "" })}
              >
                Clear
              </Btn>
            </div>
          </form>
        </Card>

        <Card>
          <div className="section-title">API Response</div>
          {!result && !loading && (
            <p style={{ color: "var(--text3)", fontSize: 12, padding: "1rem 0" }}>
              Submit the form to see the API response here.
            </p>
          )}
          {loading && (
            <div style={{ padding: "1rem 0", color: "var(--text2)", fontSize: 12 }}>
              <span className="spinner" style={{ display: "inline-block", marginRight: "0.5rem" }} />
              Awaiting response...
            </div>
          )}
          {result && (
            <>
              <div style={{ marginBottom: "0.75rem" }}>
                <span style={{
                  display: "inline-block", padding: "0.2rem 0.5rem",
                  background: result.ok ? "rgba(0,230,118,0.1)" : "rgba(255,61,87,0.1)",
                  color: result.ok ? "var(--green)" : "var(--red)",
                  border: `1px solid ${result.ok ? "var(--green2)" : "var(--red2)"}`,
                  borderRadius: "var(--radius)", fontSize: 11,
                }}>
                  {result.ok ? "✓ 200 OK" : `✕ ${result.data?.status || "Error"}`}
                </span>
              </div>
              <pre className="response-pre">{JSON.stringify(result.data, null, 2)}</pre>
            </>
          )}
        </Card>
      </div>
    </>
  );
}