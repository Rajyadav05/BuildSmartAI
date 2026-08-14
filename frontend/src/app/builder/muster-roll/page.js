"use client";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ClipboardList, Plus, Search, Users, CheckCircle2, XCircle, Clock, Loader2,
  AlertTriangle, X, Banknote, Calendar, Building2, Filter, Download,
  UserPlus, Pencil, Trash2, ChevronDown, BarChart3,
} from "lucide-react";
import {
  getProjects, getWorkers, getMusterRoll, createMusterEntry, createBulkMusterEntries,
  createWorker, getMusterRollSummary, deleteMusterEntry,
} from "@/lib/api";

const formatINR = (n) => {
  if (!n && n !== 0) return "₹0";
  return `₹${Number(n).toLocaleString("en-IN")}`;
};

const ATT_META = {
  PRESENT:  { label: "Present",  color: "bg-emerald-50 text-emerald-700 border-emerald-200", dot: "bg-emerald-500" },
  HALF_DAY: { label: "Half Day", color: "bg-amber-50  text-amber-700  border-amber-200",     dot: "bg-amber-500"  },
  ABSENT:   { label: "Absent",   color: "bg-red-50    text-red-700    border-red-200",        dot: "bg-red-500"    },
};

const CATEGORIES = ["Mason", "Helper", "Electrician", "Plumber", "Carpenter", "Supervisor", "Welder", "Painter", "Other"];

const TODAY = new Date().toISOString().split("T")[0];
const THIS_MONTH = new Date().getMonth() + 1;
const THIS_YEAR = new Date().getFullYear();

const EMPTY_WORKER_FORM = () => ({
  name: "", workerId: "", contractor: "", projectId: "", category: "Mason",
  phone: "", wageRate: 700, overtimeRate: 120,
});

const EMPTY_ENTRY_FORM = () => ({
  workerId: "", projectId: "", date: TODAY,
  attendance: "PRESENT", hoursWorked: 8, overtimeHours: 0,
  wageRate: "", overtimeRate: "", remarks: "",
});

