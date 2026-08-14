"use client";
import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  List, Plus, Search, Pencil, Trash2, Loader2, AlertTriangle,
  X, CheckCircle2, Info, ChevronDown, Building2, Filter,
} from "lucide-react";
import {
  getProjects, getBOQ, createBOQItem, updateBOQItem, deleteBOQItem,
} from "@/lib/api";

const formatINR = (n) => {
  if (!n && n !== 0) return "₹0";
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2)} Cr`;
  if (n >= 100000)   return `₹${(n / 100000).toFixed(2)} L`;
  return `₹${Number(n).toLocaleString("en-IN")}`;
};

const CATEGORIES = [
  "CIVIL","STRUCTURAL","MASONRY","PLASTER","FLOORING",
  "ELECTRICAL","PLUMBING","PAINTING","FINISHING","OTHER",
];

const CAT_COLORS = {
  CIVIL:      "bg-slate-100 text-slate-700",
  STRUCTURAL: "bg-blue-50 text-blue-700",
  MASONRY:    "bg-amber-50 text-amber-700",
  PLASTER:    "bg-yellow-50 text-yellow-700",
  FLOORING:   "bg-orange-50 text-orange-700",
  ELECTRICAL: "bg-yellow-50 text-yellow-800",
  PLUMBING:   "bg-cyan-50 text-cyan-700",
  PAINTING:   "bg-pink-50 text-pink-700",
  FINISHING:  "bg-purple-50 text-purple-700",
  OTHER:      "bg-slate-100 text-slate-500",
};

const EMPTY_FORM = () => ({
  projectId: "", itemCode: "", description: "", category: "CIVIL",
  unit: "", quantity: "", rate: "",
});

export default function BOQPage() {
  const [projects, setProjects] = useState([]);
  const [items, setItems] = useState([]);
  const [totalBOQCost, setTotalBOQCost] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedProject, setSelectedProject] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [search, setSearch] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState(null); // null=new, object=edit
  const [form, setForm] = useState(EMPTY_FORM());
  const [formError, setFormError] = useState("");
  const [formWarning, setFormWarning] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(null);

  // ── Load ───────────────────────────────────────────────────────────────
  useEffect(() => {
    getProjects()
      .then(setProjects)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const reloadBOQ = useCallback(async () => {
    if (!selectedProject) { setItems([]); setTotalBOQCost(0); return; }
    const params = { projectId: selectedProject };
    if (filterCategory) params.category = filterCategory;
    if (search) params.search = search;
    try {
      const data = await getBOQ(params);
      setItems(data.items || []);
      setTotalBOQCost(data.totalBOQCost || 0);
    } catch (e) { setError(e.message); }
  }, [selectedProject, filterCategory, search]);

  useEffect(() => { reloadBOQ(); }, [reloadBOQ]);

  // ── Stats ──────────────────────────────────────────────────────────────
  const stats = {
    itemCount: items.length,
    totalCost: totalBOQCost,
    categories: [...new Set(items.map((i) => i.category))].length,
    avgRate: items.length > 0 ? Math.round(items.reduce((s, i) => s + i.rate, 0) / items.length) : 0,
  };

  // ── Form helpers ───────────────────────────────────────────────────────
  const openNew = () => {
    setEditingItem(null);
    setForm({ ...EMPTY_FORM(), projectId: selectedProject });
    setFormError(""); setFormWarning("");
    setShowForm(true);
  };

  const openEdit = (item) => {
    setEditingItem(item);
    setForm({
      projectId: String(item.projectId),
      itemCode: item.itemCode,
      description: item.description,
      category: item.category,
      unit: item.unit,
      quantity: String(item.quantity),
      rate: String(item.rate),
    });
    setFormError(""); setFormWarning("");
    setShowForm(true);
  };

  const livePreview = Math.round((parseFloat(form.quantity) || 0) * (parseFloat(form.rate) || 0));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError(""); setFormWarning("");
    setSubmitting(true);
    try {
      const payload = {
        projectId: parseInt(form.projectId),
        itemCode: form.itemCode,
        description: form.description,
        category: form.category,
        unit: form.unit,
        quantity: parseFloat(form.quantity),
        rate: parseFloat(form.rate),
      };

      if (editingItem) {
        const result = await updateBOQItem(editingItem.id, payload);
        if (result.warning) setFormWarning(result.warning);
        setItems((prev) => prev.map((i) => (i.id === editingItem.id ? { ...result } : i)));
        setTotalBOQCost((prev) => prev - editingItem.estimatedAmount + result.estimatedAmount);
      } else {
        const created = await createBOQItem(payload);
        setItems((prev) => [...prev, created]);
        setTotalBOQCost((prev) => prev + created.estimatedAmount);
      }

      if (!formWarning) { setShowForm(false); setEditingItem(null); }
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (item) => {
    if (!confirm(`Delete BOQ item "${item.description}"? This cannot be undone.`)) return;
    setDeleteLoading(item.id);
    try {
      await deleteBOQItem(item.id);
      setItems((prev) => prev.filter((i) => i.id !== item.id));
      setTotalBOQCost((prev) => prev - item.estimatedAmount);
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleteLoading(null);
    }
  };

  // Category breakdown
  const catBreakdown = CATEGORIES.map((cat) => {
    const catItems = items.filter((i) => i.category === cat);
    return { cat, count: catItems.length, total: catItems.reduce((s, i) => s + i.estimatedAmount, 0) };
  }).filter((c) => c.count > 0);

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <Loader2 className="w-8 h-8 text-emerald-500 animate-spin" />
    </div>
  );

  return (
    <div className="space-y-6 animate-fade-up">
      {/* ── Header ──────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <List className="w-6 h-6 text-emerald-600" />
            Bill of Quantities (BOQ)
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Project-level planned work items — quantity × rate = estimated amount
          </p>
        </div>
        {selectedProject && (
          <button onClick={openNew}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl gradient-primary text-white text-sm font-semibold shadow-md hover:opacity-90 transition-all">
            <Plus className="w-4 h-4" /> Add BOQ Item
          </button>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
          <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
          <button onClick={() => setError("")} className="ml-auto"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* ── Project Selector ─────────────────────────────────────────── */}
      <div className="glass-card p-4">
        <label className="block text-xs font-semibold text-slate-600 mb-2">Select Project</label>
        <select className="input-field max-w-sm"
          value={selectedProject} onChange={(e) => { setSelectedProject(e.target.value); setShowForm(false); }}>
          <option value="">— Select a project to view its BOQ —</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.location})</option>)}
        </select>
      </div>

      {!selectedProject ? (
        <div className="glass-card flex flex-col items-center justify-center py-20 text-slate-400">
          <List className="w-14 h-14 mb-3 opacity-20" />
          <p className="font-medium">Select a project to view its BOQ</p>
        </div>
      ) : (
        <>
          {/* ── Stats ────────────────────────────────────────────────── */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { label: "BOQ Items",      value: stats.itemCount, color: "text-slate-700" },
              { label: "Categories",     value: stats.categories, color: "text-blue-700" },
              { label: "Avg Item Rate",  value: formatINR(stats.avgRate), color: "text-slate-600" },
              { label: "Total BOQ Cost", value: formatINR(stats.totalCost), color: "text-emerald-700" },
            ].map((s) => (
              <div key={s.label} className="glass-card p-4">
                <div className={`text-xl font-bold ${s.color}`}>{s.value}</div>
                <div className="text-xs text-slate-500 mt-0.5">{s.label}</div>
              </div>
            ))}
          </div>

          {/* ── Category Breakdown ────────────────────────────────────── */}
          {catBreakdown.length > 0 && (
            <div className="glass-card p-4">
              <h3 className="text-sm font-bold text-slate-700 mb-3">Cost by Category</h3>
              <div className="flex flex-wrap gap-2">
                {catBreakdown.map(({ cat, count, total }) => (
                  <button key={cat} onClick={() => setFilterCategory(filterCategory === cat ? "" : cat)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                      filterCategory === cat ? "ring-2 ring-emerald-500" : ""
                    } ${CAT_COLORS[cat] || "bg-slate-100 text-slate-600"}`}>
                    {cat} <span className="opacity-70">({count})</span>
                    <span className="font-bold">{formatINR(total)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ── Add/Edit Form ─────────────────────────────────────────── */}
          <AnimatePresence>
            {showForm && (
              <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
                className="glass-card p-5 border-emerald-100">
                <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2">
                  {editingItem ? <Pencil className="w-4 h-4 text-emerald-600" /> : <Plus className="w-4 h-4 text-emerald-600" />}
                  {editingItem ? `Edit: ${editingItem.description}` : "Add New BOQ Item"}
                </h3>

                <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Item Code</label>
                    <input className="input-field" placeholder="Auto-assigned if blank"
                      value={form.itemCode} onChange={(e) => setForm((f) => ({ ...f, itemCode: e.target.value }))} />
                  </div>
                  <div className="lg:col-span-2">
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Description *</label>
                    <input className="input-field" placeholder="Work item description" required
                      value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Category *</label>
                    <select className="input-field" required
                      value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}>
                      {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Unit *</label>
                    <input className="input-field" placeholder="cum / sqm / rmt / nos" required
                      value={form.unit} onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Quantity *</label>
                    <input type="number" min="0" step="0.01" className="input-field" placeholder="0" required
                      value={form.quantity} onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Rate (₹) *</label>
                    <input type="number" min="0" step="0.01" className="input-field" placeholder="0" required
                      value={form.rate} onChange={(e) => setForm((f) => ({ ...f, rate: e.target.value }))} />
                  </div>
                  <div className="flex flex-col justify-end">
                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-center">
                      <div className="text-xs text-slate-500">Est. Amount (server calc)</div>
                      <div className="text-lg font-bold text-emerald-700">{formatINR(livePreview)}</div>
                      <div className="text-xs text-slate-400">= {form.quantity || "0"} × ₹{form.rate || "0"}</div>
                    </div>
                  </div>

                  {formWarning && (
                    <div className="col-span-full flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-sm">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> {formWarning}
                    </div>
                  )}
                  {formError && (
                    <div className="col-span-full flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> {formError}
                    </div>
                  )}

                  <div className="col-span-full flex gap-3">
                    <button type="submit" disabled={submitting}
                      className="flex items-center gap-2 px-5 py-2.5 rounded-xl gradient-primary text-white text-sm font-semibold disabled:opacity-60">
                      {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                      {submitting ? "Saving…" : (editingItem ? "Update Item" : "Add Item")}
                    </button>
                    <button type="button" onClick={() => { setShowForm(false); setEditingItem(null); }}
                      className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-sm font-semibold hover:bg-slate-50">
                      Cancel
                    </button>
                  </div>
                </form>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ── Filters ──────────────────────────────────────────────── */}
          <div className="glass-card p-4 flex flex-wrap gap-3 items-center">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input className="input-field pl-9 text-sm" placeholder="Search description or code…"
                value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <select className="input-field text-sm w-auto min-w-[140px]"
              value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)}>
              <option value="">All Categories</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            {(filterCategory || search) && (
              <button onClick={() => { setFilterCategory(""); setSearch(""); }}
                className="text-sm text-slate-400 hover:text-slate-700 flex items-center gap-1">
                <X className="w-3.5 h-3.5" /> Clear
              </button>
            )}
          </div>

          {/* ── BOQ Table ────────────────────────────────────────────── */}
          <div className="glass-card overflow-hidden">
            {items.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                <List className="w-12 h-12 mb-3 opacity-30" />
                <p className="font-medium">No BOQ items found</p>
                <p className="text-sm">Add the first item using the button above.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-slate-100">
                    <tr>
                      {["Code","Description","Category","Unit","Quantity","Rate (₹)","Estimated Amount","Actions"].map((h) => (
                        <th key={h} className="text-left py-3 px-3 text-xs font-semibold text-slate-500 whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {items.map((item) => (
                      <motion.tr key={item.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                        className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3 px-3 font-mono text-xs text-slate-500">{item.itemCode}</td>
                        <td className="py-3 px-3 font-medium text-slate-800 max-w-[200px]">{item.description}</td>
                        <td className="py-3 px-3">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${CAT_COLORS[item.category] || "bg-slate-100 text-slate-500"}`}>
                            {item.category}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-slate-600">{item.unit}</td>
                        <td className="py-3 px-3 text-right font-semibold text-slate-700">{item.quantity.toLocaleString("en-IN")}</td>
                        <td className="py-3 px-3 text-right text-slate-600">{formatINR(item.rate)}</td>
                        <td className="py-3 px-3 text-right font-bold text-emerald-700">{formatINR(item.estimatedAmount)}</td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1">
                            <button onClick={() => openEdit(item)}
                              className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors" title="Edit">
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button onClick={() => handleDelete(item)} disabled={deleteLoading === item.id}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Delete">
                              {deleteLoading === item.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                            </button>
                          </div>
                        </td>
                      </motion.tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-50 border-t-2 border-slate-200">
                    <tr>
                      <td colSpan={6} className="py-3 px-3 text-right font-bold text-slate-700">
                        Total BOQ Planned Cost
                        <span className="text-xs font-normal text-slate-400 ml-2">(backend-calculated)</span>
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-emerald-700 text-base">{formatINR(totalBOQCost)}</td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
