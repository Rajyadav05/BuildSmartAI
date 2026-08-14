"use client";
import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Wallet,
  Plus,
  Search,
  Pencil,
  Trash2,
  Loader2,
  AlertTriangle,
  X,
  CheckCircle2,
  Info,
  Building2,
  Filter,
  Calendar,
  Layers,
  Truck,
  Zap,
  Package,
  Check,
  CreditCard,
} from "lucide-react";
import {
  getProjects,
  getDirectCosts,
  createDirectCost,
  updateDirectCost,
  deleteDirectCost,
} from "@/lib/api";

const formatINR = (n) => {
  if (!n && n !== 0) return "₹0";
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2)} Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(2)} L`;
  return `₹${Number(n).toLocaleString("en-IN")}`;
};

const CATEGORIES = [
  { key: "MATERIAL", label: "Material", icon: Package, color: "bg-blue-50 text-blue-700 border-blue-200" },
  { key: "EQUIPMENT", label: "Equipment", icon: Zap, color: "bg-amber-50 text-amber-700 border-amber-200" },
  { key: "TRANSPORTATION", label: "Transportation", icon: Truck, color: "bg-purple-50 text-purple-700 border-purple-200" },
  { key: "SITE_OVERHEAD", label: "Site Overhead", icon: Building2, color: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  { key: "OTHER", label: "Other", icon: Layers, color: "bg-slate-100 text-slate-700 border-slate-200" },
];

const CAT_BADGE_MAP = {
  MATERIAL: "bg-blue-50 text-blue-700 border-blue-200",
  EQUIPMENT: "bg-amber-50 text-amber-700 border-amber-200",
  TRANSPORTATION: "bg-purple-50 text-purple-700 border-purple-200",
  SITE_OVERHEAD: "bg-emerald-50 text-emerald-700 border-emerald-200",
  OTHER: "bg-slate-100 text-slate-700 border-slate-200",
};

const PAYMENT_STATUS_MAP = {
  PAID: { label: "PAID", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  PARTIALLY_PAID: { label: "PARTIAL", cls: "bg-amber-50 text-amber-700 border-amber-200" },
  UNPAID: { label: "UNPAID", cls: "bg-red-50 text-red-700 border-red-200" },
};

const EMPTY_FORM = () => ({
  projectId: "",
  date: new Date().toISOString().split("T")[0],
  category: "MATERIAL",
  description: "",
  vendor: "",
  invoiceNumber: "",
  quantity: "",
  unit: "bags",
  rate: "",
  paymentStatus: "UNPAID",
  notes: "",
});

export default function DirectCostsPage() {
  const [projects, setProjects] = useState([]);
  const [costs, setCosts] = useState([]);
  const [totalCost, setTotalCost] = useState(0);
  const [categoryBreakdown, setCategoryBreakdown] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [selectedProject, setSelectedProject] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [filterPayment, setFilterPayment] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [search, setSearch] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM());
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(null);

  // ── Load Projects ────────────────────────────────────────────────────────
  useEffect(() => {
    getProjects()
      .then((data) => {
        setProjects(data);
        if (data.length > 0) {
          setSelectedProject(String(data[0].id));
        }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  // ── Load Direct Costs ───────────────────────────────────────────────────
  const reloadDirectCosts = useCallback(async () => {
    if (!selectedProject) {
      setCosts([]);
      setTotalCost(0);
      setCategoryBreakdown({});
      return;
    }
    const params = { projectId: selectedProject };
    if (filterCategory) params.category = filterCategory;
    if (filterPayment) params.paymentStatus = filterPayment;
    if (dateFrom) params.dateFrom = dateFrom;
    if (dateTo) params.dateTo = dateTo;
    if (search) params.search = search;

    try {
      const data = await getDirectCosts(params);
      setCosts(data.costs || []);
      setTotalCost(data.totalAmount || 0);
      setCategoryBreakdown(data.categoryBreakdown || {});
    } catch (e) {
      setError(e.message);
    }
  }, [selectedProject, filterCategory, filterPayment, dateFrom, dateTo, search]);

  useEffect(() => {
    reloadDirectCosts();
  }, [reloadDirectCosts]);

  // ── Form Handlers ───────────────────────────────────────────────────────
  const openNew = () => {
    setEditingItem(null);
    setForm({
      ...EMPTY_FORM(),
      projectId: selectedProject || (projects[0] ? String(projects[0].id) : ""),
    });
    setFormError("");
    setShowForm(true);
  };

  const openEdit = (item) => {
    setEditingItem(item);
    setForm({
      projectId: String(item.projectId),
      date: item.date,
      category: item.category,
      description: item.description,
      vendor: item.vendor || "",
      invoiceNumber: item.invoiceNumber || "",
      quantity: String(item.quantity),
      unit: item.unit || "",
      rate: String(item.rate),
      paymentStatus: item.paymentStatus || "UNPAID",
      notes: item.notes || "",
    });
    setFormError("");
    setShowForm(true);
  };

  const handleLumpSumToggle = () => {
    setForm((f) => ({
      ...f,
      quantity: "1",
      unit: "LS",
    }));
  };

  const livePreview = Math.round(
    (parseFloat(form.quantity) || 0) * (parseFloat(form.rate) || 0)
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");
    setSubmitting(true);
    try {
      const payload = {
        projectId: parseInt(form.projectId),
        date: form.date,
        category: form.category,
        description: form.description,
        vendor: form.vendor,
        invoiceNumber: form.invoiceNumber,
        quantity: parseFloat(form.quantity),
        unit: form.unit,
        rate: parseFloat(form.rate),
        paymentStatus: form.paymentStatus,
        notes: form.notes,
      };

      if (editingItem) {
        await updateDirectCost(editingItem.id, payload);
        setSuccess("Direct cost record updated successfully!");
      } else {
        await createDirectCost(payload);
        setSuccess("Direct cost record created successfully!");
      }

      setShowForm(false);
      setEditingItem(null);
      await reloadDirectCosts();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (item) => {
    if (!confirm(`Delete cost record "${item.description}" (${formatINR(item.amount)})? This cannot be undone.`)) {
      return;
    }
    setDeleteLoading(item.id);
    try {
      await deleteDirectCost(item.id);
      setSuccess("Direct cost record deleted.");
      await reloadDirectCosts();
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleteLoading(null);
    }
  };

  const clearFilters = () => {
    setFilterCategory("");
    setFilterPayment("");
    setDateFrom("");
    setDateTo("");
    setSearch("");
  };

  const selectedProjObj = projects.find((p) => String(p.id) === String(selectedProject));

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
            <Wallet className="w-6 h-6 text-emerald-600" />
            Direct Cost Management
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Record direct project expenses: Materials, Equipment, Transport, Site Overhead & Miscellaneous
          </p>
        </div>
        {selectedProject && (
          <button
            onClick={openNew}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl gradient-primary text-white text-sm font-semibold shadow-md hover:opacity-90 transition-all"
          >
            <Plus className="w-4 h-4" /> Add Expense
          </button>
        )}
      </div>

      {/* ── Alerts ──────────────────────────────────────────────────── */}
      {error && (
        <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
          <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
          <button onClick={() => setError("")} className="ml-auto">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {success && (
        <div className="flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-700 text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {success}
          <button onClick={() => setSuccess("")} className="ml-auto">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ── Project Selector ─────────────────────────────────────────── */}
      <div className="glass-card p-4">
        <label className="block text-xs font-semibold text-slate-600 mb-2 flex items-center gap-1.5">
          <Building2 className="w-3.5 h-3.5 text-emerald-600" /> Select Project
        </label>
        <select
          className="input-field max-w-sm"
          value={selectedProject}
          onChange={(e) => {
            setSelectedProject(e.target.value);
            setShowForm(false);
          }}
        >
          <option value="">— Select a project —</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.location})
            </option>
          ))}
        </select>
        {selectedProjObj && (
          <p className="text-xs text-slate-400 mt-2">
            Client: {selectedProjObj.clientName} &nbsp;·&nbsp; Budget: {formatINR(selectedProjObj.budget)} &nbsp;·&nbsp; Status: {selectedProjObj.status.replace("_", " ")}
          </p>
        )}
      </div>

      {!selectedProject ? (
        <div className="glass-card flex flex-col items-center justify-center py-20 text-slate-400">
          <Wallet className="w-14 h-14 mb-3 opacity-20" />
          <p className="font-medium">Select a project to manage direct expenses</p>
        </div>
      ) : (
        <>
          {/* ── Summary Cards ──────────────────────────────────────────── */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="glass-card p-4 ring-2 ring-emerald-500/20 col-span-2 sm:col-span-1">
              <div className="text-xs font-semibold text-slate-500">Total Direct Cost</div>
              <div className="text-xl font-bold text-emerald-700 mt-1">{formatINR(totalCost)}</div>
              <div className="text-xs text-slate-400 mt-0.5">{costs.length} recorded items</div>
            </div>
            {CATEGORIES.map((cat) => {
              const amount = categoryBreakdown[cat.key] || 0;
              const Icon = cat.icon;
              return (
                <div key={cat.key} className="glass-card p-4">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-semibold text-slate-500">{cat.label}</div>
                    <Icon className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                  <div className="text-lg font-bold text-slate-800 mt-1">{formatINR(amount)}</div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {totalCost > 0 ? `${Math.round((amount / totalCost) * 100)}% of direct` : "0%"}
                  </div>
                </div>
              );
            })}
          </div>

          {/* ── Category Filter Chips ─────────────────────────────────── */}
          <div className="glass-card p-4">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-bold text-slate-600 uppercase tracking-wider">Quick Category Filter</h3>
              {filterCategory && (
                <button
                  onClick={() => setFilterCategory("")}
                  className="text-xs text-slate-400 hover:text-slate-600 flex items-center gap-1"
                >
                  <X className="w-3 h-3" /> Show All
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setFilterCategory("")}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                  filterCategory === ""
                    ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                    : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                }`}
              >
                All Categories ({costs.length})
              </button>
              {CATEGORIES.map((cat) => {
                const count = costs.filter((c) => c.category === cat.key).length;
                const isSelected = filterCategory === cat.key;
                return (
                  <button
                    key={cat.key}
                    onClick={() => setFilterCategory(isSelected ? "" : cat.key)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                      isSelected
                        ? "ring-2 ring-emerald-500 " + cat.color
                        : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <span>{cat.label}</span>
                    <span className="opacity-60">({count})</span>
                    <span className="font-bold ml-1">{formatINR(categoryBreakdown[cat.key] || 0)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ── Add/Edit Expense Form ──────────────────────────────────── */}
          <AnimatePresence>
            {showForm && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="glass-card p-5 border-emerald-200"
              >
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-bold text-slate-800 flex items-center gap-2">
                    {editingItem ? <Pencil className="w-4 h-4 text-emerald-600" /> : <Plus className="w-4 h-4 text-emerald-600" />}
                    {editingItem ? `Edit Direct Cost: ${editingItem.description}` : "Record New Direct Expense"}
                  </h3>
                  <button
                    onClick={() => {
                      setShowForm(false);
                      setEditingItem(null);
                    }}
                    className="text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Expense Date *</label>
                    <input
                      type="date"
                      className="input-field"
                      required
                      value={form.date}
                      onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Category *</label>
                    <select
                      className="input-field"
                      required
                      value={form.category}
                      onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Description / Item Name *</label>
                    <input
                      type="text"
                      className="input-field"
                      placeholder="e.g., Ultratech Cement 100 bags, JCB Excavator 3 days, etc."
                      required
                      value={form.description}
                      onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Vendor / Supplier</label>
                    <input
                      type="text"
                      className="input-field"
                      placeholder="e.g., Apex Earthmovers, Ultratech Depot"
                      value={form.vendor}
                      onChange={(e) => setForm((f) => ({ ...f, vendor: e.target.value }))}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Invoice / Reference #</label>
                    <input
                      type="text"
                      className="input-field"
                      placeholder="e.g., INV-2026-089"
                      value={form.invoiceNumber}
                      onChange={(e) => setForm((f) => ({ ...f, invoiceNumber: e.target.value }))}
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-slate-600">Quantity & Unit *</label>
                      <button
                        type="button"
                        onClick={handleLumpSumToggle}
                        className="text-[10px] text-emerald-600 font-bold hover:underline"
                      >
                        Set Lump Sum (LS)
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        className="input-field"
                        placeholder="Qty"
                        required
                        value={form.quantity}
                        onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))}
                      />
                      <input
                        type="text"
                        className="input-field"
                        placeholder="Unit (bags, tons, days, LS)"
                        required
                        value={form.unit}
                        onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Rate per Unit (₹) *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="input-field"
                      placeholder="Rate (₹)"
                      required
                      value={form.rate}
                      onChange={(e) => setForm((f) => ({ ...f, rate: e.target.value }))}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Payment Status *</label>
                    <select
                      className="input-field"
                      value={form.paymentStatus}
                      onChange={(e) => setForm((f) => ({ ...f, paymentStatus: e.target.value }))}
                    >
                      <option value="PAID">PAID (Settled)</option>
                      <option value="PARTIALLY_PAID">PARTIALLY PAID</option>
                      <option value="UNPAID">UNPAID (Pending)</option>
                    </select>
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Notes / Location / Purpose</label>
                    <input
                      type="text"
                      className="input-field"
                      placeholder="e.g., Slab casting batch 1, underground tank, etc."
                      value={form.notes}
                      onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                    />
                  </div>

                  <div className="flex flex-col justify-end">
                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-center">
                      <div className="text-[11px] text-slate-500 font-medium">Calculated Amount (Server Authority)</div>
                      <div className="text-lg font-bold text-emerald-700">{formatINR(livePreview)}</div>
                      <div className="text-[10px] text-slate-400">
                        {form.quantity || 0} {form.unit || "units"} × ₹{form.rate || 0}
                      </div>
                    </div>
                  </div>

                  {formError && (
                    <div className="col-span-full flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> {formError}
                    </div>
                  )}

                  <div className="col-span-full flex gap-3 mt-2">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex items-center gap-2 px-5 py-2.5 rounded-xl gradient-primary text-white text-sm font-semibold disabled:opacity-60"
                    >
                      {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                      {submitting ? "Saving…" : editingItem ? "Update Record" : "Save Direct Expense"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowForm(false);
                        setEditingItem(null);
                      }}
                      className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-sm font-semibold hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ── Filters Bar ───────────────────────────────────────────── */}
          <div className="glass-card p-4 flex flex-wrap gap-3 items-center">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                className="input-field pl-9 text-sm"
                placeholder="Search description, vendor, invoice #, notes…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              className="input-field text-sm w-auto min-w-[130px]"
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
            >
              <option value="">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>

            <select
              className="input-field text-sm w-auto min-w-[130px]"
              value={filterPayment}
              onChange={(e) => setFilterPayment(e.target.value)}
            >
              <option value="">All Payments</option>
              <option value="PAID">Paid</option>
              <option value="PARTIALLY_PAID">Partially Paid</option>
              <option value="UNPAID">Unpaid</option>
            </select>

            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <span>From:</span>
              <input
                type="date"
                className="input-field text-xs py-1.5 w-auto"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
              />
            </div>

            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <span>To:</span>
              <input
                type="date"
                className="input-field text-xs py-1.5 w-auto"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
              />
            </div>

            {(filterCategory || filterPayment || dateFrom || dateTo || search) && (
              <button
                onClick={clearFilters}
                className="text-xs text-slate-400 hover:text-slate-700 flex items-center gap-1 ml-auto"
              >
                <X className="w-3.5 h-3.5" /> Clear Filters
              </button>
            )}
          </div>

          {/* ── Direct Costs Table ────────────────────────────────────── */}
          <div className="glass-card overflow-hidden">
            {costs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                <Wallet className="w-12 h-12 mb-3 opacity-30" />
                <p className="font-medium">No direct cost records found</p>
                <p className="text-sm">Click "Add Expense" above to record site procurement, machinery, or overheads.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-slate-100 bg-slate-50/50">
                    <tr>
                      <th className="text-left py-3 px-3 text-xs font-semibold text-slate-500 whitespace-nowrap">Date</th>
                      <th className="text-left py-3 px-3 text-xs font-semibold text-slate-500 whitespace-nowrap">Category</th>
                      <th className="text-left py-3 px-3 text-xs font-semibold text-slate-500">Description & Notes</th>
                      <th className="text-left py-3 px-3 text-xs font-semibold text-slate-500">Vendor / Supplier</th>
                      <th className="text-left py-3 px-3 text-xs font-semibold text-slate-500 whitespace-nowrap">Invoice #</th>
                      <th className="text-right py-3 px-3 text-xs font-semibold text-slate-500 whitespace-nowrap">Qty & Unit</th>
                      <th className="text-right py-3 px-3 text-xs font-semibold text-slate-500 whitespace-nowrap">Rate (₹)</th>
                      <th className="text-right py-3 px-3 text-xs font-semibold text-slate-500 whitespace-nowrap">Amount</th>
                      <th className="text-center py-3 px-3 text-xs font-semibold text-slate-500 whitespace-nowrap">Payment</th>
                      <th className="text-center py-3 px-3 text-xs font-semibold text-slate-500 whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {costs.map((item) => {
                      const pStatus = PAYMENT_STATUS_MAP[item.paymentStatus] || PAYMENT_STATUS_MAP.UNPAID;
                      return (
                        <motion.tr
                          key={item.id}
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          className="hover:bg-slate-50/60 transition-colors"
                        >
                          <td className="py-3 px-3 text-xs text-slate-600 font-mono whitespace-nowrap">{item.date}</td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                                CAT_BADGE_MAP[item.category] || "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {item.category.replace("_", " ")}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-medium text-slate-800">{item.description}</div>
                            {item.notes && <div className="text-xs text-slate-400 mt-0.5">{item.notes}</div>}
                          </td>
                          <td className="py-3 px-3 text-slate-600 text-xs">{item.vendor || "—"}</td>
                          <td className="py-3 px-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                            {item.invoiceNumber || "—"}
                          </td>
                          <td className="py-3 px-3 text-right text-slate-700 whitespace-nowrap font-medium">
                            {item.quantity} <span className="text-xs text-slate-400">{item.unit}</span>
                          </td>
                          <td className="py-3 px-3 text-right text-slate-600 whitespace-nowrap">
                            {formatINR(item.rate)}
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-slate-900 whitespace-nowrap">
                            {formatINR(item.amount)}
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${pStatus.cls}`}>
                              {pStatus.label}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                onClick={() => openEdit(item)}
                                className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                title="Edit"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDelete(item)}
                                disabled={deleteLoading === item.id}
                                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                title="Delete"
                              >
                                {deleteLoading === item.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </td>
                        </motion.tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-slate-50 border-t-2 border-slate-200">
                    <tr>
                      <td colSpan={7} className="py-3 px-3 text-right font-bold text-slate-700">
                        Total Filtered Direct Costs
                        <span className="text-xs font-normal text-slate-400 ml-2">(contributes to Actual Cost)</span>
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-emerald-700 text-base whitespace-nowrap">
                        {formatINR(totalCost)}
                      </td>
                      <td colSpan={2} />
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
