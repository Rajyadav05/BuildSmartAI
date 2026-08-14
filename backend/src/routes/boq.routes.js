/**
 * boq.routes.js — Project Bill of Quantities API
 *
 * Backend calculates estimatedAmount = quantity × rate on every create/update.
 * Frontend-supplied estimatedAmount is IGNORED.
 *
 * Categories: CIVIL | STRUCTURAL | MASONRY | PLASTER | FLOORING |
 *             ELECTRICAL | PLUMBING | PAINTING | FINISHING | OTHER
 */

const express = require("express");
const router = express.Router();
const { projects, boqItems, raBills, raBillItems } = require("../data/sampleData");
const { authenticateToken, requireRole } = require("../middleware/auth.middleware");

const BOQ_CATEGORIES = [
  "CIVIL", "STRUCTURAL", "MASONRY", "PLASTER", "FLOORING",
  "ELECTRICAL", "PLUMBING", "PAINTING", "FINISHING", "OTHER",
];

// ── Helpers ───────────────────────────────────────────────────────────────

/**
 * Check whether a BOQ item is referenced by any APPROVED or PAID RA Bill item.
 * If yes, caller should warn but is not necessarily blocked from editing.
 */
function getApprovedRaBillUsage(boqItemId) {
  const items = raBillItems.filter((ri) => ri.boqItemId === boqItemId);
  return items.filter((ri) => {
    const bill = raBills.find((b) => b.id === ri.billId);
    return bill && (bill.status === "APPROVED" || bill.status === "PAID");
  });
}

// ── GET /api/boq ──────────────────────────────────────────────────────────
router.get("/boq", authenticateToken, (req, res) => {
  try {
    let items = [...boqItems];

    // Client: only their own project's BOQ
    if (req.user.role === "client") {
      const clientProjectIds = projects
        .filter((p) => p.clientId === req.user.id)
        .map((p) => p.id);
      items = items.filter((i) => clientProjectIds.includes(i.projectId));
    }

    if (req.query.projectId) {
      items = items.filter((i) => i.projectId === parseInt(req.query.projectId));
    }
    if (req.query.category) {
      items = items.filter((i) => i.category === req.query.category.toUpperCase());
    }
    if (req.query.search) {
      const q = req.query.search.toLowerCase();
      items = items.filter(
        (i) =>
          i.description.toLowerCase().includes(q) ||
          i.itemCode.toLowerCase().includes(q)
      );
    }

    // Attach total BOQ cost for the project if projectId filter applied
    const response = { items };
    if (req.query.projectId) {
      response.totalBOQCost = items.reduce((sum, i) => sum + i.estimatedAmount, 0);
      response.itemCount = items.length;
    }

    res.json(response);
  } catch (err) {
    console.error("[BOQ] GET /boq error:", err);
    res.status(500).json({ error: "Failed to fetch BOQ items." });
  }
});

// ── GET /api/boq/:id ──────────────────────────────────────────────────────
router.get("/boq/:id", authenticateToken, (req, res) => {
  try {
    const item = boqItems.find((i) => i.id === parseInt(req.params.id));
    if (!item) return res.status(404).json({ error: "BOQ item not found." });

    // Client access check
    if (req.user.role === "client") {
      const clientProjectIds = projects
        .filter((p) => p.clientId === req.user.id)
        .map((p) => p.id);
      if (!clientProjectIds.includes(item.projectId)) {
        return res.status(403).json({ error: "Access denied." });
      }
    }

    // Include usage info
    const approvedUsage = getApprovedRaBillUsage(item.id);
    res.json({ ...item, usedInApprovedBills: approvedUsage.length > 0 });
  } catch (err) {
    console.error("[BOQ] GET /boq/:id error:", err);
    res.status(500).json({ error: "Failed to fetch BOQ item." });
  }
});

