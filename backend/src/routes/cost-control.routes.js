/**
 * cost-control.routes.js — Project Cost Control API
 *
 * ACCOUNTING INTERPRETATION (documented):
 *
 *   Actual Cost = grossValue of APPROVED + PAID RA Bills
 *               + SUM(totalLabourCost) from Muster Roll entries (same projectId)
 *               + SUM(amount) from Direct Costs (same projectId)
 *
 *   grossValue = certified current-period work value before any deductions.
 *   This is used (not netPayable) because retention/TDS are cash-flow adjustments
 *   — the work cost was incurred regardless of when cash is released.
 *
 *   NO DOUBLE COUNTING:
 *     - RA Bills = contractor-certified work (their rates embed their own labour/materials).
 *     - Muster Roll = directly-employed daily-wage labour (distinct from contractor workforces).
 *     - Direct Costs = site-level direct procurement, equipment rental, transport, overhead.
 *     The three streams are mutually independent and non-overlapping.
 *
 *   AI Estimated Cost: saved via POST /api/projects/:id/cost-settings using the
 *   actual result from /api/predict-cost. Builders cannot manually override the
 *   predicted_cost value.
 *
 *   Budget: from project.budget — approved project budget, NOT the AI estimate.
 */

const express = require("express");
const router = express.Router();
const {
  projects,
  boqItems,
  raBills,
  musterRollEntries,
  projectCostSettings,
  directCosts,
} = require("../data/sampleData");
const { authenticateToken, requireRole } = require("../middleware/auth.middleware");

// ── Thresholds ────────────────────────────────────────────────────────────
const THRESHOLDS = { watch: 5, overBudget: 5 }; // variancePercent > 5 → OVER_BUDGET

function getVarianceStatus(variancePercent) {
  if (variancePercent === null || variancePercent === undefined) return "UNKNOWN";
  if (variancePercent <= 0) return "UNDER_BUDGET";
  if (variancePercent <= THRESHOLDS.watch) return "WATCH";
  return "OVER_BUDGET";
}

