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

const ROLE_OPTS = [
  { value: "", label: "All roles" },
  { value: "user",  label: "User"  },
  { value: "admin", label: "Admin" },
];

export default function AdminUsers() {
  const [users, setUsers]       = useState([]);
  const [loading, setLoading]   = useState(true);
  const [search, setSearch]     = useState("");
  const [role, setRole]         = useState("");
  const [selected, setSelected] = useState(null);
  const [editUser, setEditUser] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [confirm, setConfirm]   = useState({ open: false, message: "", onConfirm: null, danger: false });
  const { toasts, toast, remove } = useToast();

  const load = useCallback(() => {
    setLoading(true);
    const params = {};
    if (role) params.role = role;
    if (search) params.search = search;
    admin.listUsers(params)
      .then((d) => setUsers(Array.isArray(d) ? d : d.results || d.data || []))
      .catch((e) => toast(e.message, "error"))
      .finally(() => setLoading(false));
  }, [role, search]);

  useEffect(() => { load(); }, [load]);

  function openConfirm(message, onConfirm, danger = false) {
    setConfirm({ open: true, message, onConfirm, danger });
  }

  async function handleBan(u) {
    try {
      await admin.banUser(u.id);
      toast(`User #${u.id} banned`, "warn");
      load();
    } catch (e) { toast(e.message, "error"); }
  }

  async function handleUnban(u) {
    try {
      await admin.unbanUser(u.id);
      toast(`User #${u.id} unbanned`, "success");
      load();
    } catch (e) { toast(e.message, "error"); }
  }

  async function handleDelete(id) {
    try {
      await admin.deleteUser(id);
      toast(`User #${id} deleted`, "success");
      load();
    } catch (e) { toast(e.message, "error"); }
  }

  async function handleEditSave() {
    try {
      await admin.updateUser(editUser.id, editForm);
      toast("User updated", "success");
      setEditUser(null);
      load();
    } catch (e) { toast(e.message, "error"); }
  }

  const cols = [
    { key: "id",       label: "ID",       render: (v) => <span style={{ color:"var(--text2)" }}>#{v}</span> },
    { key: "email",    label: "Email"     },
    { key: "role",     label: "Role",     render: (v) => <Badge color={v==="admin"?"purple":"default"}>{v||"user"}</Badge> },
    { key: "status",   label: "Status",   render: (v) => v ? <Badge color={statusColor(v)}>{v}</Badge> : "—" },
    { key: "created_at", label: "Joined", render: (v) => v ? new Date(v).toLocaleDateString() : "—" },
    {
      key: "_actions", label: "",
      render: (_, row) => {
        const banned = (row.status||"").toLowerCase() === "banned";
        return (
          <div style={{ display:"flex", gap:"0.35rem", flexWrap:"wrap" }}>
            <Btn size="sm" variant="ghost"   onClick={(e)=>{ e.stopPropagation(); setSelected(row); }}>View</Btn>
            <Btn size="sm" variant="ghost"   onClick={(e)=>{ e.stopPropagation(); setEditUser(row); setEditForm({ role: row.role||"user", status: row.status||"active" }); }}>Edit</Btn>
            {banned
              ? <Btn size="sm" variant="success" onClick={(e)=>{ e.stopPropagation(); handleUnban(row); }}>Unban</Btn>
              : <Btn size="sm" variant="danger"  onClick={(e)=>{ e.stopPropagation(); openConfirm(`Ban user "${row.email}"?`, () => handleBan(row), true); }}>Ban</Btn>
            }
            <Btn size="sm" variant="danger" onClick={(e)=>{ e.stopPropagation(); openConfirm(`Permanently delete user #${row.id}?`, () => handleDelete(row.id), true); }}>✕</Btn>
          </div>
        );
      },
    },
  ];

  return (
    <>
      <Toast toasts={toasts} remove={remove} />

      <div className="page-header">
        <div>
          <h1 className="page-title">Users</h1>
          <p className="page-sub">Manage registered accounts</p>
        </div>
        <Btn variant="ghost" size="sm" onClick={load}>↻ Refresh</Btn>
      </div>

      <div className="filter-bar">
        <Input placeholder="Search email..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ maxWidth:240 }} />
        <Select options={ROLE_OPTS} value={role} onChange={(e) => setRole(e.target.value)} style={{ maxWidth:150 }} />
      </div>

      {loading ? <Loader text="loading users..." /> : (
        <Table columns={cols} rows={users} onRowClick={setSelected} empty="No users found." />
      )}

      {/* View modal */}
      <Modal open={!!selected} onClose={() => setSelected(null)} title={`User #${selected?.id}`}>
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
      <Modal open={!!editUser} onClose={() => setEditUser(null)} title={`Edit User #${editUser?.id}`}>
        {editUser && (
          <div style={{ display:"flex", flexDirection:"column", gap:"1rem" }}>
            <Select
              label="Role"
              options={[{ value:"user", label:"User" }, { value:"admin", label:"Admin" }]}
              value={editForm.role}
              onChange={(e) => setEditForm((p) => ({ ...p, role: e.target.value }))}
            />
            <Select
              label="Status"
              options={[{ value:"active", label:"Active" }, { value:"banned", label:"Banned" }, { value:"pending", label:"Pending" }]}
              value={editForm.status}
              onChange={(e) => setEditForm((p) => ({ ...p, status: e.target.value }))}
            />
            <div style={{ display:"flex", gap:"0.75rem", justifyContent:"flex-end" }}>
              <Btn variant="ghost" onClick={() => setEditUser(null)}>Cancel</Btn>
              <Btn variant="primary" onClick={handleEditSave}>Save</Btn>
            </div>
          </div>
        )}
      </Modal>

      {/* Confirm */}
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