/**
 * ra-bills.routes.js — Running Account Bill API
 *
 * All financial totals are RECALCULATED server-side on every create/update.
 * Frontend-supplied gross_value, total_deductions, net_payable are IGNORED —
 * only item quantities, rates, and deduction rates/amounts are trusted.
 */

const express = require("express");
const router = express.Router();
const { projects, raBills, raBillItems } = require("../data/sampleData");
const { authenticateToken, requireRole } = require("../middleware/auth.middleware");

// ── Status constants ──────────────────────────────────────────────────────
const STATUSES = ["DRAFT", "SUBMITTED", "UNDER_REVIEW", "APPROVED", "REJECTED", "PAID"];

// ── Helpers ───────────────────────────────────────────────────────────────

/**
 * Process raw item inputs → compute server-side quantities and amounts.
 * Throws an object { status, error } if validation fails.
 */
function processItems(rawItems) {
  const processed = [];
  for (const item of rawItems) {
    const contractQty = parseFloat(item.contractQty) || 0;
    const previousCertifiedQty = parseFloat(item.previousCertifiedQty) || 0;
    const currentQty = parseFloat(item.currentQty) || 0;
    const rate = parseFloat(item.rate) || 0;

    if (currentQty < 0) throw { status: 400, error: `Item "${item.description || item.itemCode}": Current quantity cannot be negative.` };
    if (rate < 0) throw { status: 400, error: `Item "${item.description || item.itemCode}": Rate cannot be negative.` };
    if (previousCertifiedQty < 0) throw { status: 400, error: `Item "${item.description || item.itemCode}": Previous certified quantity cannot be negative.` };
    if (contractQty < 0) throw { status: 400, error: `Item "${item.description || item.itemCode}": Contract quantity cannot be negative.` };

    const cumulativeQty = previousCertifiedQty + currentQty;

    if (contractQty > 0 && cumulativeQty > contractQty) {
      throw {
        status: 400,
        error: `Item "${item.description || item.itemCode}": Cumulative quantity (${cumulativeQty} ${item.unit || ""}) exceeds contract quantity (${contractQty} ${item.unit || ""}). Reduce current quantity to at most ${contractQty - previousCertifiedQty}.`,
      };
    }

    processed.push({
      itemCode: (item.itemCode || "").trim(),
      description: (item.description || "").trim(),
      unit: (item.unit || "").trim(),
      contractQty,
      previousCertifiedQty,
      currentQty,
      cumulativeQty,
      rate,
      previousAmount: Math.round(previousCertifiedQty * rate),
      currentAmount: Math.round(currentQty * rate),
      cumulativeAmount: Math.round(cumulativeQty * rate),
    });
  }
  return processed;
}

/**
 * Recalculate bill financial totals from processed items + deduction inputs.
 * NEVER accepts gross_value / net_payable from the request body.
 */
function recalculateTotals(processedItems, retentionRate, tdsRate, otherDeduction, advanceRecovery) {
  const rRate = parseFloat(retentionRate) || 0;
  const tRate = parseFloat(tdsRate) || 0;
  const otherDed = parseFloat(otherDeduction) || 0;
  const advanceRec = parseFloat(advanceRecovery) || 0;

  if (rRate < 0 || rRate > 100) throw { status: 400, error: "Retention rate must be between 0 and 100." };
  if (tRate < 0 || tRate > 100) throw { status: 400, error: "TDS rate must be between 0 and 100." };
  if (otherDed < 0) throw { status: 400, error: "Other deduction amount cannot be negative." };
  if (advanceRec < 0) throw { status: 400, error: "Advance recovery amount cannot be negative." };

  const grossValue = processedItems.reduce((sum, it) => sum + it.currentAmount, 0);
  const retentionAmount = Math.round(grossValue * rRate / 100);
  const tdsAmount = Math.round(grossValue * tRate / 100);
  const totalDeductions = retentionAmount + tdsAmount + Math.round(otherDed) + Math.round(advanceRec);
  const netPayable = grossValue - totalDeductions;

  return { grossValue, retentionAmount, tdsAmount, totalDeductions, netPayable };
}

