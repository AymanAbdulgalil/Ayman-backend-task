import { useState, useEffect, useCallback } from "react";
import { admin } from "../../api/client";
import { Table, Badge, Btn, Input, Select, Loader, Modal, Confirm, useToast, Toast } from "../../components/ui";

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
  { value: "flagged",   label: "Flagged"   },
];

export default function AdminTransactions() {
  const [txs, setTxs]         = useState([]);
  const [loading, setLoading]  = useState(true);
  const [search, setSearch]    = useState("");
  const [status, setStatus]    = useState("");
  const [selected, setSelected] = useState(null);
  const [editTx, setEditTx]    = useState(null);
  const [editForm, setEditForm] = useState({});
  const [confirm, setConfirm]  = useState({ open: false, message: "", onConfirm: null, danger: false });
  const { toasts, toast, remove } = useToast();

  const load = useCallback(() => {
    setLoading(true);
    const params = {};
    if (status) params.status = status;
    if (search) params.search = search;
    admin.listTransactions(params)
      .then((d) => setTxs(Array.isArray(d) ? d : d.results || d.data || []))
      .catch((e) => toast(e.message, "error"))
      .finally(() => setLoading(false));
  }, [status, search]);

  useEffect(() => { load(); }, [load]);

  function openConfirm(message, onConfirm, danger = false) {
    setConfirm({ open: true, message, onConfirm, danger });
  }

  async function handleFlag(tx) {
    try {
      await admin.flagTransaction(tx.id);
      toast(`Transaction #${tx.id} flagged`, "warn");
      load();
    } catch (e) { toast(e.message, "error"); }
  }

  async function handleApprove(tx) {
    try {
      await admin.approveTransaction(tx.id);
      toast(`Transaction #${tx.id} approved`, "success");
      load();
    } catch (e) { toast(e.message, "error"); }
  }

  async function handleDelete(id) {
    try {
      await admin.deleteTransaction(id);
      toast(`Transaction #${id} deleted`, "success");
      load();
    } catch (e) { toast(e.message, "error"); }
  }

  async function handleEditSave() {
    try {
      await admin.updateTransaction(editTx.id, editForm);
      toast("Transaction updated", "success");
      setEditTx(null);
      load();
    } catch (e) { toast(e.message, "error"); }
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
          <p className="page-sub">Monitor and control all transactions</p>
        </div>
        <Btn variant="ghost" size="sm" onClick={load}>↻ Refresh</Btn>
      </div>

      <div className="filter-bar">
        <Input placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ maxWidth:220 }} />
        <Select options={STATUS_OPTS} value={status} onChange={(e) => setStatus(e.target.value)} style={{ maxWidth:160 }} />
      </div>

      {loading ? <Loader text="loading transactions..." /> : (
        <Table columns={cols} rows={txs} onRowClick={setSelected} empty="No transactions found." />
      )}

      {/* View modal */}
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

      {/* Edit modal */}
      <Modal open={!!editTx} onClose={() => setEditTx(null)} title={`Edit Transaction #${editTx?.id}`}>
        {editTx && (
          <div style={{ display:"flex", flexDirection:"column", gap:"1rem" }}>
            <Select
              label="Status"
              options={[
                { value:"pending",   label:"Pending"   },
                { value:"completed", label:"Completed" },
                { value:"failed",    label:"Failed"    },
                { value:"rejected",  label:"Rejected"  },
              ]}
              value={editForm.status}
              onChange={(e) => setEditForm((p) => ({ ...p, status: e.target.value }))}
            />
            <Input label="Note (optional)" value={editForm.note||""} onChange={(e) => setEditForm((p) => ({ ...p, note: e.target.value }))} />
            <div style={{ display:"flex", gap:"0.75rem", justifyContent:"flex-end" }}>
              <Btn variant="ghost" onClick={() => setEditTx(null)}>Cancel</Btn>
              <Btn variant="primary" onClick={handleEditSave}>Save</Btn>
            </div>
          </div>
        )}
      </Modal>

      {/* Confirm dialog */}
      <Confirm
        open={confirm.open}
        onClose={() => setConfirm((p) => ({ ...p, open: false }))}
        onConfirm={confirm.onConfirm}
        message={confirm.message}
        danger={confirm.danger}
      />
    </>
  );
}