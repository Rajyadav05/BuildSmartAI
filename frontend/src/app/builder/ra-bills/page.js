"use client";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Receipt, Plus, Search, Filter, Eye, CheckCircle2, XCircle, IndianRupee,
  Loader2, AlertTriangle, Trash2, Send, Banknote, X, ChevronDown, ChevronUp,
  FileText, Calendar, Building2, User, Printer, Info,
} from "lucide-react";
import Link from "next/link";
import {
  getProjects, getRaBills, createRaBill, submitRaBill,
  approveRaBill, rejectRaBill, markPaidRaBill, deleteRaBill,
} from "@/lib/api";

// ── Helpers ───────────────────────────────────────────────────────────────
const formatINR = (n) => {
  if (!n && n !== 0) return "—";
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2)} Cr`;
  if (n >= 100000)   return `₹${(n / 100000).toFixed(2)} L`;
  return `₹${Number(n).toLocaleString("en-IN")}`;
};

const STATUS_META = {
  DRAFT:        { label: "Draft",        color: "bg-slate-100 text-slate-600 border-slate-200" },
  SUBMITTED:    { label: "Submitted",    color: "bg-blue-50 text-blue-700 border-blue-200" },
  UNDER_REVIEW: { label: "Under Review", color: "bg-amber-50 text-amber-700 border-amber-200 animate-pulse" },
  APPROVED:     { label: "Approved",     color: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  REJECTED:     { label: "Rejected",     color: "bg-red-50 text-red-700 border-red-200" },
  PAID:         { label: "Paid",         color: "bg-violet-50 text-violet-700 border-violet-200" },
};

const EMPTY_ITEM = () => ({
  itemCode: "", description: "", unit: "cum",
  contractQty: "", previousCertifiedQty: "0",
  currentQty: "", rate: "",
});

const EMPTY_FORM = () => ({
  projectId: "",
  contractor: "",
  billNumber: "",
  billingPeriodStart: "",
  billingPeriodEnd: "",
  billDate: new Date().toISOString().split("T")[0],
  description: "",
  items: [EMPTY_ITEM()],
  retentionRate: 5,
  tdsRate: 2,
  otherDeduction: 0,
  advanceRecovery: 0,
});

// Live preview calculation (indicative only — backend recalculates on save)
function previewTotals(form) {
  const grossValue = form.items.reduce((sum, it) => {
    const cq = parseFloat(it.currentQty) || 0;
    const r = parseFloat(it.rate) || 0;
    return sum + Math.round(cq * r);
  }, 0);
  const retention = Math.round(grossValue * (parseFloat(form.retentionRate) || 0) / 100);
  const tds = Math.round(grossValue * (parseFloat(form.tdsRate) || 0) / 100);
  const other = Math.round(parseFloat(form.otherDeduction) || 0);
  const advance = Math.round(parseFloat(form.advanceRecovery) || 0);
  const totalDed = retention + tds + other + advance;
  const netPayable = grossValue - totalDed;
  return { grossValue, retention, tds, other, advance, totalDed, netPayable };
}

export default function RaBillsPage() {
  const [projects, setProjects] = useState([]);
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Filters
  const [filterProject, setFilterProject] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [search, setSearch] = useState("");

  // Create form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM());
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Action loading state
  const [actionLoading, setActionLoading] = useState(null);
  const [rejectModal, setRejectModal] = useState(null); // { billId }
  const [rejectReason, setRejectReason] = useState("");

  // ── Load data ──────────────────────────────────────────────────────────
  useEffect(() => {
    Promise.all([getProjects(), getRaBills()])
      .then(([projs, billsData]) => {
        setProjects(projs);
        setBills(billsData);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const reload = async () => {
    try {
      const data = await getRaBills({
        ...(filterProject ? { projectId: filterProject } : {}),
        ...(filterStatus ? { status: filterStatus } : {}),
        ...(search ? { search } : {}),
      });
      setBills(data);
    } catch (e) {
      setError(e.message);
    }
  };

  useEffect(() => { if (!loading) reload(); }, [filterProject, filterStatus, search]);

  // ── Stats ──────────────────────────────────────────────────────────────
  const stats = {
    total: bills.length,
    draft: bills.filter((b) => b.status === "DRAFT").length,
    pending: bills.filter((b) => b.status === "SUBMITTED" || b.status === "UNDER_REVIEW").length,
    approved: bills.filter((b) => b.status === "APPROVED" || b.status === "PAID").length,
    netTotal: bills.reduce((s, b) => s + (b.netPayable || 0), 0),
  };

  // ── Form helpers ───────────────────────────────────────────────────────
  const updateItem = (idx, field, value) => {
    setForm((f) => {
      const items = [...f.items];
      items[idx] = { ...items[idx], [field]: value };
      return { ...f, items };
    });
  };

  const addItem = () => setForm((f) => ({ ...f, items: [...f.items, EMPTY_ITEM()] }));
  const removeItem = (idx) =>
    setForm((f) => ({ ...f, items: f.items.filter((_, i) => i !== idx) }));

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setFormError("");
    setSubmitting(true);
    try {
      const newBill = await createRaBill({
        ...form,
        items: form.items.map((it) => ({
          ...it,
          contractQty: parseFloat(it.contractQty) || 0,
          previousCertifiedQty: parseFloat(it.previousCertifiedQty) || 0,
          currentQty: parseFloat(it.currentQty) || 0,
          rate: parseFloat(it.rate) || 0,
        })),
      });
      setBills((prev) => [newBill, ...prev]);
      setForm(EMPTY_FORM());
      setShowCreateForm(false);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // ── Action handlers ────────────────────────────────────────────────────
  const doAction = async (fn, billId) => {
    setActionLoading(billId);
    try {
      const updated = await fn(billId);
      setBills((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const handleReject = async () => {
    if (!rejectModal) return;
    setActionLoading(rejectModal.billId);
    try {
      const updated = await rejectRaBill(rejectModal.billId, rejectReason);
      setBills((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      setRejectModal(null);
      setRejectReason("");
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelete = async (billId) => {
    if (!confirm("Delete this draft RA Bill? This cannot be undone.")) return;
    setActionLoading(billId);
    try {
      await deleteRaBill(billId);
      setBills((prev) => prev.filter((b) => b.id !== billId));
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const preview = previewTotals(form);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 text-emerald-500 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-up">
      {/* ── Header ──────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Receipt className="w-6 h-6 text-emerald-600" />
            Running Account Bills
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Create, track and approve contractor bills for active projects
          </p>
        </div>
        <button
          onClick={() => { setShowCreateForm(!showCreateForm); setFormError(""); }}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl gradient-primary text-white text-sm font-semibold shadow-md hover:shadow-lg hover:opacity-90 transition-all"
        >
          {showCreateForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {showCreateForm ? "Cancel" : "Create RA Bill"}
        </button>
      </div>

      {/* ── Error Banner ─────────────────────────────────────────────── */}
      {error && (
        <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {error}
          <button onClick={() => setError("")} className="ml-auto"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* ── Stats Row ────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: "Total Bills",       value: stats.total,    color: "text-slate-700",   bg: "bg-slate-50" },
          { label: "Draft",             value: stats.draft,    color: "text-slate-500",   bg: "bg-slate-50" },
          { label: "Pending Approval",  value: stats.pending,  color: "text-blue-700",    bg: "bg-blue-50" },
          { label: "Approved/Paid",     value: stats.approved, color: "text-emerald-700", bg: "bg-emerald-50" },
        ].map((s) => (
          <div key={s.label} className={`glass-card p-4 ${s.bg}`}>
            <div className={`text-2xl font-bold ${s.color}`}>{s.value}</div>
            <div className="text-xs text-slate-500 mt-0.5">{s.label}</div>
          </div>
        ))}
      </div>

      {/* ── Create Form ──────────────────────────────────────────────── */}
      <AnimatePresence>
        {showCreateForm && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="glass-card p-6 space-y-6 border-emerald-100"
          >
            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <FileText className="w-5 h-5 text-emerald-600" />
              Create Running Account Bill
            </h2>

            <form onSubmit={handleCreateSubmit} className="space-y-6">
              {/* Header fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Project *</label>
                  <select
                    className="input-field"
                    value={form.projectId}
                    onChange={(e) => setForm((f) => ({ ...f, projectId: e.target.value }))}
                    required
                  >
                    <option value="">Select project</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Contractor *</label>
                  <input className="input-field" placeholder="Contractor name" required
                    value={form.contractor} onChange={(e) => setForm((f) => ({ ...f, contractor: e.target.value }))} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Bill Number *</label>
                  <input className="input-field" placeholder="e.g. RA-003" required
                    value={form.billNumber} onChange={(e) => setForm((f) => ({ ...f, billNumber: e.target.value }))} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Billing Period Start *</label>
                  <input type="date" className="input-field" required
                    value={form.billingPeriodStart} onChange={(e) => setForm((f) => ({ ...f, billingPeriodStart: e.target.value }))} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Billing Period End *</label>
                  <input type="date" className="input-field" required
                    value={form.billingPeriodEnd} onChange={(e) => setForm((f) => ({ ...f, billingPeriodEnd: e.target.value }))} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Bill Date</label>
                  <input type="date" className="input-field"
                    value={form.billDate} onChange={(e) => setForm((f) => ({ ...f, billDate: e.target.value }))} />
                </div>
                <div className="lg:col-span-3">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Description</label>
                  <input className="input-field" placeholder="Work description for this bill period"
                    value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
                </div>
              </div>

              {/* BOQ Items */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-slate-700">BOQ / Work Items *</h3>
                  <button type="button" onClick={addItem}
                    className="text-xs text-emerald-600 font-semibold flex items-center gap-1 hover:text-emerald-800">
                    <Plus className="w-3.5 h-3.5" /> Add Item
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200">
                        {["Code", "Description", "Unit", "Contract Qty", "Previous Qty", "Current Qty", "Rate (₹)", "Preview Amt", ""].map((h) => (
                          <th key={h} className="text-left py-2 px-2 text-slate-500 font-semibold whitespace-nowrap">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {form.items.map((item, idx) => {
                        const cq = parseFloat(item.currentQty) || 0;
                        const r = parseFloat(item.rate) || 0;
                        const previewAmt = Math.round(cq * r);
                        return (
                          <tr key={idx} className="border-b border-slate-100">
                            <td className="py-1.5 px-1"><input className="input-field text-xs py-1.5 w-20" placeholder="CODE" value={item.itemCode} onChange={(e) => updateItem(idx, "itemCode", e.target.value)} /></td>
                            <td className="py-1.5 px-1"><input className="input-field text-xs py-1.5 w-40" placeholder="Description" required value={item.description} onChange={(e) => updateItem(idx, "description", e.target.value)} /></td>
                            <td className="py-1.5 px-1"><input className="input-field text-xs py-1.5 w-16" placeholder="cum" value={item.unit} onChange={(e) => updateItem(idx, "unit", e.target.value)} /></td>
                            <td className="py-1.5 px-1"><input type="number" min="0" className="input-field text-xs py-1.5 w-24" placeholder="0" required value={item.contractQty} onChange={(e) => updateItem(idx, "contractQty", e.target.value)} /></td>
                            <td className="py-1.5 px-1"><input type="number" min="0" className="input-field text-xs py-1.5 w-24" placeholder="0" value={item.previousCertifiedQty} onChange={(e) => updateItem(idx, "previousCertifiedQty", e.target.value)} /></td>
                            <td className="py-1.5 px-1"><input type="number" min="0" className="input-field text-xs py-1.5 w-24" placeholder="0" required value={item.currentQty} onChange={(e) => updateItem(idx, "currentQty", e.target.value)} /></td>
                            <td className="py-1.5 px-1"><input type="number" min="0" className="input-field text-xs py-1.5 w-28" placeholder="0" required value={item.rate} onChange={(e) => updateItem(idx, "rate", e.target.value)} /></td>
                            <td className="py-1.5 px-2 font-semibold text-slate-700 whitespace-nowrap">
                              {previewAmt > 0 ? formatINR(previewAmt) : "—"}
                            </td>
                            <td className="py-1.5 px-1">
                              {form.items.length > 1 && (
                                <button type="button" onClick={() => removeItem(idx)} className="text-red-400 hover:text-red-600"><X className="w-4 h-4" /></button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Deductions */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Retention Rate (%)</label>
                  <input type="number" min="0" max="100" step="0.01" className="input-field"
                    value={form.retentionRate} onChange={(e) => setForm((f) => ({ ...f, retentionRate: e.target.value }))} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">TDS Rate (%)</label>
                  <input type="number" min="0" max="100" step="0.01" className="input-field"
                    value={form.tdsRate} onChange={(e) => setForm((f) => ({ ...f, tdsRate: e.target.value }))} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Other Deduction (₹)</label>
                  <input type="number" min="0" className="input-field"
                    value={form.otherDeduction} onChange={(e) => setForm((f) => ({ ...f, otherDeduction: e.target.value }))} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Advance Recovery (₹)</label>
                  <input type="number" min="0" className="input-field"
                    value={form.advanceRecovery} onChange={(e) => setForm((f) => ({ ...f, advanceRecovery: e.target.value }))} />
                </div>
              </div>

              {/* Live Financial Preview */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm">
                <div className="flex items-center gap-2 mb-3">
                  <Info className="w-4 h-4 text-slate-400" />
                  <span className="text-xs text-slate-500 font-medium">Live Preview (indicative) — backend recalculates on save</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {[
                    { label: "Gross Work Value",   value: preview.grossValue, bold: true },
                    { label: `Retention (${form.retentionRate}%)`, value: -preview.retention, red: true },
                    { label: `TDS (${form.tdsRate}%)`,             value: -preview.tds, red: true },
                    { label: "Other Deduction",    value: -preview.other, red: true },
                    { label: "Advance Recovery",   value: -preview.advance, red: true },
                    { label: "Total Deductions",   value: -preview.totalDed, red: true },
                  ].map((r) => (
                    <div key={r.label} className="flex justify-between">
                      <span className="text-slate-500">{r.label}</span>
                      <span className={`font-semibold ${r.red ? "text-red-600" : "text-slate-800"} ${r.bold ? "text-emerald-700" : ""}`}>
                        {r.value < 0 ? `−${formatINR(-r.value)}` : formatINR(r.value)}
                      </span>
                    </div>
                  ))}
                  <div className="col-span-2 sm:col-span-3 border-t border-slate-300 pt-2 flex justify-between items-center">
                    <span className="font-bold text-slate-800">Net Payable</span>
                    <span className="text-lg font-bold text-emerald-700">{formatINR(preview.netPayable)}</span>
                  </div>
                </div>
              </div>

              {formError && (
                <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  {formError}
                </div>
              )}

              <div className="flex gap-3">
                <button type="submit" disabled={submitting}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl gradient-primary text-white text-sm font-semibold disabled:opacity-60">
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  {submitting ? "Saving…" : "Save as Draft"}
                </button>
                <button type="button" onClick={() => setShowCreateForm(false)}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-sm font-semibold hover:bg-slate-50">
                  Cancel
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Filters ──────────────────────────────────────────────────── */}
      <div className="glass-card p-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input className="input-field pl-9 text-sm" placeholder="Search bill #, contractor, project…"
            value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="input-field text-sm w-auto min-w-[140px]"
          value={filterProject} onChange={(e) => setFilterProject(e.target.value)}>
          <option value="">All Projects</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select className="input-field text-sm w-auto min-w-[140px]"
          value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
          <option value="">All Statuses</option>
          {Object.entries(STATUS_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </div>

      {/* ── Bills Table ──────────────────────────────────────────────── */}
      <div className="glass-card overflow-hidden">
        {bills.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-slate-400">
            <Receipt className="w-12 h-12 mb-3 opacity-30" />
            <p className="font-medium">No RA Bills found</p>
            <p className="text-sm">Create your first Running Account Bill to get started.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-100">
                <tr>
                  {["Bill #", "Project", "Contractor", "Period", "Gross Value", "Deductions", "Net Payable", "Status", "Actions"].map((h) => (
                    <th key={h} className="text-left py-3 px-4 text-xs font-semibold text-slate-500 whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {bills.map((bill) => {
                  const sm = STATUS_META[bill.status] || STATUS_META.DRAFT;
                  const isLoading = actionLoading === bill.id;
                  return (
                    <motion.tr key={bill.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                      className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4 font-semibold text-slate-800">{bill.billNumber}</td>
                      <td className="py-3 px-4 text-slate-600">{bill.projectName}</td>
                      <td className="py-3 px-4 text-slate-600">{bill.contractor}</td>
                      <td className="py-3 px-4 text-slate-500 text-xs whitespace-nowrap">
                        {bill.billingPeriodStart} → {bill.billingPeriodEnd}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800">{formatINR(bill.grossValue)}</td>
                      <td className="py-3 px-4 text-red-600">{formatINR(bill.totalDeductions)}</td>
                      <td className="py-3 px-4 font-bold text-emerald-700">{formatINR(bill.netPayable)}</td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${sm.color}`}>
                          {sm.label}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {/* View */}
                          <Link href={`/builder/ra-bills/${bill.id}`}
                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors" title="View">
                            <Eye className="w-4 h-4" />
                          </Link>
                          {/* Submit */}
                          {bill.status === "DRAFT" && (
                            <button onClick={() => doAction(submitRaBill, bill.id)} disabled={isLoading}
                              className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors" title="Submit">
                              {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                            </button>
                          )}
                          {/* Approve */}
                          {(bill.status === "SUBMITTED" || bill.status === "UNDER_REVIEW") && (
                            <button onClick={() => doAction(approveRaBill, bill.id)} disabled={isLoading}
                              className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors" title="Approve">
                              {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                            </button>
                          )}
                          {/* Reject */}
                          {(bill.status === "SUBMITTED" || bill.status === "UNDER_REVIEW") && (
                            <button onClick={() => setRejectModal({ billId: bill.id })}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Reject">
                              <XCircle className="w-4 h-4" />
                            </button>
                          )}
                          {/* Mark Paid */}
                          {bill.status === "APPROVED" && (
                            <button onClick={() => doAction(markPaidRaBill, bill.id)} disabled={isLoading}
                              className="p-1.5 text-slate-400 hover:text-violet-600 hover:bg-violet-50 rounded-lg transition-colors" title="Mark Paid">
                              {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Banknote className="w-4 h-4" />}
                            </button>
                          )}
                          {/* Delete draft */}
                          {bill.status === "DRAFT" && (
                            <button onClick={() => handleDelete(bill.id)} disabled={isLoading}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Delete">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Reject Modal ─────────────────────────────────────────────── */}
      <AnimatePresence>
        {rejectModal && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }}
              className="glass-card p-6 w-full max-w-md space-y-4">
              <h3 className="font-bold text-slate-800 flex items-center gap-2">
                <XCircle className="w-5 h-5 text-red-500" /> Reject RA Bill
              </h3>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Reason for rejection</label>
                <textarea rows={3} className="input-field resize-none" placeholder="Describe the reason for rejection…"
                  value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
              </div>
              <div className="flex gap-3">
                <button onClick={handleReject}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700">
                  {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <XCircle className="w-4 h-4" />}
                  Reject Bill
                </button>
                <button onClick={() => { setRejectModal(null); setRejectReason(""); }}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-sm font-semibold hover:bg-slate-50">
                  Cancel
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