// ── GET /api/ra-bills ─────────────────────────────────────────────────────
router.get("/ra-bills", authenticateToken, (req, res) => {
  try {
    let bills = [...raBills];

    // Builders see all bills; clients see only bills for their projects
    if (req.user.role === "client") {
      const clientProjectIds = projects
        .filter((p) => p.clientId === req.user.id)
        .map((p) => p.id);
      bills = bills.filter((b) => clientProjectIds.includes(b.projectId));
    }

    // Optional filters
    if (req.query.projectId) {
      bills = bills.filter((b) => b.projectId === parseInt(req.query.projectId));
    }
    if (req.query.status) {
      bills = bills.filter((b) => b.status === req.query.status.toUpperCase());
    }
    if (req.query.search) {
      const q = req.query.search.toLowerCase();
      bills = bills.filter(
        (b) =>
          b.billNumber.toLowerCase().includes(q) ||
          b.contractor.toLowerCase().includes(q) ||
          b.projectName.toLowerCase().includes(q)
      );
    }

    // Sort newest first
    bills.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    res.json(bills);
  } catch (err) {
    console.error("[RA Bills] GET /ra-bills error:", err);
    res.status(500).json({ error: "Failed to fetch RA Bills." });
  }
});

// ── GET /api/ra-bills/:id ─────────────────────────────────────────────────
router.get("/ra-bills/:id", authenticateToken, (req, res) => {
  try {
    const billId = parseInt(req.params.id);
    const bill = raBills.find((b) => b.id === billId);
    if (!bill) return res.status(404).json({ error: "RA Bill not found." });

    // Client access check
    if (req.user.role === "client") {
      const clientProjectIds = projects
        .filter((p) => p.clientId === req.user.id)
        .map((p) => p.id);
      if (!clientProjectIds.includes(bill.projectId)) {
        return res.status(403).json({ error: "Access denied." });
      }
    }

    const items = raBillItems.filter((i) => i.billId === billId);
    res.json({ ...bill, items });
  } catch (err) {
    console.error("[RA Bills] GET /ra-bills/:id error:", err);
    res.status(500).json({ error: "Failed to fetch RA Bill." });
  }
});

