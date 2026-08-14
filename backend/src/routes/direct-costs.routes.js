/**
 * direct-costs.routes.js — Direct Project Cost Management API
 *
 * Tracks direct project expenses (materials, equipment hire, transport,
 * site overhead, miscellaneous expenses) incurred on a project.
 *
 * Backend recalculates amount = Math.round(quantity * rate) on create/update.
 * Frontend-supplied amount is IGNORED.
 *
 * Payment status (UNPAID, PARTIALLY_PAID, PAID) tracks cash settlement state,
 * but all valid recorded expenses contribute to Actual Project Cost incurred.
 */

const express = require("express");
const router = express.Router();
const { projects, directCosts } = require("../data/sampleData");
const { authenticateToken, requireRole } = require("../middleware/auth.middleware");

const DIRECT_COST_CATEGORIES = [
  "MATERIAL",
  "EQUIPMENT",
  "TRANSPORTATION",
  "SITE_OVERHEAD",
  "OTHER",
];

const PAYMENT_STATUSES = ["UNPAID", "PARTIALLY_PAID", "PAID"];

// ── GET /api/direct-costs ──────────────────────────────────────────────────
router.get("/direct-costs", authenticateToken, (req, res) => {
  try {
    let list = [...directCosts];

    // Clients see only direct costs for their assigned projects
    if (req.user.role === "client") {
      const clientProjectIds = projects
        .filter((p) => p.clientId === req.user.id)
        .map((p) => p.id);
      list = list.filter((c) => clientProjectIds.includes(c.projectId));
    }

    if (req.query.projectId) {
      list = list.filter((c) => c.projectId === parseInt(req.query.projectId));
    }

    if (req.query.category) {
      list = list.filter((c) => c.category === req.query.category.toUpperCase());
    }

    if (req.query.paymentStatus) {
      list = list.filter((c) => c.paymentStatus === req.query.paymentStatus.toUpperCase());
    }

    if (req.query.date) {
      list = list.filter((c) => c.date === req.query.date);
    }

    if (req.query.dateFrom) {
      list = list.filter((c) => c.date >= req.query.dateFrom);
    }

    if (req.query.dateTo) {
      list = list.filter((c) => c.date <= req.query.dateTo);
    }

    if (req.query.vendor) {
      const v = req.query.vendor.toLowerCase();
      list = list.filter((c) => c.vendor && c.vendor.toLowerCase().includes(v));
    }

    if (req.query.search) {
      const q = req.query.search.toLowerCase();
      list = list.filter(
        (c) =>
          (c.description && c.description.toLowerCase().includes(q)) ||
          (c.vendor && c.vendor.toLowerCase().includes(q)) ||
          (c.invoiceNumber && c.invoiceNumber.toLowerCase().includes(q)) ||
          (c.notes && c.notes.toLowerCase().includes(q))
      );
    }

    // Sort by date descending
    list.sort((a, b) => new Date(b.date) - new Date(a.date));

    // Summary calculation
    const totalAmount = list.reduce((sum, c) => sum + (c.amount || 0), 0);

    const categoryBreakdown = {};
    DIRECT_COST_CATEGORIES.forEach((cat) => {
      categoryBreakdown[cat] = list
        .filter((c) => c.category === cat)
        .reduce((sum, c) => sum + (c.amount || 0), 0);
    });

    res.json({
      costs: list,
      totalAmount,
      count: list.length,
      categoryBreakdown,
    });
  } catch (err) {
    console.error("[Direct Costs] GET /direct-costs error:", err);
    res.status(500).json({ error: "Failed to fetch direct costs." });
  }
});

// ── GET /api/direct-costs/:id ──────────────────────────────────────────────
router.get("/direct-costs/:id", authenticateToken, (req, res) => {
  try {
    const costId = parseInt(req.params.id);
    const item = directCosts.find((c) => c.id === costId);
    if (!item) return res.status(404).json({ error: "Direct cost record not found." });

    if (req.user.role === "client") {
      const clientProjectIds = projects
        .filter((p) => p.clientId === req.user.id)
        .map((p) => p.id);
      if (!clientProjectIds.includes(item.projectId)) {
        return res.status(403).json({ error: "Access denied." });
      }
    }

    res.json(item);
  } catch (err) {
    console.error("[Direct Costs] GET /direct-costs/:id error:", err);
    res.status(500).json({ error: "Failed to fetch direct cost record." });
  }
});