function safePct(variance, base) {
  if (!base || base === 0) return null;
  return Math.round((variance / base) * 10000) / 100; // 2 decimal places
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function formatMonthKey(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  const year = d.getFullYear();
  const monthNum = String(d.getMonth() + 1).padStart(2, "0");
  const monthName = MONTH_NAMES[d.getMonth()];
  return {
    key: `${year}-${monthNum}`,
    label: `${monthName} ${year}`,
    year,
    month: d.getMonth() + 1,
  };
}

// ── GET /api/projects/:projectId/cost-control ─────────────────────────────
router.get("/projects/:projectId/cost-control", authenticateToken, (req, res) => {
  try {
    const pid = parseInt(req.params.projectId);
    const project = projects.find((p) => p.id === pid);
    if (!project) return res.status(404).json({ error: "Project not found." });

    // Client access check
    if (req.user.role === "client" && project.clientId !== req.user.id) {
      return res.status(403).json({ error: "Access denied. You can only view cost control for your own projects." });
    }

    // ── 1. Approved Budget ─────────────────────────────────────────────
    const approvedBudget = project.budget || 0;

    // ── 2. AI Estimated Cost ───────────────────────────────────────────
    const costSettings = projectCostSettings.find((s) => s.projectId === pid) || null;
    const estimatedCost = costSettings ? costSettings.estimatedCost : 0;
    const estimatedCostBreakdown = costSettings ? costSettings.estimatedCostBreakdown : null;
    const hasEstimate = !!costSettings;

    // ── 3. BOQ Planned Cost ────────────────────────────────────────────
    const projectBOQ = boqItems.filter((i) => i.projectId === pid);
    const boqPlannedCost = projectBOQ.reduce((sum, i) => sum + i.estimatedAmount, 0);

    // ── 4. Actual RA Bill Cost — APPROVED + PAID bills, using grossValue ──
    const projectBills = raBills.filter((b) => b.projectId === pid);
    const certifiedBills = projectBills.filter((b) => b.status === "APPROVED" || b.status === "PAID");
    const draftBills     = projectBills.filter((b) => b.status === "DRAFT");
    const submittedBills = projectBills.filter((b) => b.status === "SUBMITTED" || b.status === "UNDER_REVIEW");
    const rejectedBills  = projectBills.filter((b) => b.status === "REJECTED");
    const paidBills      = projectBills.filter((b) => b.status === "PAID");

    const certifiedRaBillCost = certifiedBills.reduce((sum, b) => sum + (b.grossValue || 0), 0);

    // ── 5. Actual Labour Cost from Muster Roll ─────────────────────────
    const projectEntries = musterRollEntries.filter((e) => e.projectId === pid);
    const labourCost = projectEntries.reduce((sum, e) => sum + (e.totalLabourCost || 0), 0);

    // ── 6. Direct Costs (Phase 4) ──────────────────────────────────────
    const projectDirectCosts = directCosts.filter((c) => c.projectId === pid);
    const directCost = projectDirectCosts.reduce((sum, c) => sum + (c.amount || 0), 0);

    const directCostCategories = {
      MATERIAL: projectDirectCosts.filter((c) => c.category === "MATERIAL").reduce((s, c) => s + (c.amount || 0), 0),
      EQUIPMENT: projectDirectCosts.filter((c) => c.category === "EQUIPMENT").reduce((s, c) => s + (c.amount || 0), 0),
      TRANSPORTATION: projectDirectCosts.filter((c) => c.category === "TRANSPORTATION").reduce((s, c) => s + (c.amount || 0), 0),
      SITE_OVERHEAD: projectDirectCosts.filter((c) => c.category === "SITE_OVERHEAD").reduce((s, c) => s + (c.amount || 0), 0),
      OTHER: projectDirectCosts.filter((c) => c.category === "OTHER").reduce((s, c) => s + (c.amount || 0), 0),
    };

    // ── 7. Total Actual Cost ───────────────────────────────────────────
    const otherActualCost = 0;
    const totalActualCost = certifiedRaBillCost + labourCost + directCost + otherActualCost;

    // ── 8. AI Estimate Variance ────────────────────────────────────────
    const estimateVariance = hasEstimate ? totalActualCost - estimatedCost : null;
    const estimateVariancePct = hasEstimate ? safePct(estimateVariance, estimatedCost) : null;
    const estimateStatus = getVarianceStatus(estimateVariancePct);

    // ── 9. Budget Variance ─────────────────────────────────────────────
    const budgetVariance = approvedBudget > 0 ? totalActualCost - approvedBudget : null;
    const budgetVariancePct = approvedBudget > 0 ? safePct(budgetVariance, approvedBudget) : null;
    const budgetRemainingAmount = approvedBudget > 0 ? approvedBudget - totalActualCost : null;
    const budgetStatus = approvedBudget > 0
      ? (totalActualCost <= approvedBudget ? "WITHIN_BUDGET" : "OVER_BUDGET")
      : "UNKNOWN";

    // ── 10. Cost Progress (% of budget spent) — NOT physical completion ──
    const costProgress = approvedBudget > 0 ? Math.min(Math.round((totalActualCost / approvedBudget) * 100), 100) : null;

    res.json({
      projectId: pid,
      projectName: project.name,
      projectStatus: project.status,
      physicalProgress: project.progress, // existing field — NOT derived from cost

      // Primary cost figures
      approvedBudget,
      estimatedCost: hasEstimate ? estimatedCost : null,
      boqPlannedCost,
      totalActualCost,

      // Estimate saved info
      hasEstimate,
      estimateConfidence: costSettings?.confidence || null,
      estimateSavedAt: costSettings?.savedAt || null,
      estimateSavedByName: costSettings?.savedByName || null,
      estimateAIInputs: costSettings?.aiInputs || null,
      estimatedCostBreakdown,

      // Breakdown of actual cost
      breakdown: {
        certifiedRaBillCost,   // grossValue of APPROVED+PAID bills
        labourCost,            // totalLabourCost from Muster Roll
        directCost,            // SUM(amount) from Direct Costs
        otherActualCost,       // ₹0
        totalActualCost,
      },

      // Direct Cost Summary
      directCostSummary: {
        totalEntries: projectDirectCosts.length,
        totalAmount: directCost,
        byCategory: directCostCategories,
      },

      // RA Bill summary by status
      raBillSummary: {
        total: projectBills.length,
        certified: certifiedBills.length,  // APPROVED+PAID
        paid: paidBills.length,
        submitted: submittedBills.length,
        draft: draftBills.length,
        rejected: rejectedBills.length,
      },

      // Muster Roll summary
      musterRollSummary: {
        totalEntries: projectEntries.length,
        totalWorkerDays: projectEntries.filter((e) => e.attendance === "PRESENT").length
          + projectEntries.filter((e) => e.attendance === "HALF_DAY").length * 0.5,
      },

      // BOQ summary
      boqSummary: {
        itemCount: projectBOQ.length,
        totalBOQCost: boqPlannedCost,
      },

      // Comparison A: Actual vs AI Estimate
      estimateComparison: hasEstimate ? {
        variance: estimateVariance,
        variancePercent: estimateVariancePct,
        status: estimateStatus,
      } : null,

      // Comparison B: Actual vs Approved Budget
      budgetComparison: approvedBudget > 0 ? {
        variance: budgetVariance,
        variancePercent: budgetVariancePct,
        remainingAmount: budgetRemainingAmount,
        status: budgetStatus,
        costProgress,
      } : null,

      // Accounting interpretation (always returned for transparency)
      accountingNote: "Actual Cost = grossValue of APPROVED+PAID RA Bills + totalLabourCost from Muster Roll entries + SUM(amount) from Direct Costs. RA Bills represent contractor-certified work (contractor's rates embed their own labour and materials). Muster Roll represents directly-employed daily-wage labour. Direct Costs represent site-level material procurements, equipment hire, transport, and site overhead. No double-counting. grossValue (not netPayable) is used because retention/TDS are cash-flow adjustments; the work cost is incurred regardless of cash release timing.",

      thresholds: THRESHOLDS,
    });
  } catch (err) {
    console.error("[Cost Control] GET cost-control error:", err);
    res.status(500).json({ error: "Failed to compute cost control data." });
  }
});

// ── GET /api/projects/:projectId/cost-breakdown ───────────────────────────
router.get("/projects/:projectId/cost-breakdown", authenticateToken, (req, res) => {
  try {
    const pid = parseInt(req.params.projectId);
    const project = projects.find((p) => p.id === pid);
    if (!project) return res.status(404).json({ error: "Project not found." });

    if (req.user.role === "client" && project.clientId !== req.user.id) {
      return res.status(403).json({ error: "Access denied." });
    }

    const costSettings = projectCostSettings.find((s) => s.projectId === pid) || null;
    const projectBOQ   = boqItems.filter((i) => i.projectId === pid);

    const certifiedBills = raBills.filter(
      (b) => b.projectId === pid && (b.status === "APPROVED" || b.status === "PAID")
    );
    const certifiedRaBillCost = certifiedBills.reduce((s, b) => s + (b.grossValue || 0), 0);

    const labourCost = musterRollEntries
      .filter((e) => e.projectId === pid)
      .reduce((sum, e) => sum + (e.totalLabourCost || 0), 0);

    const projectDirectCosts = directCosts.filter((c) => c.projectId === pid);
    const directCost = projectDirectCosts.reduce((sum, c) => sum + (c.amount || 0), 0);

    const directCostCategories = {
      MATERIAL: projectDirectCosts.filter((c) => c.category === "MATERIAL").reduce((s, c) => s + (c.amount || 0), 0),
      EQUIPMENT: projectDirectCosts.filter((c) => c.category === "EQUIPMENT").reduce((s, c) => s + (c.amount || 0), 0),
      TRANSPORTATION: projectDirectCosts.filter((c) => c.category === "TRANSPORTATION").reduce((s, c) => s + (c.amount || 0), 0),
      SITE_OVERHEAD: projectDirectCosts.filter((c) => c.category === "SITE_OVERHEAD").reduce((s, c) => s + (c.amount || 0), 0),
      OTHER: projectDirectCosts.filter((c) => c.category === "OTHER").reduce((s, c) => s + (c.amount || 0), 0),
    };

    const totalActualCost = certifiedRaBillCost + labourCost + directCost;

    // BOQ by category
    const boqByCategory = {};
    projectBOQ.forEach((item) => {
      if (!boqByCategory[item.category]) boqByCategory[item.category] = 0;
      boqByCategory[item.category] += item.estimatedAmount;
    });

    const estimatedBreakdown = costSettings?.estimatedCostBreakdown || null;

    res.json({
      projectId: pid,
      projectName: project.name,
      boqByCategory,
      certifiedRaBillCost,
      labourCost,
      directCost,
      directCosts: directCost,
      directCostCategories,
      totalActualCost,
      estimatedBreakdown,
      estimatedCost: costSettings?.estimatedCost || null,
      boqPlannedCost: projectBOQ.reduce((s, i) => s + i.estimatedAmount, 0),
    });
  } catch (err) {
    console.error("[Cost Control] GET cost-breakdown error:", err);
    res.status(500).json({ error: "Failed to fetch cost breakdown." });
  }
});

// ── GET /api/projects/:projectId/cost-timeline ────────────────────────────
router.get("/projects/:projectId/cost-timeline", authenticateToken, (req, res) => {
  try {
    const pid = parseInt(req.params.projectId);
    const project = projects.find((p) => p.id === pid);
    if (!project) return res.status(404).json({ error: "Project not found." });

    if (req.user.role === "client" && project.clientId !== req.user.id) {
      return res.status(403).json({ error: "Access denied." });
    }

    const monthMap = {};

    function getMonthBucket(dateStr) {
      const parsed = formatMonthKey(dateStr);
      if (!parsed) return null;
      if (!monthMap[parsed.key]) {
        monthMap[parsed.key] = {
          month: parsed.key,
          monthLabel: parsed.label,
          year: parsed.year,
          monthNum: parsed.month,
          raBillCost: 0,
          labourCost: 0,
          directCost: 0,
          totalActualCost: 0,
        };
      }
      return monthMap[parsed.key];
    }

    // 1. Certified RA Bills (APPROVED or PAID)
    const certifiedBills = raBills.filter(
      (b) => b.projectId === pid && (b.status === "APPROVED" || b.status === "PAID")
    );
    certifiedBills.forEach((b) => {
      const bucket = getMonthBucket(b.billDate || b.billingPeriodEnd || b.createdAt);
      if (bucket) {
        bucket.raBillCost += (b.grossValue || 0);
      }
    });

    // 2. Muster Roll Entries
    const projectEntries = musterRollEntries.filter((e) => e.projectId === pid);
    projectEntries.forEach((e) => {
      const bucket = getMonthBucket(e.date || e.createdAt);
      if (bucket) {
        bucket.labourCost += (e.totalLabourCost || 0);
      }
    });

    // 3. Direct Costs
    const projectDirectCosts = directCosts.filter((c) => c.projectId === pid);
    projectDirectCosts.forEach((c) => {
      const bucket = getMonthBucket(c.date || c.createdAt);
      if (bucket) {
        bucket.directCost += (c.amount || 0);
      }
    });

    // Compute monthly totals & sort chronologically
    const timeline = Object.values(monthMap)
      .map((b) => {
        b.totalActualCost = b.raBillCost + b.labourCost + b.directCost;
        return b;
      })
      .sort((a, b) => a.month.localeCompare(b.month));

    res.json({
      projectId: pid,
      projectName: project.name,
      timeline,
      monthCount: timeline.length,
      overallTotal: timeline.reduce((s, m) => s + m.totalActualCost, 0),
    });
  } catch (err) {
    console.error("[Cost Control] GET cost-timeline error:", err);
    res.status(500).json({ error: "Failed to generate project cost timeline." });
  }
});

// ── POST /api/projects/:projectId/cost-settings ───────────────────────────
router.post("/projects/:projectId/cost-settings", authenticateToken, requireRole("builder"), (req, res) => {
  try {
    const pid = parseInt(req.params.projectId);
    const project = projects.find((p) => p.id === pid);
    if (!project) return res.status(404).json({ error: "Project not found." });

    const { predicted_cost, breakdown, confidence, aiInputs } = req.body;

    if (!predicted_cost || typeof predicted_cost !== "number" || predicted_cost <= 0) {
      return res.status(400).json({
        error: "predicted_cost from /api/predict-cost is required and must be a positive number. Run the AI cost prediction first.",
      });
    }
    if (!breakdown || typeof breakdown !== "object") {
      return res.status(400).json({
        error: "breakdown from /api/predict-cost is required. Ensure you are passing the full predict-cost response.",
      });
    }

    const now = new Date().toISOString();
    const existing = projectCostSettings.findIndex((s) => s.projectId === pid);

    const newSettings = {
      projectId: pid,
      estimatedCost: Math.round(predicted_cost),
      estimatedCostBreakdown: breakdown,
      confidence: parseFloat(confidence) || 0.8,
      aiInputs: aiInputs || null,
      savedBy: req.user.id,
      savedByName: req.user.name,
      savedAt: now,
    };

    if (existing !== -1) {
      projectCostSettings[existing] = newSettings;
    } else {
      projectCostSettings.push(newSettings);
    }

    res.status(200).json({
      message: `AI estimate saved for project "${project.name}".`,
      ...newSettings,
    });
  } catch (err) {
    console.error("[Cost Control] POST cost-settings error:", err);
    res.status(500).json({ error: "Failed to save AI estimate." });
  }
});

module.exports = router;