// ── POST /api/boq ─────────────────────────────────────────────────────────
router.post("/boq", authenticateToken, requireRole("builder"), (req, res) => {
  try {
    const { projectId, itemCode, description, category, unit, quantity, rate } = req.body;

    // Validation
    if (!projectId) return res.status(400).json({ error: "Project is required." });
    if (!description || !description.trim()) return res.status(400).json({ error: "Description is required." });
    if (!unit || !unit.trim()) return res.status(400).json({ error: "Unit is required." });
    if (quantity === undefined || quantity === null || quantity === "")
      return res.status(400).json({ error: "Quantity is required." });
    if (rate === undefined || rate === null || rate === "")
      return res.status(400).json({ error: "Rate is required." });

    const qty = parseFloat(quantity);
    const rt = parseFloat(rate);
    if (isNaN(qty) || qty < 0) return res.status(400).json({ error: "Quantity must be a non-negative number." });
    if (isNaN(rt)  || rt  < 0) return res.status(400).json({ error: "Rate must be a non-negative number." });

    if (category && !BOQ_CATEGORIES.includes(category.toUpperCase())) {
      return res.status(400).json({ error: `Invalid category. Must be one of: ${BOQ_CATEGORIES.join(", ")}.` });
    }

    const pid = parseInt(projectId);
    const project = projects.find((p) => p.id === pid);
    if (!project) return res.status(404).json({ error: "Project not found." });

    // Server-calculated amount — frontend value ignored
    const estimatedAmount = Math.round(qty * rt);

    const newId = boqItems.length > 0 ? Math.max(...boqItems.map((i) => i.id)) + 1 : 1;
    const newItem = {
      id: newId,
      projectId: pid,
      itemCode: (itemCode || `BOQ-${String(newId).padStart(3, "0")}`).trim(),
      description: description.trim(),
      category: category ? category.toUpperCase() : "OTHER",
      unit: unit.trim(),
      quantity: qty,
      rate: rt,
      estimatedAmount,           // Server-calculated, always quantity × rate
      createdBy: req.user.id,
      createdByName: req.user.name,
      createdAt: new Date().toISOString(),
    };

    boqItems.push(newItem);
    res.status(201).json(newItem);
  } catch (err) {
    console.error("[BOQ] POST /boq error:", err);
    res.status(500).json({ error: "Failed to create BOQ item." });
  }
});

// ── PUT /api/boq/:id ──────────────────────────────────────────────────────
router.put("/boq/:id", authenticateToken, requireRole("builder"), (req, res) => {
  try {
    const boqId = parseInt(req.params.id);
    const idx = boqItems.findIndex((i) => i.id === boqId);
    if (idx === -1) return res.status(404).json({ error: "BOQ item not found." });

    const existing = boqItems[idx];

    // Warn if used in approved bills (but do NOT block the edit — historical bills retain their own snapshots)
    const approvedUsage = getApprovedRaBillUsage(boqId);
    const warning = approvedUsage.length > 0
      ? `This BOQ item is referenced by ${approvedUsage.length} approved/paid RA Bill(s). Historical bill calculations are NOT changed — only the BOQ plan is updated.`
      : null;

    const { itemCode, description, category, unit, quantity, rate } = req.body;

    const qty = quantity !== undefined ? parseFloat(quantity) : existing.quantity;
    const rt  = rate     !== undefined ? parseFloat(rate)     : existing.rate;

    if (isNaN(qty) || qty < 0) return res.status(400).json({ error: "Quantity must be a non-negative number." });
    if (isNaN(rt)  || rt  < 0) return res.status(400).json({ error: "Rate must be a non-negative number." });

    if (category && !BOQ_CATEGORIES.includes(category.toUpperCase())) {
      return res.status(400).json({ error: `Invalid category. Must be one of: ${BOQ_CATEGORIES.join(", ")}.` });
    }

    // Recalculate estimatedAmount — cannot be set directly
    const estimatedAmount = Math.round(qty * rt);

    boqItems[idx] = {
      ...existing,
      itemCode:        itemCode   !== undefined ? itemCode.trim()                   : existing.itemCode,
      description:     description!== undefined ? description.trim()                : existing.description,
      category:        category   !== undefined ? category.toUpperCase()            : existing.category,
      unit:            unit       !== undefined ? unit.trim()                       : existing.unit,
      quantity:        qty,
      rate:            rt,
      estimatedAmount,
    };

    res.json({ ...boqItems[idx], warning });
  } catch (err) {
    console.error("[BOQ] PUT /boq/:id error:", err);
    res.status(500).json({ error: "Failed to update BOQ item." });
  }
});

// ── DELETE /api/boq/:id ───────────────────────────────────────────────────
router.delete("/boq/:id", authenticateToken, requireRole("builder"), (req, res) => {
  try {
    const boqId = parseInt(req.params.id);
    const idx = boqItems.findIndex((i) => i.id === boqId);
    if (idx === -1) return res.status(404).json({ error: "BOQ item not found." });

    // Block delete if used in APPROVED or PAID RA Bills
    const approvedUsage = getApprovedRaBillUsage(boqId);
    if (approvedUsage.length > 0) {
      return res.status(400).json({
        error: `Cannot delete: this BOQ item is referenced by ${approvedUsage.length} approved/paid RA Bill(s). Delete or modify those bills first.`,
      });
    }

    boqItems.splice(idx, 1);
    res.json({ message: "BOQ item deleted successfully." });
  } catch (err) {
    console.error("[BOQ] DELETE /boq/:id error:", err);
    res.status(500).json({ error: "Failed to delete BOQ item." });
  }
});

// ── GET /api/boq/categories ───────────────────────────────────────────────
router.get("/boq-categories", authenticateToken, (req, res) => {
  res.json({ categories: BOQ_CATEGORIES });
});

module.exports = router;
