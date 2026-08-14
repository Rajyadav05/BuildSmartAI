"use client";
import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Receipt, ArrowLeft, Printer, CheckCircle2, XCircle, Banknote, Send,
  Loader2, AlertTriangle, Calendar, Building2, User, FileText, X,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  getRaBill, submitRaBill, approveRaBill, rejectRaBill, markPaidRaBill,
} from "@/lib/api";

const formatINR = (n) => {
  if (!n && n !== 0) return "—";
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2)} Cr`;
  if (n >= 100000)   return `₹${(n / 100000).toFixed(2)} L`;
  return `₹${Number(n).toLocaleString("en-IN")}`;
};

const STATUS_META = {
  DRAFT:        { label: "Draft",        color: "bg-slate-100 text-slate-600 border-slate-200" },
  SUBMITTED:    { label: "Submitted",    color: "bg-blue-50 text-blue-700 border-blue-200" },
  UNDER_REVIEW: { label: "Under Review", color: "bg-amber-50 text-amber-700 border-amber-200" },
  APPROVED:     { label: "Approved",     color: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  REJECTED:     { label: "Rejected",     color: "bg-red-50 text-red-700 border-red-200" },
  PAID:         { label: "Paid",         color: "bg-violet-50 text-violet-700 border-violet-200" },
};

export default function RaBillDetailPage() {
  const { id } = useParams();
  const [bill, setBill] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState(null);
  const [rejectModal, setRejectModal] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  useEffect(() => {
    getRaBill(id)
      .then(setBill)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  const doAction = async (fn, ...args) => {
    setActionLoading(fn.name || "action");
    try {
      const updated = await fn(...args);
      setBill(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const handleReject = async () => {
    setActionLoading("reject");
    try {
      const updated = await rejectRaBill(id, rejectReason);
      setBill(updated);
      setRejectModal(false);
      setRejectReason("");
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 text-emerald-500 animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center gap-2 p-4 bg-red-50 border border-red-200 rounded-xl text-red-700">
        <AlertTriangle className="w-5 h-5" /> {error}
      </div>
    );
  }

  if (!bill) return null;

  const sm = STATUS_META[bill.status] || STATUS_META.DRAFT;
  const items = bill.items || [];

  return (
    <div className="space-y-6 animate-fade-up">
      {/* ── Header ────────────────────────────────────────────────── */}
      <div className="flex items-center gap-4 flex-wrap">
        <Link href="/builder/ra-bills" className="p-2 rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 transition-colors">
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Receipt className="w-6 h-6 text-emerald-600" />
            {bill.billNumber}
            <span className={`ml-2 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${sm.color}`}>{sm.label}</span>
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">{bill.description}</p>
        </div>
        <div className="flex gap-2 flex-wrap print:hidden">
          {/* Status Actions */}
          {bill.status === "DRAFT" && (
            <button onClick={() => doAction(() => submitRaBill(id))} disabled={!!actionLoading}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-60">
              {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Submit
            </button>
          )}
          {(bill.status === "SUBMITTED" || bill.status === "UNDER_REVIEW") && (<>
            <button onClick={() => doAction(() => approveRaBill(id))} disabled={!!actionLoading}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60">
              {actionLoading === "approve" ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              Approve
            </button>
            <button onClick={() => setRejectModal(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700">
              <XCircle className="w-4 h-4" /> Reject
            </button>
          </>)}
          {bill.status === "APPROVED" && (
            <button onClick={() => doAction(() => markPaidRaBill(id))} disabled={!!actionLoading}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-violet-600 text-white text-sm font-semibold hover:bg-violet-700 disabled:opacity-60">
              {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Banknote className="w-4 h-4" />}
              Mark as Paid
            </button>
          )}
          <button onClick={() => window.print()}
            className="flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-sm font-semibold hover:bg-slate-50">
            <Printer className="w-4 h-4" /> Print
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
          <AlertTriangle className="w-4 h-4" /> {error}
          <button onClick={() => setError("")} className="ml-auto"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* ── Bill Info ──────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="glass-card p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-700 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-emerald-600" /> Project Details
          </h3>
          <div className="space-y-2 text-sm">
            {[
              { label: "Project",    value: bill.projectName },
              { label: "Contractor", value: bill.contractor },
              { label: "Bill Date",  value: bill.billDate },
              { label: "Period",     value: `${bill.billingPeriodStart} → ${bill.billingPeriodEnd}` },
            ].map((r) => (
              <div key={r.label} className="flex justify-between">
                <span className="text-slate-500">{r.label}</span>
                <span className="font-medium text-slate-800">{r.value}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="glass-card p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-700 flex items-center gap-2">
            <User className="w-4 h-4 text-emerald-600" /> Audit Trail
          </h3>
          <div className="space-y-2 text-sm">
            {[
              { label: "Created By",    value: bill.createdByName,   time: bill.createdAt },
              { label: "Submitted By",  value: bill.submittedByName, time: bill.submittedAt },
              { label: "Approved By",   value: bill.approvedByName,  time: bill.approvedAt },
              { label: "Rejected By",   value: bill.rejectedByName,  time: bill.rejectedAt },
              { label: "Paid By",       value: bill.paidByName,      time: bill.paidAt },
            ].filter((r) => r.value).map((r) => (
              <div key={r.label} className="flex justify-between gap-4">
                <span className="text-slate-500 shrink-0">{r.label}</span>
                <span className="font-medium text-slate-800 text-right">
                  {r.value} {r.time && <span className="text-xs text-slate-400">({r.time.slice(0, 10)})</span>}
                </span>
              </div>
            ))}
          </div>
          {bill.rejectionReason && (
            <div className="p-2 bg-red-50 border border-red-100 rounded-lg text-xs text-red-700">
              <strong>Reason:</strong> {bill.rejectionReason}
            </div>
          )}
        </div>
      </div>

      {/* ── BOQ Items Table ────────────────────────────────────────── */}
      <div className="glass-card overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <h3 className="font-bold text-slate-800 flex items-center gap-2">
            <FileText className="w-4 h-4 text-emerald-600" /> Bill of Quantities
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-100">
              <tr>
                {["#", "Code", "Description", "Unit", "Contract Qty", "Prev. Certified", "Current Qty", "Cumulative", "Rate (₹)", "Prev. Amt (₹)", "Current Amt (₹)", "Cumulative Amt (₹)"].map((h) => (
                  <th key={h} className="text-left py-2.5 px-3 text-xs font-semibold text-slate-500 whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {items.map((item, idx) => (
                <tr key={item.id || idx} className="hover:bg-slate-50/40 transition-colors">
                  <td className="py-2.5 px-3 text-slate-400">{idx + 1}</td>
                  <td className="py-2.5 px-3 font-mono text-xs text-slate-600">{item.itemCode}</td>
                  <td className="py-2.5 px-3 font-medium text-slate-800">{item.description}</td>
                  <td className="py-2.5 px-3 text-slate-500">{item.unit}</td>
                  <td className="py-2.5 px-3 text-right text-slate-700">{item.contractQty}</td>
                  <td className="py-2.5 px-3 text-right text-slate-500">{item.previousCertifiedQty}</td>
                  <td className="py-2.5 px-3 text-right font-semibold text-slate-800">{item.currentQty}</td>
                  <td className="py-2.5 px-3 text-right text-slate-600">{item.cumulativeQty}</td>
                  <td className="py-2.5 px-3 text-right text-slate-700">{formatINR(item.rate)}</td>
                  <td className="py-2.5 px-3 text-right text-slate-500">{formatINR(item.previousAmount)}</td>
                  <td className="py-2.5 px-3 text-right font-bold text-emerald-700">{formatINR(item.currentAmount)}</td>
                  <td className="py-2.5 px-3 text-right text-slate-600">{formatINR(item.cumulativeAmount)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-50 border-t-2 border-slate-200">
              <tr>
                <td colSpan={10} className="py-2.5 px-3 font-bold text-slate-700 text-right">Total Current Work Value</td>
                <td className="py-2.5 px-3 text-right font-bold text-emerald-700 text-base">{formatINR(bill.grossValue)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* ── Financial Summary ──────────────────────────────────────── */}
      <div className="glass-card p-6">
        <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2">
          <Receipt className="w-4 h-4 text-emerald-600" /> Financial Summary
          <span className="text-xs font-normal text-slate-400 ml-1">(server-calculated)</span>
        </h3>
        <div className="max-w-sm ml-auto space-y-2">
          {[
            { label: "Gross Work Value",             value: bill.grossValue,      color: "text-slate-800 font-semibold", border: "" },
            { label: `Retention (${bill.retentionRate}%)`,     value: -bill.retentionAmount, color: "text-red-600", border: "" },
            { label: `TDS (${bill.tdsRate}%)`,                 value: -bill.tdsAmount,       color: "text-red-600", border: "" },
            { label: "Other Deduction",              value: -bill.otherDeduction,  color: "text-red-600", border: "" },
            { label: "Advance Recovery",             value: -bill.advanceRecovery, color: "text-red-600", border: "" },
            { label: "Total Deductions",             value: -bill.totalDeductions, color: "text-red-700 font-semibold", border: "border-t border-slate-200 pt-2 mt-1" },
          ].map((r) => (
            <div key={r.label} className={`flex justify-between text-sm ${r.border}`}>
              <span className="text-slate-500">{r.label}</span>
              <span className={r.color}>
                {r.value < 0 ? `−${formatINR(-r.value)}` : formatINR(r.value)}
              </span>
            </div>
          ))}
          <div className="border-t-2 border-slate-300 pt-3 flex justify-between items-center">
            <span className="font-bold text-slate-900">Net Payable</span>
            <span className="text-2xl font-bold text-emerald-700">{formatINR(bill.netPayable)}</span>
          </div>
        </div>
      </div>

      {/* ── Reject Modal ───────────────────────────────────────────── */}
      {rejectModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="glass-card p-6 w-full max-w-md space-y-4">
            <h3 className="font-bold text-slate-800 flex items-center gap-2">
              <XCircle className="w-5 h-5 text-red-500" /> Reject RA Bill
            </h3>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Reason for rejection</label>
              <textarea rows={3} className="input-field resize-none" placeholder="Describe the reason…"
                value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
            </div>
            <div className="flex gap-3">
              <button onClick={handleReject} disabled={!!actionLoading}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 disabled:opacity-60">
                {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <XCircle className="w-4 h-4" />}
                Reject Bill
              </button>
              <button onClick={() => { setRejectModal(false); setRejectReason(""); }}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-sm font-semibold hover:bg-slate-50">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Print styles */}
      <style jsx global>{`
        @media print {
          nav, header, aside, .print\\:hidden { display: none !important; }
          main { margin: 0 !important; padding: 0 !important; }
          .glass-card { box-shadow: none; border: 1px solid #e2e8f0; }
          body { background: white; }
        }
      `}</style>
    </div>
  );
}
