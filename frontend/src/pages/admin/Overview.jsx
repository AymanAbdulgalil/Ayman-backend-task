import { useState, useEffect } from "react";
import { admin } from "../../api/client";
import { StatCard, Card, Badge, Loader, Btn } from "../../components/ui";

function statusColor(s) {
  switch ((s||"").toLowerCase()) {
    case "completed":  return "green";
    case "pending":    return "yellow";
    case "failed":
    case "cancelled":  return "red";    
    default:           return "default";
  }
}

export default function AdminOverview() {
  const [txs, setTxs]     = useState([]);
  const [users, setUsers]  = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.allSettled([
      admin.listTransactions({ limit: 5 }),
      admin.listUsers({ limit: 5 }),
    ]).then(([tRes, uRes]) => {
      if (tRes.status === "fulfilled") {
        const d = tRes.value;
        setTxs(Array.isArray(d) ? d : d.results || d.data || []);
      }
      if (uRes.status === "fulfilled") {
        const d = uRes.value;
        setUsers(Array.isArray(d) ? d : d.results || d.data || []);
      }
    }).finally(() => setLoading(false));
  }, []);

  const totalTx    = txs.length;
  const pendingTx  = txs.filter((t) => (t.status||"").toLowerCase() === "pending").length;
  const flaggedTx  = txs.filter((t) => t.flagged).length;
  const totalUsers = users.length;
  const bannedUsers = users.filter((u) => (u.status||"").toLowerCase() === "banned").length;
  const adminUsers  = users.filter((u) => u.role === "admin").length;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Admin Overview</h1>
          <p className="page-sub">System status &amp; recent activity</p>
        </div>
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <Btn size="sm" variant="ghost" onClick={() => window.location.href="/admin/transactions"}>Transactions →</Btn>
          <Btn size="sm" variant="ghost" onClick={() => window.location.href="/admin/users"}>Users →</Btn>
        </div>
      </div>

      {/* Stats row 1 – transactions */}
      <div>
        <div className="section-title">Transactions</div>
        <div className="grid-4">
          <StatCard label="Recent Total"  value={totalTx}   color="blue"   sub="last 5 fetched" />
          <StatCard label="Pending"       value={pendingTx} color="yellow" />
          <StatCard label="Flagged"       value={flaggedTx} color="red"    />
          <StatCard label="—"             value="—"         color="default" sub="extend via API" />
        </div>
      </div>

      {/* Stats row 2 – users */}
      <div>
        <div className="section-title">Users</div>
        <div className="grid-4">
          <StatCard label="Recent Total" value={totalUsers}  color="blue"   sub="last 5 fetched" />
          <StatCard label="Admins"       value={adminUsers}  color="purple" />
          <StatCard label="Banned"       value={bannedUsers} color="red"    />
          <StatCard label="—"            value="—"           color="default" sub="extend via API" />
        </div>
      </div>

      {loading && <Loader text="fetching data..." />}

      {!loading && (
        <div className="grid-2">
          {/* Recent transactions */}
          <Card>
            <div className="section-title">Recent Transactions</div>
            {txs.length === 0
              ? <p style={{ color:"var(--text3)", fontSize:12 }}>No data.</p>
              : <div className="tx-list">
                  {txs.map((tx) => (
                    <div key={tx.id} className="tx-item">
                      <div className="tx-item__left">
                        <span className="tx-item__id">#{tx.id}</span>
                        <span className="tx-item__desc">{tx.description || tx.type || "—"}</span>
                      </div>
                      <div className="tx-item__right">
                        {tx.amount != null && <span className="tx-item__amount">{tx.currency||"$"}{tx.amount}</span>}
                        <Badge color={statusColor(tx.status)}>{tx.status||"—"}</Badge>
                        {tx.flagged && <Badge color="red">flagged</Badge>}
                      </div>
                    </div>
                  ))}
                </div>
            }
          </Card>

          {/* Recent users */}
          <Card>
            <div className="section-title">Recent Users</div>
            {users.length === 0
              ? <p style={{ color:"var(--text3)", fontSize:12 }}>No data.</p>
              : <div className="tx-list">
                  {users.map((u) => (
                    <div key={u.id} className="tx-item">
                      <div className="tx-item__left">
                        <span className="tx-item__id">#{u.id}</span>
                        <span className="tx-item__desc">{u.email || u.email || "—"}</span>
                      </div>
                      <div className="tx-item__right">
                        <Badge color={u.role === "admin" ? "purple" : "default"}>{u.role || "user"}</Badge>
                        {u.status && <Badge color={statusColor(u.status)}>{u.status}</Badge>}
                      </div>
                    </div>
                  ))}
                </div>
            }
          </Card>
        </div>
      )}
    </>
  );
}