// ── POST /api/direct-costs ─────────────────────────────────────────────────
router.post("/direct-costs", authenticateToken, requireRole("builder"), (req, res) => {
  try {
    const {
      projectId,
      date,
      category,
      description,
      vendor,
      invoiceNumber,
      quantity,
      unit,
      rate,
      paymentStatus,
      notes,
    } = req.body;

    // Validation
    if (!projectId) return res.status(400).json({ error: "Project is required." });
    if (!date || !date.trim()) return res.status(400).json({ error: "Date is required." });
    if (!category || !category.trim()) return res.status(400).json({ error: "Category is required." });
    if (!description || !description.trim()) return res.status(400).json({ error: "Description is required." });
    if (!unit || !unit.trim()) return res.status(400).json({ error: "Unit is required." });

    const catUpper = category.trim().toUpperCase();
    if (!DIRECT_COST_CATEGORIES.includes(catUpper)) {
      return res.status(400).json({
        error: `Invalid category. Must be one of: ${DIRECT_COST_CATEGORIES.join(", ")}.`,
      });
    }

    const pid = parseInt(projectId);
    const project = projects.find((p) => p.id === pid);
    if (!project) return res.status(404).json({ error: "Project not found." });

    if (quantity === undefined || quantity === null || quantity === "") {
      return res.status(400).json({ error: "Quantity is required." });
    }
    if (rate === undefined || rate === null || rate === "") {
      return res.status(400).json({ error: "Rate is required." });
    }

    const qty = parseFloat(quantity);
    const rt = parseFloat(rate);

    if (isNaN(qty) || qty < 0) {
      return res.status(400).json({ error: "Quantity must be a non-negative number." });
    }
    if (isNaN(rt) || rt < 0) {
      return res.status(400).json({ error: "Rate must be a non-negative number." });
    }

    const pStatus = (paymentStatus || "UNPAID").toUpperCase();
    if (!PAYMENT_STATUSES.includes(pStatus)) {
      return res.status(400).json({
        error: `Invalid payment status. Must be one of: ${PAYMENT_STATUSES.join(", ")}.`,
      });
    }

    // Authoritative server calculation — frontend amount ignored
    const amount = Math.round(qty * rt);

    const newId = directCosts.length > 0 ? Math.max(...directCosts.map((c) => c.id)) + 1 : 1;

    const newRecord = {
      id: newId,
      projectId: pid,
      date: date.trim(),
      category: catUpper,
      description: description.trim(),
      vendor: (vendor || "").trim(),
      invoiceNumber: (invoiceNumber || "").trim(),
      quantity: qty,
      unit: unit.trim(),
      rate: rt,
      amount,
      paymentStatus: pStatus,
      notes: (notes || "").trim(),
      createdBy: req.user.id,
      createdByName: req.user.name,
      createdAt: new Date().toISOString(),
      updatedBy: null,
      updatedByName: null,
      updatedAt: null,
    };

    directCosts.push(newRecord);
    res.status(201).json(newRecord);
  } catch (err) {
    console.error("[Direct Costs] POST /direct-costs error:", err);
    res.status(500).json({ error: "Failed to create direct cost record." });
  }
});

// ── PUT /api/direct-costs/:id ──────────────────────────────────────────────
router.put("/direct-costs/:id", authenticateToken, requireRole("builder"), (req, res) => {
  try {
    const costId = parseInt(req.params.id);
    const idx = directCosts.findIndex((c) => c.id === costId);
    if (idx === -1) return res.status(404).json({ error: "Direct cost record not found." });

    const existing = directCosts[idx];
    const {
      date,
      category,
      description,
      vendor,
      invoiceNumber,
      quantity,
      unit,
      rate,
      paymentStatus,
      notes,
    } = req.body;

    const catUpper = category ? category.trim().toUpperCase() : existing.category;
    if (category && !DIRECT_COST_CATEGORIES.includes(catUpper)) {
      return res.status(400).json({
        error: `Invalid category. Must be one of: ${DIRECT_COST_CATEGORIES.join(", ")}.`,
      });
    }

    const qty = quantity !== undefined ? parseFloat(quantity) : existing.quantity;
    const rt = rate !== undefined ? parseFloat(rate) : existing.rate;

    if (isNaN(qty) || qty < 0) {
      return res.status(400).json({ error: "Quantity must be a non-negative number." });
    }
    if (isNaN(rt) || rt < 0) {
      return res.status(400).json({ error: "Rate must be a non-negative number." });
    }

    const pStatus = paymentStatus ? paymentStatus.toUpperCase() : existing.paymentStatus;
    if (paymentStatus && !PAYMENT_STATUSES.includes(pStatus)) {
      return res.status(400).json({
        error: `Invalid payment status. Must be one of: ${PAYMENT_STATUSES.join(", ")}.`,
      });
    }

    // Authoritative server-side calculation
    const amount = Math.round(qty * rt);

    directCosts[idx] = {
      ...existing,
      date: date !== undefined ? date.trim() : existing.date,
      category: catUpper,
      description: description !== undefined ? description.trim() : existing.description,
      vendor: vendor !== undefined ? vendor.trim() : existing.vendor,
      invoiceNumber: invoiceNumber !== undefined ? invoiceNumber.trim() : existing.invoiceNumber,
      quantity: qty,
      unit: unit !== undefined ? unit.trim() : existing.unit,
      rate: rt,
      amount,
      paymentStatus: pStatus,
      notes: notes !== undefined ? notes.trim() : existing.notes,
      updatedBy: req.user.id,
      updatedByName: req.user.name,
      updatedAt: new Date().toISOString(),
    };

    res.json(directCosts[idx]);
  } catch (err) {
    console.error("[Direct Costs] PUT /direct-costs/:id error:", err);
    res.status(500).json({ error: "Failed to update direct cost record." });
  }
});

// ── DELETE /api/direct-costs/:id ───────────────────────────────────────────
router.delete("/direct-costs/:id", authenticateToken, requireRole("builder"), (req, res) => {
  try {
    const costId = parseInt(req.params.id);
    const idx = directCosts.findIndex((c) => c.id === costId);
    if (idx === -1) return res.status(404).json({ error: "Direct cost record not found." });

    directCosts.splice(idx, 1);
    res.json({ message: "Direct cost record deleted successfully." });
  } catch (err) {
    console.error("[Direct Costs] DELETE /direct-costs/:id error:", err);
    res.status(500).json({ error: "Failed to delete direct cost record." });
  }
});

// ── GET /api/direct-cost-categories ────────────────────────────────────────
router.get("/direct-cost-categories", authenticateToken, (_req, res) => {
  res.json({ categories: DIRECT_COST_CATEGORIES, paymentStatuses: PAYMENT_STATUSES });
});

module.exports = router;
