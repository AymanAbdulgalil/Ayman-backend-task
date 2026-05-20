import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { transactions } from "../../api/client";
import { StatCard, Card, Badge, Loader, Btn } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";

function statusColor(s) {
  switch ((s||"").toLowerCase()) {
    case "completed":  return "green";
    case "pending":    return "yellow";
    case "failed":
    case "cancelled":  return "red";    
    default:           return "default";
  }
}

export default function UserOverview() {
  const { user } = useAuth();
  const [txs, setTxs]     = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]  = useState("");

  useEffect(() => {
    transactions.list({ limit: 5 })
      .then((d) => setTxs(Array.isArray(d) ? d : d.results || d.data || []))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const total   = txs.length;
  const success = txs.filter((t) => ["completed","success"].includes((t.status||"").toLowerCase())).length;
  const pending = txs.filter((t) => (t.status||"").toLowerCase() === "pending").length;
  const failed  = txs.filter((t) => ["failed","rejected"].includes((t.status||"").toLowerCase())).length;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Overview</h1>
          <p className="page-sub">Welcome back, {user?.email || "user"}</p>
        </div>
        <Btn variant="primary" size="sm" as={Link} onClick={() => window.location.href="/dashboard/new"}>
          + New Transaction
        </Btn>
      </div>

      <div className="grid-4">
        <StatCard label="Total (recent)" value={total}   color="blue"   />
        <StatCard label="Completed"      value={success} color="green"  />
        <StatCard label="Pending"        value={pending} color="yellow" />
        <StatCard label="Failed"         value={failed}  color="red"    />
      </div>

      <Card>
        <div className="section-title">Recent Transactions</div>
        {loading && <Loader text="fetching transactions..." />}
        {error   && <p style={{ color: "var(--red)", fontSize: 12 }}>{error}</p>}
        {!loading && !error && (
          <>
            {txs.length === 0 ? (
              <p style={{ color: "var(--text3)", fontSize: 12, padding: "1rem 0" }}>No transactions yet.</p>
            ) : (
              <div className="tx-list">
                {txs.map((tx) => (
                  <div key={tx.id} className="tx-item">
                    <div className="tx-item__left">
                      <span className="tx-item__id">#{tx.id}</span>
                      <span className="tx-item__desc">{tx.description || tx.type || "Transaction"}</span>
                    </div>
                    <div className="tx-item__right">
                      {tx.amount != null && (
                        <span className="tx-item__amount">{tx.currency || "$"}{tx.amount}</span>
                      )}
                      <Badge color={statusColor(tx.status)}>{tx.status || "—"}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div style={{ marginTop: "1rem" }}>
              <Btn variant="ghost" size="sm" onClick={() => window.location.href="/dashboard/transactions"}>
                View all →
              </Btn>
            </div>
          </>
        )}
      </Card>
    </>
  );
}