// ── POST /api/ra-bills ────────────────────────────────────────────────────
router.post("/ra-bills", authenticateToken, requireRole("builder"), (req, res) => {
  try {
    const {
      projectId,
      contractor,
      billNumber,
      billingPeriodStart,
      billingPeriodEnd,
      billDate,
      description,
      items: rawItems = [],
      retentionRate = 0,
      tdsRate = 0,
      otherDeduction = 0,
      advanceRecovery = 0,
    } = req.body;

    // Required field validation
    if (!projectId) return res.status(400).json({ error: "Project is required." });
    if (!contractor || !contractor.trim()) return res.status(400).json({ error: "Contractor name is required." });
    if (!billNumber || !billNumber.trim()) return res.status(400).json({ error: "Bill number is required." });
    if (!billingPeriodStart) return res.status(400).json({ error: "Billing period start date is required." });
    if (!billingPeriodEnd) return res.status(400).json({ error: "Billing period end date is required." });
    if (new Date(billingPeriodEnd) < new Date(billingPeriodStart)) {
      return res.status(400).json({ error: "Billing period end date must be after start date." });
    }

    const pid = parseInt(projectId);
    const project = projects.find((p) => p.id === pid);
    if (!project) return res.status(404).json({ error: "Project not found." });

    // Bill number uniqueness per project
    const duplicate = raBills.find(
      (b) => b.projectId === pid && b.billNumber.trim().toLowerCase() === billNumber.trim().toLowerCase()
    );
    if (duplicate) {
      return res.status(409).json({ error: `Bill number "${billNumber}" already exists for this project.` });
    }

    if (rawItems.length === 0) {
      return res.status(400).json({ error: "At least one BOQ line item is required." });
    }

    // Process and validate items (throws on validation error)
    let processedItems;
    try {
      processedItems = processItems(rawItems);
    } catch (validationErr) {
      return res.status(validationErr.status || 400).json({ error: validationErr.error });
    }

    // Server-side financial calculation (ignore any totals sent from client)
    let totals;
    try {
      totals = recalculateTotals(processedItems, retentionRate, tdsRate, otherDeduction, advanceRecovery);
    } catch (calcErr) {
      return res.status(calcErr.status || 400).json({ error: calcErr.error });
    }

    const now = new Date().toISOString();
    const newBill = {
      id: raBills.length > 0 ? Math.max(...raBills.map((b) => b.id)) + 1 : 1,
      billNumber: billNumber.trim(),
      projectId: pid,
      projectName: project.name,
      contractor: contractor.trim(),
      billingPeriodStart,
      billingPeriodEnd,
      billDate: billDate || now.split("T")[0],
      description: (description || "").trim(),
      status: "DRAFT",
      retentionRate: parseFloat(retentionRate) || 0,
      tdsRate: parseFloat(tdsRate) || 0,
      otherDeduction: parseFloat(otherDeduction) || 0,
      advanceRecovery: parseFloat(advanceRecovery) || 0,
      ...totals,
      createdBy: req.user.id,
      createdByName: req.user.name,
      submittedBy: null, submittedByName: null, submittedAt: null,
      approvedBy: null,  approvedByName: null,  approvedAt: null,
      rejectedBy: null,  rejectedByName: null,  rejectedAt: null, rejectionReason: null,
      paidBy: null,      paidByName: null,      paidAt: null,
      createdAt: now,
      updatedAt: now,
    };

    raBills.push(newBill);

    // Save line items
    const startItemId = raBillItems.length > 0 ? Math.max(...raBillItems.map((i) => i.id)) + 1 : 1;
    processedItems.forEach((item, idx) => {
      raBillItems.push({ id: startItemId + idx, billId: newBill.id, ...item });
    });

    const savedItems = raBillItems.filter((i) => i.billId === newBill.id);
    res.status(201).json({ ...newBill, items: savedItems });
  } catch (err) {
    console.error("[RA Bills] POST /ra-bills error:", err);
    res.status(500).json({ error: "Failed to create RA Bill. Please verify all fields and try again." });
  }
});