export default function MusterRollPage() {
  const [projects, setProjects] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Tabs: attendance | bulk | summary | workers
  const [tab, setTab] = useState("attendance");

  // Filters
  const [filterProject, setFilterProject] = useState("");
  const [filterDate, setFilterDate] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [filterAttendance, setFilterAttendance] = useState("");
  const [search, setSearch] = useState("");

  // Attendance Entry form
  const [showEntryForm, setShowEntryForm] = useState(false);
  const [entryForm, setEntryForm] = useState(EMPTY_ENTRY_FORM());
  const [entryLoading, setEntryLoading] = useState(false);
  const [entryError, setEntryError] = useState("");

  // Worker form
  const [showWorkerForm, setShowWorkerForm] = useState(false);
  const [workerForm, setWorkerForm] = useState(EMPTY_WORKER_FORM());
  const [workerLoading, setWorkerLoading] = useState(false);
  const [workerError, setWorkerError] = useState("");

  // Bulk entry
  const [bulkProject, setBulkProject] = useState("");
  const [bulkDate, setBulkDate] = useState(TODAY);
  const [bulkRows, setBulkRows] = useState([]);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkError, setBulkError] = useState("");
  const [bulkSuccess, setBulkSuccess] = useState("");

  // Summary
  const [summaryProject, setSummaryProject] = useState("");
  const [summaryMonth, setSummaryMonth] = useState(THIS_MONTH);
  const [summaryYear, setSummaryYear] = useState(THIS_YEAR);
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(false);

  // Action loading
  const [deleteLoading, setDeleteLoading] = useState(null);

  // ── Load data ──────────────────────────────────────────────────────────
  useEffect(() => {
    Promise.all([getProjects(), getWorkers(), getMusterRoll()])
      .then(([projs, wks, ents]) => {
        setProjects(projs);
        setWorkers(wks);
        setEntries(ents);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const reloadEntries = async () => {
    try {
      const params = {};
      if (filterProject) params.projectId = filterProject;
      if (filterDate) params.date = filterDate;
      if (filterCategory) params.category = filterCategory;
      if (filterAttendance) params.attendance = filterAttendance;
      if (search) params.search = search;
      const data = await getMusterRoll(params);
      setEntries(data);
    } catch (e) {
      setError(e.message);
    }
  };

  useEffect(() => { if (!loading) reloadEntries(); }, [filterProject, filterDate, filterCategory, filterAttendance, search]);

  // ── Stats (today) ──────────────────────────────────────────────────────
  const todayEntries = entries.filter((e) => e.date === TODAY);
  const stats = {
    totalWorkers: workers.length,
    presentToday: todayEntries.filter((e) => e.attendance === "PRESENT").length,
    absentToday:  todayEntries.filter((e) => e.attendance === "ABSENT").length,
    halfToday:    todayEntries.filter((e) => e.attendance === "HALF_DAY").length,
    labourToday:  todayEntries.reduce((s, e) => s + e.totalLabourCost, 0),
  };

  // ── Auto-fill worker rate when selected ───────────────────────────────
  const handleWorkerSelect = (workerId) => {
    const w = workers.find((wk) => wk.id === parseInt(workerId));
    setEntryForm((f) => ({
      ...f,
      workerId,
      projectId: w ? String(w.projectId) : f.projectId,
      wageRate: w ? w.wageRate : f.wageRate,
      overtimeRate: w ? w.overtimeRate : f.overtimeRate,
    }));
  };

  // ── Attendance entry submit ────────────────────────────────────────────
  const handleEntrySubmit = async (e) => {
    e.preventDefault();
    setEntryError("");
    setEntryLoading(true);
    try {
      const saved = await createMusterEntry({
        ...entryForm,
        workerId: parseInt(entryForm.workerId),
        projectId: parseInt(entryForm.projectId),
        hoursWorked: parseFloat(entryForm.hoursWorked) || 0,
        overtimeHours: parseFloat(entryForm.overtimeHours) || 0,
        wageRate: parseFloat(entryForm.wageRate) || undefined,
        overtimeRate: parseFloat(entryForm.overtimeRate) || undefined,
      });
      setEntries((prev) => [saved, ...prev]);
      setEntryForm(EMPTY_ENTRY_FORM());
      setShowEntryForm(false);
    } catch (err) {
      setEntryError(err.message);
    } finally {
      setEntryLoading(false);
    }
  };

  // ── Worker submit ──────────────────────────────────────────────────────
  const handleWorkerSubmit = async (e) => {
    e.preventDefault();
    setWorkerError("");
    setWorkerLoading(true);
    try {
      const saved = await createWorker({
        ...workerForm,
        projectId: parseInt(workerForm.projectId),
        wageRate: parseFloat(workerForm.wageRate) || 0,
        overtimeRate: parseFloat(workerForm.overtimeRate) || 0,
      });
      setWorkers((prev) => [...prev, saved]);
      setWorkerForm(EMPTY_WORKER_FORM());
      setShowWorkerForm(false);
    } catch (err) {
      setWorkerError(err.message);
    } finally {
      setWorkerLoading(false);
    }
  };

  // ── Bulk setup (populate rows when project selected) ──────────────────
  const setupBulkRows = (projectId) => {
    const pId = parseInt(projectId);
    const projectWorkers = workers.filter((w) => w.projectId === pId);
    setBulkRows(projectWorkers.map((w) => ({
      workerId: w.id,
      workerName: w.name,
      workerCode: w.workerId,
      category: w.category,
      wageRate: w.wageRate,
      attendance: "PRESENT",
      hoursWorked: 8,
      overtimeHours: 0,
      remarks: "",
    })));
  };

  const updateBulkRow = (idx, field, value) => {
    setBulkRows((rows) => {
      const r = [...rows];
      r[idx] = { ...r[idx], [field]: value };
      return r;
    });
  };

  const handleBulkSubmit = async (e) => {
    e.preventDefault();
    setBulkError("");
    setBulkSuccess("");
    if (!bulkProject) { setBulkError("Please select a project."); return; }
    if (!bulkDate) { setBulkError("Please select a date."); return; }
    if (bulkRows.length === 0) { setBulkError("No workers found for selected project."); return; }
    setBulkLoading(true);
    try {
      const result = await createBulkMusterEntries({
        projectId: parseInt(bulkProject),
        date: bulkDate,
        entries: bulkRows.map((r) => ({
          workerId: r.workerId,
          attendance: r.attendance,
          hoursWorked: parseFloat(r.hoursWorked) || 0,
          overtimeHours: parseFloat(r.overtimeHours) || 0,
          remarks: r.remarks,
        })),
      });
      setBulkSuccess(`Saved ${result.saved} attendance entries.`);
      const freshEntries = await getMusterRoll({});
      setEntries(freshEntries);
    } catch (err) {
      setBulkError(err.message);
    } finally {
      setBulkLoading(false);
    }
  };

  // ── Summary ────────────────────────────────────────────────────────────
  const handleLoadSummary = async () => {
    if (!summaryProject) { setError("Select a project to view summary."); return; }
    setSummaryLoading(true);
    try {
      const data = await getMusterRollSummary({ projectId: summaryProject, month: summaryMonth, year: summaryYear });
      setSummary(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setSummaryLoading(false);
    }
  };

  // ── Delete entry ───────────────────────────────────────────────────────
  const handleDelete = async (entryId) => {
    if (!confirm("Delete this attendance entry?")) return;
    setDeleteLoading(entryId);
    try {
      await deleteMusterEntry(entryId);
      setEntries((prev) => prev.filter((e) => e.id !== entryId));
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleteLoading(null);
    }
  };

  const TABS = [
    { id: "attendance", label: "Attendance Entry", icon: ClipboardList },
    { id: "bulk",       label: "Bulk Entry",        icon: Users },
    { id: "summary",    label: "Monthly Summary",   icon: BarChart3 },
    { id: "workers",    label: "Workers",            icon: UserPlus },
  ];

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
            <ClipboardList className="w-6 h-6 text-emerald-600" />
            Muster Roll
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Labour attendance tracking and wage management
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => { setShowWorkerForm(!showWorkerForm); setWorkerError(""); }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-emerald-200 text-emerald-700 bg-emerald-50 text-sm font-semibold hover:bg-emerald-100 transition-all">
            <UserPlus className="w-4 h-4" /> Add Worker
          </button>
          <button onClick={() => { setShowEntryForm(!showEntryForm); setEntryError(""); }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl gradient-primary text-white text-sm font-semibold shadow-md hover:opacity-90 transition-all">
            {showEntryForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {showEntryForm ? "Cancel" : "Add Attendance"}
          </button>
        </div>
      </div>

      {/* ── Error Banner ─────────────────────────────────────────────── */}
      {error && (
        <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
          <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
          <button onClick={() => setError("")} className="ml-auto"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* ── Stats Cards ──────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
        {[
          { label: "Total Workers",    value: stats.totalWorkers, color: "text-slate-700",   bg: "bg-white" },
          { label: "Present Today",    value: stats.presentToday, color: "text-emerald-700", bg: "bg-emerald-50" },
          { label: "Half Day Today",   value: stats.halfToday,    color: "text-amber-700",   bg: "bg-amber-50" },
          { label: "Absent Today",     value: stats.absentToday,  color: "text-red-700",     bg: "bg-red-50" },
          { label: "Labour Cost Today",value: formatINR(stats.labourToday), color: "text-violet-700", bg: "bg-violet-50" },
        ].map((s) => (
          <div key={s.label} className={`glass-card p-4 ${s.bg}`}>
            <div className={`text-xl font-bold ${s.color}`}>{s.value}</div>
            <div className="text-xs text-slate-500 mt-0.5">{s.label}</div>
          </div>
        ))}
      </div>

      {/* ── Add Worker Form ──────────────────────────────────────────── */}
      <AnimatePresence>
        {showWorkerForm && (
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
            className="glass-card p-5 border-blue-100">
            <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-blue-600" /> Register New Worker
            </h3>
            <form onSubmit={handleWorkerSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name *</label>
                <input className="input-field" required placeholder="Worker name"
                  value={workerForm.name} onChange={(e) => setWorkerForm((f) => ({ ...f, name: e.target.value }))} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Worker ID</label>
                <input className="input-field" placeholder="Auto-assigned if blank"
                  value={workerForm.workerId} onChange={(e) => setWorkerForm((f) => ({ ...f, workerId: e.target.value }))} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Contractor *</label>
                <input className="input-field" required placeholder="Contractor name"
                  value={workerForm.contractor} onChange={(e) => setWorkerForm((f) => ({ ...f, contractor: e.target.value }))} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Project *</label>
                <select className="input-field" required
                  value={workerForm.projectId} onChange={(e) => setWorkerForm((f) => ({ ...f, projectId: e.target.value }))}>
                  <option value="">Select project</option>
                  {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Category *</label>
                <select className="input-field" required
                  value={workerForm.category} onChange={(e) => setWorkerForm((f) => ({ ...f, category: e.target.value }))}>
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Phone</label>
                <input className="input-field" placeholder="+91-..."
                  value={workerForm.phone} onChange={(e) => setWorkerForm((f) => ({ ...f, phone: e.target.value }))} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Daily Wage Rate (₹)</label>
                <input type="number" min="0" className="input-field"
                  value={workerForm.wageRate} onChange={(e) => setWorkerForm((f) => ({ ...f, wageRate: e.target.value }))} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">OT Rate (₹/hr)</label>
                <input type="number" min="0" className="input-field"
                  value={workerForm.overtimeRate} onChange={(e) => setWorkerForm((f) => ({ ...f, overtimeRate: e.target.value }))} />
              </div>
              {workerError && (
                <div className="col-span-full text-red-600 text-sm flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" /> {workerError}
                </div>
              )}
              <div className="col-span-full flex gap-3">
                <button type="submit" disabled={workerLoading}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-60">
                  {workerLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                  {workerLoading ? "Saving…" : "Register Worker"}
                </button>
                <button type="button" onClick={() => setShowWorkerForm(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-sm font-semibold hover:bg-slate-50">Cancel</button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Add Single Attendance Entry Form ─────────────────────── */}
      <AnimatePresence>
        {showEntryForm && (
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
            className="glass-card p-5 border-emerald-100">
            <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-emerald-600" /> Record Attendance Entry
            </h3>
            <form onSubmit={handleEntrySubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Worker *</label>
                <select className="input-field" required
                  value={entryForm.workerId} onChange={(e) => handleWorkerSelect(e.target.value)}>
                  <option value="">Select worker</option>
                  {workers.map((w) => <option key={w.id} value={w.id}>{w.name} ({w.workerId})</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Project *</label>
                <select className="input-field" required
                  value={entryForm.projectId} onChange={(e) => setEntryForm((f) => ({ ...f, projectId: e.target.value }))}>
                  <option value="">Select project</option>
                  {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Date *</label>
                <input type="date" className="input-field" required
                  value={entryForm.date} onChange={(e) => setEntryForm((f) => ({ ...f, date: e.target.value }))} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Attendance *</label>
                <select className="input-field" required
                  value={entryForm.attendance} onChange={(e) => setEntryForm((f) => ({ ...f, attendance: e.target.value }))}>
                  <option value="PRESENT">Present</option>
                  <option value="HALF_DAY">Half Day</option>
                  <option value="ABSENT">Absent</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Hours Worked</label>
                <input type="number" min="0" max="24" step="0.5" className="input-field"
                  value={entryForm.hoursWorked} onChange={(e) => setEntryForm((f) => ({ ...f, hoursWorked: e.target.value }))} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Overtime Hours</label>
                <input type="number" min="0" max="12" step="0.5" className="input-field"
                  value={entryForm.overtimeHours} onChange={(e) => setEntryForm((f) => ({ ...f, overtimeHours: e.target.value }))} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Wage Rate (₹/day)</label>
                <input type="number" min="0" className="input-field" placeholder="Worker default"
                  value={entryForm.wageRate} onChange={(e) => setEntryForm((f) => ({ ...f, wageRate: e.target.value }))} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">OT Rate (₹/hr)</label>
                <input type="number" min="0" className="input-field" placeholder="Worker default"
                  value={entryForm.overtimeRate} onChange={(e) => setEntryForm((f) => ({ ...f, overtimeRate: e.target.value }))} />
              </div>
              <div className="col-span-full">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Remarks</label>
                <input className="input-field" placeholder="Optional remarks"
                  value={entryForm.remarks} onChange={(e) => setEntryForm((f) => ({ ...f, remarks: e.target.value }))} />
              </div>

              {/* Wage Preview */}
              {entryForm.workerId && (
                <div className="col-span-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-600">
                  <strong className="text-slate-700">Wage Preview (indicative):</strong>{" "}
                  {entryForm.attendance === "PRESENT" ? formatINR(parseFloat(entryForm.wageRate) || 0) :
                   entryForm.attendance === "HALF_DAY" ? formatINR(Math.round((parseFloat(entryForm.wageRate) || 0) * 0.5)) : "₹0"
                  }{" "}
                  daily +{" "}
                  {formatINR(Math.round((parseFloat(entryForm.overtimeHours) || 0) * (parseFloat(entryForm.overtimeRate) || 0)))}{" OT "}
                  = <strong className="text-emerald-700">
                    {formatINR(
                      (entryForm.attendance === "PRESENT" ? (parseFloat(entryForm.wageRate) || 0) :
                       entryForm.attendance === "HALF_DAY" ? Math.round((parseFloat(entryForm.wageRate) || 0) * 0.5) : 0) +
                      Math.round((parseFloat(entryForm.overtimeHours) || 0) * (parseFloat(entryForm.overtimeRate) || 0))
                    )}{" "}total
                  </strong>
                  <span className="text-slate-400"> — backend recalculates on save</span>
                </div>
              )}

              {entryError && (
                <div className="col-span-full text-red-600 text-sm flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" /> {entryError}
                </div>
              )}
              <div className="col-span-full flex gap-3">
                <button type="submit" disabled={entryLoading}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl gradient-primary text-white text-sm font-semibold disabled:opacity-60">
                  {entryLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  {entryLoading ? "Saving…" : "Save Attendance"}
                </button>
                <button type="button" onClick={() => setShowEntryForm(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-sm font-semibold hover:bg-slate-50">Cancel</button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Tabs ─────────────────────────────────────────────────────── */}
      <div className="flex gap-1 bg-slate-100 p-1 rounded-xl w-fit flex-wrap">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} onClick={() => setTab(id)}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
              tab === id ? "bg-white shadow text-slate-800" : "text-slate-500 hover:text-slate-700"
            }`}>
            <Icon className="w-4 h-4" /> {label}
          </button>
        ))}
      </div>

      {/* ── TAB: Attendance Log ───────────────────────────────────────── */}
      {tab === "attendance" && (
        <div className="space-y-4">
          {/* Filters */}
          <div className="glass-card p-4 flex flex-wrap gap-3 items-center">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input className="input-field pl-9 text-sm" placeholder="Search worker name or ID…"
                value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <select className="input-field text-sm w-auto min-w-[140px]"
              value={filterProject} onChange={(e) => setFilterProject(e.target.value)}>
              <option value="">All Projects</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input type="date" className="input-field text-sm w-auto"
              value={filterDate} onChange={(e) => setFilterDate(e.target.value)} />
            <select className="input-field text-sm w-auto min-w-[120px]"
              value={filterAttendance} onChange={(e) => setFilterAttendance(e.target.value)}>
              <option value="">All Attendance</option>
              <option value="PRESENT">Present</option>
              <option value="HALF_DAY">Half Day</option>
              <option value="ABSENT">Absent</option>
            </select>
            <select className="input-field text-sm w-auto min-w-[120px]"
              value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)}>
              <option value="">All Categories</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div className="glass-card overflow-hidden">
            {entries.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                <ClipboardList className="w-12 h-12 mb-3 opacity-30" />
                <p className="font-medium">No attendance records found</p>
                <p className="text-sm">Add entries using the buttons above.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-slate-100">
                    <tr>
                      {["Date", "Worker", "ID", "Category", "Project", "Contractor", "Attendance", "Hours", "OT hrs", "Daily Wage", "OT Amt", "Total", ""].map((h) => (
                        <th key={h} className="text-left py-3 px-3 text-xs font-semibold text-slate-500 whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {entries.map((entry) => {
                      const am = ATT_META[entry.attendance] || ATT_META.PRESENT;
                      return (
                        <motion.tr key={entry.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                          className="hover:bg-slate-50/60 transition-colors">
                          <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">{entry.date}</td>
                          <td className="py-2.5 px-3 font-medium text-slate-800">{entry.workerName}</td>
                          <td className="py-2.5 px-3 font-mono text-xs text-slate-500">{entry.workerCode}</td>
                          <td className="py-2.5 px-3 text-slate-600">{entry.category}</td>
                          <td className="py-2.5 px-3 text-slate-600">{entry.projectName}</td>
                          <td className="py-2.5 px-3 text-slate-500 text-xs">{entry.contractor}</td>
                          <td className="py-2.5 px-3">
                            <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-semibold border ${am.color}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${am.dot}`} />
                              {am.label}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center text-slate-600">{entry.hoursWorked}</td>
                          <td className="py-2.5 px-3 text-center text-slate-600">{entry.overtimeHours}</td>
                          <td className="py-2.5 px-3 font-semibold text-slate-700">{formatINR(entry.dailyWage)}</td>
                          <td className="py-2.5 px-3 text-slate-600">{formatINR(entry.overtimeAmount)}</td>
                          <td className="py-2.5 px-3 font-bold text-emerald-700">{formatINR(entry.totalLabourCost)}</td>
                          <td className="py-2.5 px-3">
                            <button onClick={() => handleDelete(entry.id)} disabled={deleteLoading === entry.id}
                              className="p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors">
                              {deleteLoading === entry.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                            </button>
                          </td>
                        </motion.tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-slate-50 border-t border-slate-200">
                    <tr>
                      <td colSpan={11} className="py-2.5 px-3 text-xs font-bold text-slate-600 text-right">Total Labour Cost (Filtered):</td>
                      <td className="py-2.5 px-3 font-bold text-emerald-700">
                        {formatINR(entries.reduce((s, e) => s + e.totalLabourCost, 0))}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB: Bulk Entry ───────────────────────────────────────────── */}
      {tab === "bulk" && (
        <div className="glass-card p-6 space-y-4">
          <h3 className="font-bold text-slate-800">Bulk Attendance Entry</h3>
          <p className="text-sm text-slate-500">Mark attendance for all workers in a project at once. Wage calculations are performed server-side.</p>
          <div className="grid grid-cols-2 gap-4 max-w-md">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Project *</label>
              <select className="input-field" value={bulkProject}
                onChange={(e) => { setBulkProject(e.target.value); setupBulkRows(e.target.value); }}>
                <option value="">Select project</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Date *</label>
              <input type="date" className="input-field" value={bulkDate} onChange={(e) => setBulkDate(e.target.value)} />
            </div>
          </div>

          {bulkRows.length > 0 && (
            <form onSubmit={handleBulkSubmit} className="space-y-3">
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200">
                      {["Worker", "ID", "Category", "Attendance", "Hours", "OT Hours", "Remarks"].map((h) => (
                        <th key={h} className="text-left py-2 px-2 text-xs font-semibold text-slate-500">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {bulkRows.map((row, idx) => (
                      <tr key={row.workerId} className="border-b border-slate-50">
                        <td className="py-2 px-2 font-medium text-slate-800">{row.workerName}</td>
                        <td className="py-2 px-2 text-xs text-slate-400 font-mono">{row.workerCode}</td>
                        <td className="py-2 px-2 text-slate-600">{row.category}</td>
                        <td className="py-2 px-2">
                          <select className="input-field text-xs py-1.5 w-28"
                            value={row.attendance} onChange={(e) => updateBulkRow(idx, "attendance", e.target.value)}>
                            <option value="PRESENT">Present</option>
                            <option value="HALF_DAY">Half Day</option>
                            <option value="ABSENT">Absent</option>
                          </select>
                        </td>
                        <td className="py-2 px-2">
                          <input type="number" min="0" max="24" step="0.5" className="input-field text-xs py-1.5 w-20"
                            value={row.hoursWorked} onChange={(e) => updateBulkRow(idx, "hoursWorked", e.target.value)} />
                        </td>
                        <td className="py-2 px-2">
                          <input type="number" min="0" max="12" step="0.5" className="input-field text-xs py-1.5 w-20"
                            value={row.overtimeHours} onChange={(e) => updateBulkRow(idx, "overtimeHours", e.target.value)} />
                        </td>
                        <td className="py-2 px-2">
                          <input className="input-field text-xs py-1.5 w-32" placeholder="Optional"
                            value={row.remarks} onChange={(e) => updateBulkRow(idx, "remarks", e.target.value)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {bulkError && <div className="text-red-600 text-sm flex items-center gap-2"><AlertTriangle className="w-4 h-4" />{bulkError}</div>}
              {bulkSuccess && <div className="text-emerald-700 text-sm flex items-center gap-2"><CheckCircle2 className="w-4 h-4" />{bulkSuccess}</div>}

              <button type="submit" disabled={bulkLoading}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl gradient-primary text-white text-sm font-semibold disabled:opacity-60">
                {bulkLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                {bulkLoading ? "Saving…" : `Save Attendance (${bulkRows.length} workers)`}
              </button>
            </form>
          )}

          {bulkProject && bulkRows.length === 0 && (
            <div className="text-center py-8 text-slate-400">
              No workers found for this project. Register workers first.
            </div>
          )}
        </div>
      )}

      {/* ── TAB: Monthly Summary ──────────────────────────────────────── */}
      {tab === "summary" && (
        <div className="glass-card p-6 space-y-4">
          <h3 className="font-bold text-slate-800">Monthly Labour Cost Summary</h3>
          <div className="flex flex-wrap gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Project *</label>
              <select className="input-field w-48"
                value={summaryProject} onChange={(e) => setSummaryProject(e.target.value)}>
                <option value="">Select project</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Month</label>
              <select className="input-field w-32"
                value={summaryMonth} onChange={(e) => setSummaryMonth(e.target.value)}>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>{new Date(2000, m - 1).toLocaleString("en-IN", { month: "long" })}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Year</label>
              <select className="input-field w-24"
                value={summaryYear} onChange={(e) => setSummaryYear(e.target.value)}>
                {[2025, 2026, 2027].map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
            <button onClick={handleLoadSummary} disabled={summaryLoading}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl gradient-primary text-white text-sm font-semibold disabled:opacity-60">
              {summaryLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <BarChart3 className="w-4 h-4" />}
              Generate
            </button>
          </div>

          {summary && (
            <div className="space-y-4 animate-fade-up">
              {/* Totals */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: "Total Worker-Days", value: summary.totals.totalWorkerDays },
                  { label: "Present Days",       value: summary.totals.totalPresentDays },
                  { label: "Half Days",          value: summary.totals.totalHalfDays },
                  { label: "Absent Days",        value: summary.totals.totalAbsentDays },
                ].map((s) => (
                  <div key={s.label} className="bg-slate-50 rounded-xl p-3 text-center">
                    <div className="text-xl font-bold text-slate-800">{s.value}</div>
                    <div className="text-xs text-slate-500">{s.label}</div>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: "Regular Labour Cost",  value: formatINR(summary.totals.totalRegularLabourCost), color: "text-slate-700" },
                  { label: "Overtime Cost",         value: formatINR(summary.totals.totalOvertimeCost),      color: "text-amber-700" },
                  { label: "Total Labour Cost",     value: formatINR(summary.totals.totalLabourCost),        color: "text-emerald-700" },
                ].map((s) => (
                  <div key={s.label} className="bg-slate-50 rounded-xl p-3 text-center">
                    <div className={`text-xl font-bold ${s.color}`}>{s.value}</div>
                    <div className="text-xs text-slate-500">{s.label}</div>
                  </div>
                ))}
              </div>

              {/* Worker-wise breakdown */}
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-slate-200">
                    <tr>
                      {["Worker", "ID", "Category", "Contractor", "Present", "Half Day", "Absent", "Worker-Days", "OT Hrs", "Regular (₹)", "OT Cost (₹)", "Total (₹)"].map((h) => (
                        <th key={h} className="text-left py-2.5 px-3 text-xs font-semibold text-slate-500 whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {summary.workerSummaries.map((ws) => (
                      <tr key={ws.workerId} className="hover:bg-slate-50/40">
                        <td className="py-2.5 px-3 font-medium text-slate-800">{ws.workerName}</td>
                        <td className="py-2.5 px-3 text-xs text-slate-400 font-mono">{ws.workerCode}</td>
                        <td className="py-2.5 px-3 text-slate-600">{ws.category}</td>
                        <td className="py-2.5 px-3 text-slate-500 text-xs">{ws.contractor}</td>
                        <td className="py-2.5 px-3 text-center text-emerald-700 font-semibold">{ws.presentDays}</td>
                        <td className="py-2.5 px-3 text-center text-amber-700">{ws.halfDays}</td>
                        <td className="py-2.5 px-3 text-center text-red-600">{ws.absentDays}</td>
                        <td className="py-2.5 px-3 text-center font-semibold">{ws.totalWorkerDays}</td>
                        <td className="py-2.5 px-3 text-center">{ws.totalOvertimeHours}</td>
                        <td className="py-2.5 px-3">{formatINR(ws.totalRegularWage)}</td>
                        <td className="py-2.5 px-3 text-amber-700">{formatINR(ws.totalOvertimeCost)}</td>
                        <td className="py-2.5 px-3 font-bold text-emerald-700">{formatINR(ws.totalLabourCost)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── TAB: Workers ─────────────────────────────────────────────── */}
      {tab === "workers" && (
        <div className="glass-card overflow-hidden">
          {workers.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-400">
              <Users className="w-12 h-12 mb-3 opacity-30" />
              <p>No workers registered. Use "Add Worker" above.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-slate-100">
                  <tr>
                    {["ID", "Name", "Category", "Project", "Contractor", "Phone", "Wage/Day (₹)", "OT Rate (₹/hr)"].map((h) => (
                      <th key={h} className="text-left py-3 px-3 text-xs font-semibold text-slate-500 whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {workers.map((w) => (
                    <tr key={w.id} className="hover:bg-slate-50/40 transition-colors">
                      <td className="py-2.5 px-3 font-mono text-xs text-slate-500">{w.workerId}</td>
                      <td className="py-2.5 px-3 font-medium text-slate-800">{w.name}</td>
                      <td className="py-2.5 px-3 text-slate-600">{w.category}</td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {projects.find((p) => p.id === w.projectId)?.name || `Project #${w.projectId}`}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 text-xs">{w.contractor}</td>
                      <td className="py-2.5 px-3 text-slate-500 text-xs">{w.phone || "—"}</td>
                      <td className="py-2.5 px-3 font-semibold text-slate-700">{formatINR(w.wageRate)}</td>
                      <td className="py-2.5 px-3 text-slate-600">{formatINR(w.overtimeRate)}/hr</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
