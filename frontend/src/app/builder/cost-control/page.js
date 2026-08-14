"use client";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  BarChart2, AlertTriangle, CheckCircle2, TrendingDown, TrendingUp,
  Minus, Loader2, X, Info, Building2, Zap, Save, RefreshCw, ChevronRight,
  FileText, Users, List, Wallet, Calendar, Clock,
} from "lucide-react";
import {
  getProjects, getProjectCostControl, predictCost, saveProjectCostSettings, getProjectCostTimeline,
} from "@/lib/api";

// ── Formatters ─────────────────────────────────────────────────────────────
const fmt = (n) => {
  if (n === null || n === undefined) return "N/A";
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : n > 0 ? "+" : "";
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(2)} Cr`;
  if (abs >= 100000)   return `${sign}₹${(abs / 100000).toFixed(2)} L`;
  return `${sign}₹${abs.toLocaleString("en-IN")}`;
};
const fmtAbs = (n) => {
  if (n === null || n === undefined) return "N/A";
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2)} Cr`;
  if (n >= 100000)   return `₹${(n / 100000).toFixed(2)} L`;
  return `₹${Number(n).toLocaleString("en-IN")}`;
};
const fmtPct = (p) => {
  if (p === null || p === undefined) return "N/A";
  return `${p > 0 ? "+" : ""}${p.toFixed(2)}%`;
};