// ── PUT /api/ra-bills/:id ─────────────────────────────────────────────────
router.put("/ra-bills/:id", authenticateToken, requireRole("builder"), (req, res) => {
  try {
    const billId = parseInt(req.params.id);
    const billIdx = raBills.findIndex((b) => b.id === billId);
    if (billIdx === -1) return res.status(404).json({ error: "RA Bill not found." });

    const bill = raBills[billIdx];
    if (bill.status !== "DRAFT" && bill.status !== "REJECTED") {
      return res.status(400).json({ error: `Cannot edit a bill in "${bill.status}" status. Only DRAFT or REJECTED bills can be edited.` });
    }

    const {
      contractor,
      billingPeriodStart,
      billingPeriodEnd,
      billDate,
      description,
      items: rawItems,
      retentionRate,
      tdsRate,
      otherDeduction,
      advanceRecovery,
    } = req.body;

    // Recalculate if items provided
    let processedItems = raBillItems.filter((i) => i.billId === billId);
    if (rawItems && rawItems.length > 0) {
      try {
        processedItems = processItems(rawItems);
      } catch (validationErr) {
        return res.status(validationErr.status || 400).json({ error: validationErr.error });
      }

      // Replace items for this bill
      const firstId = raBillItems.length > 0 ? Math.max(...raBillItems.map((i) => i.id)) + 1 : 1;
      // Remove old items
      const toRemove = raBillItems.reduce((acc, item, idx) => {
        if (item.billId === billId) acc.push(idx);
        return acc;
      }, []);
      for (let i = toRemove.length - 1; i >= 0; i--) {
        raBillItems.splice(toRemove[i], 1);
      }
      processedItems.forEach((item, idx) => {
        raBillItems.push({ id: firstId + idx, billId, ...item });
      });
    }

    const rRate = retentionRate !== undefined ? parseFloat(retentionRate) : bill.retentionRate;
    const tRate = tdsRate !== undefined ? parseFloat(tdsRate) : bill.tdsRate;
    const otherDed = otherDeduction !== undefined ? parseFloat(otherDeduction) : bill.otherDeduction;
    const advRec = advanceRecovery !== undefined ? parseFloat(advanceRecovery) : bill.advanceRecovery;

    let totals;
    try {
      totals = recalculateTotals(processedItems, rRate, tRate, otherDed, advRec);
    } catch (calcErr) {
      return res.status(calcErr.status || 400).json({ error: calcErr.error });
    }

    const now = new Date().toISOString();
    raBills[billIdx] = {
      ...bill,
      contractor: contractor !== undefined ? contractor.trim() : bill.contractor,
      billingPeriodStart: billingPeriodStart || bill.billingPeriodStart,
      billingPeriodEnd: billingPeriodEnd || bill.billingPeriodEnd,
      billDate: billDate || bill.billDate,
      description: description !== undefined ? description.trim() : bill.description,
      retentionRate: rRate,
      tdsRate: tRate,
      otherDeduction: otherDed,
      advanceRecovery: advRec,
      ...totals,
      status: bill.status === "REJECTED" ? "DRAFT" : bill.status, // re-editing a rejected bill resets to DRAFT
      updatedAt: now,
    };

    const savedItems = raBillItems.filter((i) => i.billId === billId);
    res.json({ ...raBills[billIdx], items: savedItems });
  } catch (err) {
    console.error("[RA Bills] PUT /ra-bills/:id error:", err);
    res.status(500).json({ error: "Failed to update RA Bill." });
  }
});

// ── DELETE /api/ra-bills/:id ──────────────────────────────────────────────
router.delete("/ra-bills/:id", authenticateToken, requireRole("builder"), (req, res) => {
  try {
    const billId = parseInt(req.params.id);
    const billIdx = raBills.findIndex((b) => b.id === billId);
    if (billIdx === -1) return res.status(404).json({ error: "RA Bill not found." });

    if (raBills[billIdx].status !== "DRAFT") {
      return res.status(400).json({ error: "Only DRAFT bills can be deleted." });
    }

    raBills.splice(billIdx, 1);

    // Remove associated items
    const toRemove = raBillItems.reduce((acc, item, idx) => {
      if (item.billId === billId) acc.push(idx);
      return acc;
    }, []);
    for (let i = toRemove.length - 1; i >= 0; i--) {
      raBillItems.splice(toRemove[i], 1);
    }

    res.json({ message: "RA Bill deleted successfully." });
  } catch (err) {
    console.error("[RA Bills] DELETE /ra-bills/:id error:", err);
    res.status(500).json({ error: "Failed to delete RA Bill." });
  }
});

// ── POST /api/ra-bills/:id/submit ─────────────────────────────────────────
router.post("/ra-bills/:id/submit", authenticateToken, requireRole("builder"), (req, res) => {
  try {
    const billId = parseInt(req.params.id);
    const billIdx = raBills.findIndex((b) => b.id === billId);
    if (billIdx === -1) return res.status(404).json({ error: "RA Bill not found." });

    const bill = raBills[billIdx];
    if (bill.status !== "DRAFT") {
      return res.status(400).json({ error: `Cannot submit a bill with status "${bill.status}". Only DRAFT bills can be submitted.` });
    }

    const items = raBillItems.filter((i) => i.billId === billId);
    if (items.length === 0) {
      return res.status(400).json({ error: "Cannot submit a bill with no line items." });
    }

    const now = new Date().toISOString();
    raBills[billIdx] = {
      ...bill,
      status: "SUBMITTED",
      submittedBy: req.user.id,
      submittedByName: req.user.name,
      submittedAt: now,
      updatedAt: now,
    };

    res.json({ ...raBills[billIdx], items });
  } catch (err) {
    console.error("[RA Bills] submit error:", err);
    res.status(500).json({ error: "Failed to submit RA Bill." });
  }
});

