import { useState, useEffect, useCallback } from "react";
import { transactions } from "../../api/client";
import { Table, Badge, Btn, Input, Select, Loader, Modal, useToast, Toast, Confirm } from "../../components/ui";

function statusColor(s) {
  switch ((s||"").toLowerCase()) {
    case "completed":  return "green";
    case "pending":    return "yellow";
    case "failed":
    case "cancelled":  return "red";
    default:           return "default";
  }
}

const STATUS_OPTS = [
  { value: "", label: "All statuses" },
  { value: "pending",   label: "Pending"   },
  { value: "completed", label: "Completed" },
  { value: "failed",    label: "Failed"    },
];

export default function UserTransactions() {
  const [txs, setTxs]         = useState([]);
  const [loading, setLoading]  = useState(true);
  const [search, setSearch]    = useState("");
  const [status, setStatus]    = useState("");
  const [selected, setSelected] = useState(null);
  const [delId, setDelId]      = useState(null);
  const { toasts, toast, remove } = useToast();

  const load = useCallback(() => {
    setLoading(true);
    const params = {};
    if (status) params.status = status;
    if (search) params.search = search;
    transactions.list(params)
      .then((d) => setTxs(Array.isArray(d) ? d : d.results || d.data || []))
      .catch((e) => toast(e.message, "error"))
      .finally(() => setLoading(false));
  }, [status, search]);

  useEffect(() => { load(); }, [load]);

  async function handleDelete() {
    try {
      await transactions.delete(delId);
      toast("Transaction deleted", "success");
      load();
    } catch (e) {
      toast(e.message, "error");
    }
  }

  const cols = [
    { key: "id",         label: "ID",      render: (v) => <span style={{color:"var(--text2)"}}>#{v}</span> },
    { key: "tx_type",    label: "Type"     },   // ← not "type"
    { key: "asset",      label: "Asset"    },   // ← not "description"
    { key: "amount",     label: "Amount"   },   // already a string from backend
    { key: "status",     label: "Status",  render: (v) => <Badge color={statusColor(v)}>{v}</Badge> },
    { key: "created_at", label: "Created", render: (v) => new Date(v).toLocaleString() },
  ];

  return (
    <>
      <Toast toasts={toasts} remove={remove} />

      <div className="page-header">
        <div>
          <h1 className="page-title">Transactions</h1>
          <p className="page-sub">Your transaction history</p>
        </div>
        <Btn variant="primary" size="sm" onClick={() => window.location.href = "/dashboard/new"}>
          + New
        </Btn>
      </div>

      <div className="filter-bar">
        <Input
          placeholder="Search..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ maxWidth: 220 }}
        />
        <Select
          options={STATUS_OPTS}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          style={{ maxWidth: 160 }}
        />
        <Btn variant="ghost" size="sm" onClick={load}>↻ Refresh</Btn>
      </div>

      {loading ? <Loader text="loading transactions..." /> : (
        <Table
          columns={cols}
          rows={txs}
          onRowClick={setSelected}
          empty="No transactions found."
        />
      )}

      {/* Detail modal */}
      <Modal open={!!selected} onClose={() => setSelected(null)} title={`Transaction #${selected?.id}`}>
        {selected && (
          <div className="detail-grid">
            {Object.entries(selected).map(([k, v]) => (
              <div key={k} className="detail-row">
                <span className="detail-key">{k}</span>
                <span className="detail-val">{typeof v === "object" ? JSON.stringify(v) : String(v ?? "—")}</span>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Delete confirm */}
      <Confirm
        open={!!delId}
        onClose={() => setDelId(null)}
        onConfirm={handleDelete}
        message={`Delete transaction #${delId}? This cannot be undone.`}
        danger
      />
    </>
  );
}