// ── Status Badge ──────────────────────────────────────────────────────────
function StatusBadge({ status, size = "md" }) {
  const cfg = {
    UNDER_BUDGET: { icon: TrendingDown, label: "UNDER BUDGET",    cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
    WATCH:        { icon: AlertTriangle, label: "WATCH",           cls: "bg-amber-50 text-amber-700 border-amber-200" },
    OVER_BUDGET:  { icon: TrendingUp,    label: "OVER BUDGET",     cls: "bg-red-50 text-red-700 border-red-200" },
    WITHIN_BUDGET:{ icon: CheckCircle2,  label: "WITHIN BUDGET",   cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
    UNKNOWN:      { icon: Minus,         label: "N/A",              cls: "bg-slate-50 text-slate-500 border-slate-200" },
  }[status] || { icon: Minus, label: status, cls: "bg-slate-50 text-slate-500 border-slate-200" };

  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border ${cfg.cls} ${size === "lg" ? "text-sm px-3 py-1.5" : ""}`}>
      <Icon className="w-3.5 h-3.5" /> {cfg.label}
    </span>
  );
}

// ── Stat Card ─────────────────────────────────────────────────────────────
function StatCard({ label, value, sub, icon: Icon, iconCls = "text-slate-500", badge, emphasis }) {
  return (
    <div className={`glass-card p-5 ${emphasis ? "ring-2 ring-emerald-400/30" : ""}`}>
      <div className="flex items-start justify-between mb-3">
        <div className={`p-2.5 rounded-xl bg-slate-50 ${iconCls}`}><Icon className="w-5 h-5" /></div>
        {badge && badge}
      </div>
      <div className={`text-xl font-bold ${emphasis ? "text-emerald-700" : "text-slate-900"}`}>{value}</div>
      <div className="text-xs font-semibold text-slate-500 mt-0.5">{label}</div>
      {sub && <div className="text-xs text-slate-400 mt-1">{sub}</div>}
    </div>
  );
}

// ── Progress Bar ──────────────────────────────────────────────────────────
function ProgressBar({ value, max, colorClass = "bg-emerald-500", label }) {
  const pct = max > 0 ? Math.min((value / max) * 100, 100) : 0;
  return (
    <div>
      <div className="flex justify-between text-xs text-slate-500 mb-1">
        <span>{label}</span>
        <span>{pct.toFixed(1)}%</span>
      </div>
      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
        <motion.div initial={{ width: 0 }} animate={{ width: `${pct}%` }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className={`h-full rounded-full ${colorClass}`} />
      </div>
    </div>
  );
}

// ── AI Prediction Inputs ───────────────────────────────────────────────────
const MATERIAL_LABELS = { 1: "Basic", 2: "Standard", 3: "Premium", 4: "Luxury", 5: "Ultra-Luxury" };
const LOCATION_LABELS = { 1: "Metro", 2: "Urban", 3: "Rural" };
const STRUCTURE_TYPES = [
  { value: "residential_low_rise", label: "Residential Low-Rise" },
  { value: "residential_high_rise", label: "Residential High-Rise" },
  { value: "commercial", label: "Commercial" },
  { value: "industrial", label: "Industrial" },
];

export default function CostControlPage() {
  const [projects, setProjects] = useState([]);
  const [selectedProject, setSelectedProject] = useState("");
  const [ccData, setCcData] = useState(null);
  const [timelineData, setTimelineData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // AI Prediction panel
  const [showAIPanel, setShowAIPanel] = useState(false);
  const [aiForm, setAiForm] = useState({ material_quality: 3, location_tier: 2, floors: 2, structure_type: "residential_low_rise" });
  const [aiResult, setAiResult] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");
  const [saving, setSaving] = useState(false);

  // Load projects once
  useEffect(() => {
    getProjects()
      .then((data) => {
        setProjects(data);
        if (data.length > 0) {
          setSelectedProject(String(data[0].id));
        }
        setLoadingProjects(false);
      })
      .catch((e) => { setError(e.message); setLoadingProjects(false); });
  }, []);

  // Load cost control & timeline whenever project changes
  useEffect(() => {
    if (!selectedProject) {
      setCcData(null);
      setTimelineData(null);
      return;
    }
    setLoading(true); setError(""); setCcData(null);
    Promise.all([
      getProjectCostControl(selectedProject),
      getProjectCostTimeline(selectedProject),
    ])
      .then(([cc, tl]) => {
        setCcData(cc);
        setTimelineData(tl);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [selectedProject]);

  // Fill AI form with saved inputs if available
  useEffect(() => {
    if (ccData?.estimateAIInputs) {
      const inp = ccData.estimateAIInputs;
      setAiForm({
        material_quality: inp.material_quality || 3,
        location_tier: inp.location_tier || 2,
        floors: inp.floors || 2,
        structure_type: inp.structure_type || "residential_low_rise",
      });
    }
  }, [ccData]);

  const project = projects.find((p) => String(p.id) === String(selectedProject));

  // Run AI prediction
  const runPrediction = async () => {
    if (!project) return;
    setAiLoading(true); setAiError(""); setAiResult(null);
    try {
      const result = await predictCost({
        area: project.area || 1000,
        material_quality: parseInt(aiForm.material_quality),
        location_tier: parseInt(aiForm.location_tier),
        floors: parseInt(aiForm.floors),
        structure_type: aiForm.structure_type,
      });
      setAiResult(result);
    } catch (e) {
      setAiError(e.message);
    } finally {
      setAiLoading(false);
    }
  };

  // Save AI estimate to this project
  const saveEstimate = async () => {
    if (!aiResult || !selectedProject) return;
    setSaving(true); setAiError(""); setSuccess("");
    try {
      await saveProjectCostSettings(selectedProject, {
        predicted_cost: aiResult.predicted_cost,
        breakdown: aiResult.breakdown,
        confidence: aiResult.confidence,
        aiInputs: {
          area: project?.area || 1000,
          ...aiForm,
          material_quality: parseInt(aiForm.material_quality),
          location_tier: parseInt(aiForm.location_tier),
          floors: parseInt(aiForm.floors),
        },
      });
      setSuccess("AI estimate saved successfully! Refreshing cost control…");
      setAiResult(null);
      setShowAIPanel(false);
      // Reload cost control
      const updated = await getProjectCostControl(selectedProject);
      setCcData(updated);
    } catch (e) {
      setAiError(e.message);
    } finally {
      setSaving(false);
    }
  };

  if (loadingProjects) return (
    <div className="flex items-center justify-center h-64">
      <Loader2 className="w-8 h-8 text-emerald-500 animate-spin" />
    </div>
  );

  return (
    <div className="space-y-6 animate-fade-up">
      {/* ── Header ──────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <BarChart2 className="w-6 h-6 text-emerald-600" />
            Cost Control & Variance Analysis
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Approved Budget & AI Baseline vs Certified RA Bills, Direct Labour & Direct Costs
          </p>
        </div>
        {ccData && (
          <button onClick={() => { setShowAIPanel((v) => !v); setAiResult(null); setAiError(""); }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-600 text-white text-sm font-semibold shadow-md hover:bg-violet-700 transition-all">
            <Zap className="w-4 h-4" />
            {ccData.hasEstimate ? "Update AI Estimate" : "Run AI Estimate"}
          </button>
        )}
      </div>

      {/* Alerts */}
      {error && (
        <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
          <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
          <button onClick={() => setError("")} className="ml-auto"><X className="w-4 h-4" /></button>
        </div>
      )}
      {success && (
        <div className="flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-700 text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {success}
          <button onClick={() => setSuccess("")} className="ml-auto"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* ── Project Selector ─────────────────────────────────────────── */}
      <div className="glass-card p-4">
        <label className="block text-xs font-semibold text-slate-600 mb-2 flex items-center gap-1.5">
          <Building2 className="w-3.5 h-3.5 text-emerald-600" /> Select Project
        </label>
        <select className="input-field max-w-sm" value={selectedProject}
          onChange={(e) => { setSelectedProject(e.target.value); setShowAIPanel(false); setAiResult(null); setSuccess(""); }}>
          <option value="">— Select a project —</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.location})</option>)}
        </select>
        {project && (
          <p className="text-xs text-slate-400 mt-2">
            Area: {project.area} sqft &nbsp;·&nbsp; {project.floors} floor(s) &nbsp;·&nbsp;
            Type: {project.type} &nbsp;·&nbsp; Status: {project.status.replace("_", " ")}
          </p>
        )}
      </div>

      {/* ── AI Prediction Panel ───────────────────────────────────────── */}
      <AnimatePresence>
        {showAIPanel && project && (
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
            className="glass-card p-5 border-violet-100 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-800 flex items-center gap-2">
                <Zap className="w-4 h-4 text-violet-600" /> Run AI Cost Estimate for {project.name}
              </h3>
              <button onClick={() => { setShowAIPanel(false); setAiResult(null); }} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-violet-50 border border-violet-100 rounded-xl p-3 text-xs text-violet-700 flex items-start gap-2">
              <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              Project area ({project.area} sqft) is used automatically. Adjust material, location, and floor inputs, then run the prediction and save the result as the baseline AI estimate for cost control.
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Material Quality</label>
                <select className="input-field" value={aiForm.material_quality}
                  onChange={(e) => setAiForm((f) => ({ ...f, material_quality: e.target.value }))}>
                  {[1,2,3,4,5].map((v) => <option key={v} value={v}>{v} — {MATERIAL_LABELS[v]}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Location Tier</label>
                <select className="input-field" value={aiForm.location_tier}
                  onChange={(e) => setAiForm((f) => ({ ...f, location_tier: e.target.value }))}>
                  {[1,2,3].map((v) => <option key={v} value={v}>{v} — {LOCATION_LABELS[v]}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Number of Floors</label>
                <input type="number" min="1" max="50" className="input-field" value={aiForm.floors}
                  onChange={(e) => setAiForm((f) => ({ ...f, floors: e.target.value }))} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Structure Type</label>
                <select className="input-field" value={aiForm.structure_type}
                  onChange={(e) => setAiForm((f) => ({ ...f, structure_type: e.target.value }))}>
                  {STRUCTURE_TYPES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </div>
            </div>

            <div className="flex gap-3">
              <button onClick={runPrediction} disabled={aiLoading}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-violet-600 text-white text-sm font-semibold hover:bg-violet-700 disabled:opacity-60 transition-all">
                {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                {aiLoading ? "Predicting…" : "Run Prediction"}
              </button>
              {aiResult && (
                <button onClick={saveEstimate} disabled={saving}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60 transition-all">
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  {saving ? "Saving…" : "Save as AI Baseline"}
                </button>
              )}
            </div>

            {aiError && (
              <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
                <AlertTriangle className="w-4 h-4" /> {aiError}
              </div>
            )}

            {/* AI Result preview */}
            {aiResult && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                className="border border-violet-200 rounded-xl bg-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-slate-800">Prediction Result</h4>
                  <span className="text-xs text-slate-400">Confidence: {Math.round(aiResult.confidence * 100)}%</span>
                </div>
                <div className="text-2xl font-bold text-violet-700">{fmtAbs(aiResult.predicted_cost)}</div>
                {aiResult.fallback && (
                  <div className="text-xs text-amber-600 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" /> Using fallback model (AI service offline)
                  </div>
                )}
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {Object.entries(aiResult.breakdown || {}).map(([k, v]) => (
                    <div key={k} className="bg-slate-50 rounded-lg p-2 text-center">
                      <div className="text-xs text-slate-500">{k}</div>
                      <div className="text-xs font-bold text-slate-700">{fmtAbs(v)}</div>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-slate-400 flex items-center gap-1">
                  <Info className="w-3 h-3" />
                  Click "Save as AI Baseline" to use this as the estimated cost for cost-control comparison.
                </p>
              </motion.div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {!selectedProject && (
        <div className="glass-card flex flex-col items-center justify-center py-20 text-slate-400">
          <BarChart2 className="w-14 h-14 mb-3 opacity-20" />
          <p className="font-medium">Select a project to view cost control</p>
        </div>
      )}

      {loading && (
        <div className="flex items-center justify-center h-40">
          <Loader2 className="w-8 h-8 text-emerald-500 animate-spin" />
        </div>
      )}

      {ccData && !loading && (
        <>
          {/* ── Section 1: Project Cost Overview ─────────────────────── */}
          <div>
            <h2 className="text-sm font-bold text-slate-500 uppercase tracking-wider mb-3">Project Cost Overview</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <StatCard label="Approved Budget" value={fmtAbs(ccData.approvedBudget)} icon={FileText}
                iconCls="text-slate-500" sub="From project record" />
              <StatCard label="AI Estimated Cost" value={ccData.hasEstimate ? fmtAbs(ccData.estimatedCost) : "Not saved yet"}
                icon={Zap} iconCls="text-violet-500"
                sub={ccData.hasEstimate ? `Confidence: ${Math.round(ccData.estimateConfidence * 100)}%` : "Run AI prediction above"}
                badge={!ccData.hasEstimate && (
                  <button onClick={() => setShowAIPanel(true)}
                    className="text-xs text-violet-600 underline hover:text-violet-800">Run now</button>
                )} />
              <StatCard label="BOQ Planned Cost" value={fmtAbs(ccData.boqPlannedCost)} icon={List}
                iconCls="text-blue-500"
                sub={ccData.boqSummary.itemCount > 0 ? `${ccData.boqSummary.itemCount} items` : "No BOQ items yet"} />
              <StatCard label="Total Actual Cost" value={fmtAbs(ccData.totalActualCost)} icon={BarChart2}
                iconCls="text-emerald-600" emphasis
                sub="RA Bills + Labour + Direct Costs" />
            </div>
          </div>

          {/* ── Section 2: Actual Cost Breakdown ─────────────────────── */}
          <div className="glass-card p-5">
            <h2 className="text-sm font-bold text-slate-500 uppercase tracking-wider mb-4">Actual Cost Breakdown</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
              <div className="p-4 bg-slate-50 rounded-xl">
                <div className="text-lg font-bold text-blue-700">{fmtAbs(ccData.breakdown.certifiedRaBillCost)}</div>
                <div className="text-xs font-semibold text-slate-600 mt-1">Certified RA Bill Work</div>
                <div className="text-xs text-slate-400 mt-0.5">{ccData.raBillSummary.certified} bill(s) APPROVED/PAID (grossValue)</div>
              </div>

              <div className="p-4 bg-slate-50 rounded-xl">
                <div className="text-lg font-bold text-emerald-700">{fmtAbs(ccData.breakdown.labourCost)}</div>
                <div className="text-xs font-semibold text-slate-600 mt-1">Direct Labour (Muster Roll)</div>
                <div className="text-xs text-slate-400 mt-0.5">{ccData.musterRollSummary.totalEntries} attendance records</div>
              </div>

              <div className="p-4 bg-slate-50 rounded-xl">
                <div className="text-lg font-bold text-purple-700">{fmtAbs(ccData.breakdown.directCost)}</div>
                <div className="text-xs font-semibold text-slate-600 mt-1">Direct Project Expenses</div>
                <div className="text-xs text-slate-400 mt-0.5">{ccData.directCostSummary?.totalEntries || 0} material/equipment/site items</div>
              </div>
            </div>

            {/* Direct Cost Categories Breakdown */}
            {ccData.directCostSummary && ccData.directCostSummary.totalAmount > 0 && (
              <div className="mb-4 p-3 bg-purple-50/50 border border-purple-100 rounded-xl">
                <div className="text-xs font-bold text-purple-900 mb-2">Direct Expenses by Category:</div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs">
                  {Object.entries(ccData.directCostSummary.byCategory || {}).map(([cat, amt]) => (
                    <div key={cat} className="bg-white p-2 rounded-lg border border-purple-100">
                      <div className="text-slate-500 text-[10px] uppercase font-semibold">{cat.replace("_", " ")}</div>
                      <div className="font-bold text-purple-700 mt-0.5">{formatINR(amt)}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="border-t border-slate-100 pt-3">
              <div className="flex justify-between text-sm font-bold text-slate-800">
                <span>Total Actual Cost</span>
                <span className="text-emerald-700 text-base">{fmtAbs(ccData.totalActualCost)}</span>
              </div>
            </div>
            {/* Accounting note — always shown */}
            <div className="mt-3 p-3 bg-slate-50 border border-slate-100 rounded-xl">
              <p className="text-xs text-slate-500 flex items-start gap-1.5">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
                <span><strong>Accounting basis:</strong> Actual Cost = <code>grossValue</code> of APPROVED/PAID RA Bills + Muster Roll <code>totalLabourCost</code> + Direct Expenses. The three streams are mutually independent and non-overlapping. No double counting.</span>
              </p>
            </div>
          </div>

          {/* ── Section 3: Comparison A — vs AI Estimate ─────────────── */}
          <div className="glass-card p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold text-slate-500 uppercase tracking-wider">
                AI Estimate Position
              </h2>
              {ccData.estimateComparison && <StatusBadge status={ccData.estimateComparison.status} size="lg" />}
            </div>

            {!ccData.hasEstimate ? (
              <div className="flex flex-col items-center justify-center py-8 text-slate-400 gap-3">
                <Zap className="w-10 h-10 opacity-30" />
                <p className="text-sm font-medium">No AI estimate saved for this project yet.</p>
                <button onClick={() => setShowAIPanel(true)}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-violet-600 text-white text-sm font-semibold hover:bg-violet-700">
                  <Zap className="w-4 h-4" /> Run AI Prediction
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-4 mb-4">
                  <div className="col-span-1 text-center p-4 bg-violet-50 rounded-xl">
                    <div className="text-xs text-violet-600 font-semibold mb-1">AI Estimated Cost</div>
                    <div className="text-xl font-bold text-violet-700">{fmtAbs(ccData.estimatedCost)}</div>
                    <div className="text-xs text-slate-400 mt-1">Saved {ccData.estimateSavedByName && `by ${ccData.estimateSavedByName}`}</div>
                  </div>
                  <div className="col-span-1 text-center p-4 bg-emerald-50 rounded-xl">
                    <div className="text-xs text-emerald-600 font-semibold mb-1">Actual Cost</div>
                    <div className="text-xl font-bold text-emerald-700">{fmtAbs(ccData.totalActualCost)}</div>
                    <div className="text-xs text-slate-400 mt-1">RA + Labour + Direct</div>
                  </div>
                  <div className="col-span-1 text-center p-4 bg-slate-50 rounded-xl">
                    <div className="text-xs text-slate-600 font-semibold mb-1">Variance</div>
                    <div className={`text-xl font-bold ${ccData.estimateComparison.variance < 0 ? "text-emerald-700" : "text-red-700"}`}>
                      {fmt(ccData.estimateComparison.variance)}
                    </div>
                    <div className={`text-sm font-bold mt-1 ${ccData.estimateComparison.variancePercent < 0 ? "text-emerald-600" : "text-red-600"}`}>
                      {fmtPct(ccData.estimateComparison.variancePercent)}
                    </div>
                  </div>
                </div>

                {/* Progress bar: Actual vs Estimated */}
                <ProgressBar
                  value={ccData.totalActualCost}
                  max={ccData.estimatedCost}
                  label={`Actual ÷ AI Estimate`}
                  colorClass={
                    ccData.estimateComparison.variancePercent <= 0 ? "bg-emerald-500" :
                    ccData.estimateComparison.variancePercent <= 5 ? "bg-amber-500" : "bg-red-500"
                  } />

                {ccData.estimateComparison.status === "OVER_BUDGET" && (
                  <div className="mt-3 flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>Project is currently <strong>{fmtPct(ccData.estimateComparison.variancePercent)}</strong> above the AI estimated cost. Review RA Bills, labour, and direct procurement records.</span>
                  </div>
                )}
                {ccData.estimateComparison.status === "WATCH" && (
                  <div className="mt-3 flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-700 text-sm">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>Project is at <strong>{fmtPct(ccData.estimateComparison.variancePercent)}</strong> of estimated cost. Monitor closely.</span>
                  </div>
                )}
              </>
            )}
          </div>

          {/* ── Section 4: Comparison B — vs Approved Budget ─────────── */}
          <div className="glass-card p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold text-slate-500 uppercase tracking-wider">
                Budget Position
              </h2>
              {ccData.budgetComparison && <StatusBadge status={ccData.budgetComparison.status} size="lg" />}
            </div>

            {!ccData.budgetComparison ? (
              <p className="text-sm text-slate-400 py-6 text-center">No approved budget set for this project.</p>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
                  <div className="text-center p-4 bg-slate-50 rounded-xl">
                    <div className="text-xs text-slate-500 font-semibold mb-1">Approved Budget</div>
                    <div className="text-lg font-bold text-slate-700">{fmtAbs(ccData.approvedBudget)}</div>
                  </div>
                  <div className="text-center p-4 bg-emerald-50 rounded-xl">
                    <div className="text-xs text-emerald-600 font-semibold mb-1">Actual Cost</div>
                    <div className="text-lg font-bold text-emerald-700">{fmtAbs(ccData.totalActualCost)}</div>
                  </div>
                  <div className="text-center p-4 bg-blue-50 rounded-xl">
                    <div className="text-xs text-blue-600 font-semibold mb-1">Remaining Budget</div>
                    <div className={`text-lg font-bold ${ccData.budgetComparison.remainingAmount >= 0 ? "text-blue-700" : "text-red-700"}`}>
                      {fmt(ccData.budgetComparison.remainingAmount)}
                    </div>
                  </div>
                  <div className="text-center p-4 bg-slate-50 rounded-xl">
                    <div className="text-xs text-slate-500 font-semibold mb-1">Budget Variance %</div>
                    <div className={`text-lg font-bold ${ccData.budgetComparison.variancePercent <= 0 ? "text-emerald-700" : "text-red-700"}`}>
                      {fmtPct(ccData.budgetComparison.variancePercent)}
                    </div>
                  </div>
                </div>

                <ProgressBar
                  value={ccData.totalActualCost}
                  max={ccData.approvedBudget}
                  label="Actual Cost as % of Approved Budget"
                  colorClass="bg-blue-500" />

                {/* Physical progress — explicitly separate */}
                {ccData.physicalProgress !== null && (
                  <div className="mt-3">
                    <ProgressBar
                      value={ccData.physicalProgress}
                      max={100}
                      label="Physical Progress (milestone-based — NOT derived from cost)"
                      colorClass="bg-violet-500" />
                    <p className="text-xs text-slate-400 mt-1 flex items-center gap-1">
                      <Info className="w-3 h-3" /> Physical progress is tracked separately through milestones. Cost spent ≠ physical completion.
                    </p>
                  </div>
                )}
              </>
            )}
          </div>

          {/* ── Section 5: Project Cost Timeline (Phase 4) ───────────── */}
          <div className="glass-card p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-sm font-bold text-slate-500 uppercase tracking-wider flex items-center gap-2">
                  <Clock className="w-4 h-4 text-emerald-600" />
                  Project Cost Timeline
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Monthly chronological aggregation derived from date-stamped records
                </p>
              </div>
            </div>

            {!timelineData || !timelineData.timeline || timelineData.timeline.length === 0 ? (
              <p className="text-sm text-slate-400 py-8 text-center">No monthly cost history available yet.</p>
            ) : (
              <div className="space-y-4">
                {/* Visual Stacked Monthly Bar Chart */}
                <div className="space-y-3 p-4 bg-slate-50/50 rounded-xl border border-slate-100">
                  {timelineData.timeline.map((m) => {
                    const maxCost = Math.max(...timelineData.timeline.map((t) => t.totalActualCost), 1);
                    const barWidth = Math.min(Math.round((m.totalActualCost / maxCost) * 100), 100);
                    const raPct = m.totalActualCost > 0 ? (m.raBillCost / m.totalActualCost) * 100 : 0;
                    const labPct = m.totalActualCost > 0 ? (m.labourCost / m.totalActualCost) * 100 : 0;
                    const dirPct = m.totalActualCost > 0 ? (m.directCost / m.totalActualCost) * 100 : 0;

                    return (
                      <div key={m.month} className="space-y-1">
                        <div className="flex justify-between text-xs font-semibold text-slate-700">
                          <span>{m.monthLabel}</span>
                          <span className="font-bold text-slate-900">{formatINR(m.totalActualCost)}</span>
                        </div>
                        <div className="h-3 bg-slate-200/60 rounded-full overflow-hidden flex w-full">
                          <div
                            style={{ width: `${(barWidth * raPct) / 100}%` }}
                            className="bg-blue-600 h-full"
                            title={`RA Bills: ${formatINR(m.raBillCost)}`}
                          />
                          <div
                            style={{ width: `${(barWidth * labPct) / 100}%` }}
                            className="bg-emerald-500 h-full"
                            title={`Labour: ${formatINR(m.labourCost)}`}
                          />
                          <div
                            style={{ width: `${(barWidth * dirPct) / 100}%` }}
                            className="bg-purple-500 h-full"
                            title={`Direct Costs: ${formatINR(m.directCost)}`}
                          />
                        </div>
                      </div>
                    );
                  })}
                  <div className="flex items-center gap-4 text-xs text-slate-500 pt-2 border-t border-slate-200">
                    <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-blue-600" /> RA Bills</span>
                    <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Direct Labour</span>
                    <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-purple-500" /> Direct Costs</span>
                  </div>
                </div>

                {/* Timeline Detailed Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="border-b border-slate-100 bg-slate-50">
                      <tr>
                        <th className="text-left py-2.5 px-3 text-xs font-semibold text-slate-500">Month</th>
                        <th className="text-right py-2.5 px-3 text-xs font-semibold text-slate-500">RA Bills</th>
                        <th className="text-right py-2.5 px-3 text-xs font-semibold text-slate-500">Labour</th>
                        <th className="text-right py-2.5 px-3 text-xs font-semibold text-slate-500">Direct Costs</th>
                        <th className="text-right py-2.5 px-3 text-xs font-semibold text-slate-500">Monthly Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {timelineData.timeline.map((m) => (
                        <tr key={m.month} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 font-semibold text-slate-700">{m.monthLabel}</td>
                          <td className="py-2.5 px-3 text-right text-blue-700 font-medium">{formatINR(m.raBillCost)}</td>
                          <td className="py-2.5 px-3 text-right text-emerald-700 font-medium">{formatINR(m.labourCost)}</td>
                          <td className="py-2.5 px-3 text-right text-purple-700 font-medium">{formatINR(m.directCost)}</td>
                          <td className="py-2.5 px-3 text-right font-bold text-slate-900">{formatINR(m.totalActualCost)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold">
                      <tr>
                        <td className="py-2.5 px-3 text-slate-700">Cumulative Total</td>
                        <td className="py-2.5 px-3 text-right text-blue-700">
                          {formatINR(timelineData.timeline.reduce((s, m) => s + m.raBillCost, 0))}
                        </td>
                        <td className="py-2.5 px-3 text-right text-emerald-700">
                          {formatINR(timelineData.timeline.reduce((s, m) => s + m.labourCost, 0))}
                        </td>
                        <td className="py-2.5 px-3 text-right text-purple-700">
                          {formatINR(timelineData.timeline.reduce((s, m) => s + m.directCost, 0))}
                        </td>
                        <td className="py-2.5 px-3 text-right text-emerald-700 text-base">
                          {formatINR(timelineData.overallTotal)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* ── Section 6: AI Breakdown vs Estimate ──────────────────── */}
          {ccData.hasEstimate && ccData.estimatedCostBreakdown && (
            <div className="glass-card p-5">
              <h2 className="text-sm font-bold text-slate-500 uppercase tracking-wider mb-4">
                AI Estimated Cost Breakdown
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-slate-100">
                    <tr>
                      <th className="text-left py-2 px-3 text-xs font-semibold text-slate-500">Component</th>
                      <th className="text-right py-2 px-3 text-xs font-semibold text-slate-500">AI Estimated</th>
                      <th className="text-right py-2 px-3 text-xs font-semibold text-slate-500">% of Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {Object.entries(ccData.estimatedCostBreakdown).map(([k, v]) => (
                      <tr key={k} className="hover:bg-slate-50">
                        <td className="py-2 px-3 text-slate-700 font-medium">{k}</td>
                        <td className="py-2 px-3 text-right text-slate-700">{fmtAbs(v)}</td>
                        <td className="py-2 px-3 text-right text-slate-400">
                          {ccData.estimatedCost > 0 ? ((v / ccData.estimatedCost) * 100).toFixed(1) + "%" : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t-2 border-slate-200 bg-slate-50">
                    <tr>
                      <td className="py-2 px-3 font-bold text-slate-700">Total Estimated</td>
                      <td className="py-2 px-3 text-right font-bold text-violet-700">{fmtAbs(ccData.estimatedCost)}</td>
                      <td className="py-2 px-3 text-right text-slate-400">100%</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              {ccData.estimateSavedAt && (
                <p className="text-xs text-slate-400 mt-3 text-right">
                  Saved on {new Date(ccData.estimateSavedAt).toLocaleDateString("en-IN", { day:"numeric", month:"short", year:"numeric" })}
                  {ccData.estimateSavedByName && ` by ${ccData.estimateSavedByName}`}
                </p>
              )}
            </div>
          )}

          {/* ── Section 7: Summary Table ──────────────────────────────── */}
          <div className="glass-card p-5">
            <h2 className="text-sm font-bold text-slate-500 uppercase tracking-wider mb-4">Records Summary</h2>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
              {[
                { label: "RA Bills (Certified)", value: ccData.raBillSummary.certified, color: "text-blue-700" },
                { label: "RA Bills (Draft/Review)", value: ccData.raBillSummary.draft + ccData.raBillSummary.submitted, color: "text-amber-600" },
                { label: "BOQ Items", value: ccData.boqSummary.itemCount, color: "text-emerald-700" },
                { label: "Attendance Entries", value: ccData.musterRollSummary.totalEntries, color: "text-slate-700" },
                { label: "Direct Expenses", value: ccData.directCostSummary?.totalEntries || 0, color: "text-purple-700" },
              ].map((s) => (
                <div key={s.label} className="bg-slate-50 rounded-xl p-3">
                  <div className={`text-lg font-bold ${s.color}`}>{s.value}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{s.label}</div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