// ── POST /api/ra-bills/:id/approve ───────────────────────────────────────
router.post("/ra-bills/:id/approve", authenticateToken, requireRole("builder"), (req, res) => {
  try {
    const billId = parseInt(req.params.id);
    const billIdx = raBills.findIndex((b) => b.id === billId);
    if (billIdx === -1) return res.status(404).json({ error: "RA Bill not found." });

    const bill = raBills[billIdx];
    if (bill.status !== "SUBMITTED" && bill.status !== "UNDER_REVIEW") {
      return res.status(400).json({ error: `Cannot approve a bill with status "${bill.status}". Bill must be SUBMITTED or UNDER_REVIEW.` });
    }

    const now = new Date().toISOString();
    raBills[billIdx] = {
      ...bill,
      status: "APPROVED",
      approvedBy: req.user.id,
      approvedByName: req.user.name,
      approvedAt: now,
      updatedAt: now,
    };

    const items = raBillItems.filter((i) => i.billId === billId);
    res.json({ ...raBills[billIdx], items });
  } catch (err) {
    console.error("[RA Bills] approve error:", err);
    res.status(500).json({ error: "Failed to approve RA Bill." });
  }
});

// ── POST /api/ra-bills/:id/reject ─────────────────────────────────────────
router.post("/ra-bills/:id/reject", authenticateToken, requireRole("builder"), (req, res) => {
  try {
    const billId = parseInt(req.params.id);
    const billIdx = raBills.findIndex((b) => b.id === billId);
    if (billIdx === -1) return res.status(404).json({ error: "RA Bill not found." });

    const bill = raBills[billIdx];
    if (bill.status !== "SUBMITTED" && bill.status !== "UNDER_REVIEW") {
      return res.status(400).json({ error: `Cannot reject a bill with status "${bill.status}". Bill must be SUBMITTED or UNDER_REVIEW.` });
    }

    const { reason } = req.body;
    const now = new Date().toISOString();
    raBills[billIdx] = {
      ...bill,
      status: "REJECTED",
      rejectedBy: req.user.id,
      rejectedByName: req.user.name,
      rejectedAt: now,
      rejectionReason: reason || "",
      updatedAt: now,
    };

    const items = raBillItems.filter((i) => i.billId === billId);
    res.json({ ...raBills[billIdx], items });
  } catch (err) {
    console.error("[RA Bills] reject error:", err);
    res.status(500).json({ error: "Failed to reject RA Bill." });
  }
});

// ── POST /api/ra-bills/:id/mark-paid ──────────────────────────────────────
router.post("/ra-bills/:id/mark-paid", authenticateToken, requireRole("builder"), (req, res) => {
  try {
    const billId = parseInt(req.params.id);
    const billIdx = raBills.findIndex((b) => b.id === billId);
    if (billIdx === -1) return res.status(404).json({ error: "RA Bill not found." });

    const bill = raBills[billIdx];
    if (bill.status !== "APPROVED") {
      return res.status(400).json({ error: `Cannot mark as paid. Bill must be APPROVED first. Current status: "${bill.status}".` });
    }

    const now = new Date().toISOString();
    raBills[billIdx] = {
      ...bill,
      status: "PAID",
      paidBy: req.user.id,
      paidByName: req.user.name,
      paidAt: now,
      updatedAt: now,
    };

    const items = raBillItems.filter((i) => i.billId === billId);
    res.json({ ...raBills[billIdx], items });
  } catch (err) {
    console.error("[RA Bills] mark-paid error:", err);
    res.status(500).json({ error: "Failed to mark RA Bill as paid." });
  }
});

module.exports = router;
