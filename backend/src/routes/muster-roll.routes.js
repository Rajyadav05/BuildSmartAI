/**
 * muster-roll.routes.js — Muster Roll / Labour Attendance & Wage API
 *
 * All wage calculations (daily wage, overtime, total) are computed
 * server-side. Frontend-supplied wage totals are IGNORED.
 */

const express = require("express");
const router = express.Router();
const { projects, workers, musterRollEntries } = require("../data/sampleData");
const { authenticateToken, requireRole } = require("../middleware/auth.middleware");

const ATTENDANCE_TYPES = ["PRESENT", "ABSENT", "HALF_DAY"];
const WORKER_CATEGORIES = ["Mason", "Helper", "Electrician", "Plumber", "Carpenter", "Supervisor", "Welder", "Painter", "Other"];

// ── Wage Calculation (server-side, always) ────────────────────────────────
function calculateWages(attendance, overtimeHours, wageRate, overtimeRate) {
  const wRate = parseFloat(wageRate) || 0;
  const otRate = parseFloat(overtimeRate) || 0;
  const otHours = parseFloat(overtimeHours) || 0;

  let dailyWage = 0;
  if (attendance === "PRESENT") dailyWage = wRate;
  else if (attendance === "HALF_DAY") dailyWage = Math.round(wRate * 0.5);
  else dailyWage = 0; // ABSENT

  const overtimeAmount = Math.round(otHours * otRate);
  const totalLabourCost = dailyWage + overtimeAmount;

  return { dailyWage, overtimeAmount, totalLabourCost };
}

// ── GET /api/workers ──────────────────────────────────────────────────────
router.get("/workers", authenticateToken, (req, res) => {
  try {
    let list = [...workers];

    if (req.query.projectId) {
      list = list.filter((w) => w.projectId === parseInt(req.query.projectId));
    }
    if (req.query.contractor) {
      list = list.filter((w) =>
        w.contractor.toLowerCase().includes(req.query.contractor.toLowerCase())
      );
    }
    if (req.query.category) {
      list = list.filter((w) => w.category === req.query.category);
    }
    if (req.query.search) {
      const q = req.query.search.toLowerCase();
      list = list.filter(
        (w) => w.name.toLowerCase().includes(q) || w.workerId.toLowerCase().includes(q)
      );
    }

    res.json(list);
  } catch (err) {
    console.error("[Muster Roll] GET /workers error:", err);
    res.status(500).json({ error: "Failed to fetch workers." });
  }
});

// ── POST /api/workers ─────────────────────────────────────────────────────
router.post("/workers", authenticateToken, requireRole("builder"), (req, res) => {
  try {
    const { name, workerId: wid, contractor, projectId, category, phone, wageRate, overtimeRate } = req.body;

    if (!name || !name.trim()) return res.status(400).json({ error: "Worker name is required." });
    if (!contractor || !contractor.trim()) return res.status(400).json({ error: "Contractor is required." });
    if (!projectId) return res.status(400).json({ error: "Project is required." });
    if (!category) return res.status(400).json({ error: "Worker category is required." });
    if (!WORKER_CATEGORIES.includes(category)) {
      return res.status(400).json({ error: `Invalid category. Must be one of: ${WORKER_CATEGORIES.join(", ")}.` });
    }
    if (parseFloat(wageRate) < 0) return res.status(400).json({ error: "Wage rate cannot be negative." });
    if (parseFloat(overtimeRate) < 0) return res.status(400).json({ error: "Overtime rate cannot be negative." });

    const pid = parseInt(projectId);
    const project = projects.find((p) => p.id === pid);
    if (!project) return res.status(404).json({ error: "Project not found." });

    const newId = workers.length > 0 ? Math.max(...workers.map((w) => w.id)) + 1 : 1;
    const autoWorkerId = wid && wid.trim() ? wid.trim() : `W-${String(newId).padStart(3, "0")}`;

    const newWorker = {
      id: newId,
      workerId: autoWorkerId,
      name: name.trim(),
      contractor: contractor.trim(),
      projectId: pid,
      category,
      phone: (phone || "").trim(),
      wageRate: parseFloat(wageRate) || 0,
      overtimeRate: parseFloat(overtimeRate) || 0,
      createdAt: new Date().toISOString(),
    };

    workers.push(newWorker);
    res.status(201).json(newWorker);
  } catch (err) {
    console.error("[Muster Roll] POST /workers error:", err);
    res.status(500).json({ error: "Failed to create worker." });
  }
});

// ── PUT /api/workers/:id ──────────────────────────────────────────────────
router.put("/workers/:id", authenticateToken, requireRole("builder"), (req, res) => {
  try {
    const wId = parseInt(req.params.id);
    const wIdx = workers.findIndex((w) => w.id === wId);
    if (wIdx === -1) return res.status(404).json({ error: "Worker not found." });

    const { name, contractor, category, phone, wageRate, overtimeRate } = req.body;
    if (category && !WORKER_CATEGORIES.includes(category)) {
      return res.status(400).json({ error: `Invalid category. Must be one of: ${WORKER_CATEGORIES.join(", ")}.` });
    }

    workers[wIdx] = {
      ...workers[wIdx],
      name: name ? name.trim() : workers[wIdx].name,
      contractor: contractor ? contractor.trim() : workers[wIdx].contractor,
      category: category || workers[wIdx].category,
      phone: phone !== undefined ? phone.trim() : workers[wIdx].phone,
      wageRate: wageRate !== undefined ? (parseFloat(wageRate) || 0) : workers[wIdx].wageRate,
      overtimeRate: overtimeRate !== undefined ? (parseFloat(overtimeRate) || 0) : workers[wIdx].overtimeRate,
    };

    res.json(workers[wIdx]);
  } catch (err) {
    console.error("[Muster Roll] PUT /workers/:id error:", err);
    res.status(500).json({ error: "Failed to update worker." });
  }
});

// ── GET /api/muster-roll/summary ──────────────────────────────────────────
// Must be registered before /muster-roll/:id to avoid param conflict
router.get("/muster-roll/summary", authenticateToken, (req, res) => {
  try {
    const { projectId, month, year } = req.query;
    if (!projectId) return res.status(400).json({ error: "projectId query parameter is required." });
    if (!month || !year) return res.status(400).json({ error: "month and year query parameters are required." });

    const pid = parseInt(projectId);
    const m = parseInt(month);
    const y = parseInt(year);

    const entries = musterRollEntries.filter((e) => {
      if (e.projectId !== pid) return false;
      const d = new Date(e.date);
      return d.getFullYear() === y && d.getMonth() + 1 === m;
    });

    // Aggregate by worker
    const workerMap = {};
    entries.forEach((e) => {
      if (!workerMap[e.workerId]) {
        workerMap[e.workerId] = {
          workerId: e.workerId,
          workerName: e.workerName,
          workerCode: e.workerCode,
          category: e.category,
          contractor: e.contractor,
          presentDays: 0,
          halfDays: 0,
          absentDays: 0,
          totalWorkerDays: 0,
          totalOvertimeHours: 0,
          totalRegularWage: 0,
          totalOvertimeCost: 0,
          totalLabourCost: 0,
        };
      }
      const agg = workerMap[e.workerId];
      if (e.attendance === "PRESENT") agg.presentDays++;
      else if (e.attendance === "HALF_DAY") agg.halfDays++;
      else agg.absentDays++;
      agg.totalOvertimeHours += e.overtimeHours;
      agg.totalRegularWage += e.dailyWage;
      agg.totalOvertimeCost += e.overtimeAmount;
      agg.totalLabourCost += e.totalLabourCost;
      agg.totalWorkerDays = agg.presentDays + agg.halfDays * 0.5;
    });

    const workerSummaries = Object.values(workerMap);

    const totals = workerSummaries.reduce(
      (acc, w) => {
        acc.totalWorkerDays += w.totalWorkerDays;
        acc.totalPresentDays += w.presentDays;
        acc.totalHalfDays += w.halfDays;
        acc.totalAbsentDays += w.absentDays;
        acc.totalRegularLabourCost += w.totalRegularWage;
        acc.totalOvertimeCost += w.totalOvertimeCost;
        acc.totalLabourCost += w.totalLabourCost;
        return acc;
      },
      { totalWorkerDays: 0, totalPresentDays: 0, totalHalfDays: 0, totalAbsentDays: 0, totalRegularLabourCost: 0, totalOvertimeCost: 0, totalLabourCost: 0 }
    );

    res.json({ projectId: pid, month: m, year: y, totals, workerSummaries });
  } catch (err) {
    console.error("[Muster Roll] GET /muster-roll/summary error:", err);
    res.status(500).json({ error: "Failed to generate muster roll summary." });
  }
});

// ── GET /api/muster-roll ──────────────────────────────────────────────────
router.get("/muster-roll", authenticateToken, (req, res) => {
  try {
    let entries = [...musterRollEntries];

    if (req.query.projectId) entries = entries.filter((e) => e.projectId === parseInt(req.query.projectId));
    if (req.query.date) entries = entries.filter((e) => e.date === req.query.date);
    if (req.query.workerId) entries = entries.filter((e) => e.workerId === parseInt(req.query.workerId));
    if (req.query.attendance) entries = entries.filter((e) => e.attendance === req.query.attendance.toUpperCase());
    if (req.query.category) entries = entries.filter((e) => e.category === req.query.category);
    if (req.query.contractor) {
      const q = req.query.contractor.toLowerCase();
      entries = entries.filter((e) => e.contractor.toLowerCase().includes(q));
    }
    if (req.query.search) {
      const q = req.query.search.toLowerCase();
      entries = entries.filter(
        (e) => e.workerName.toLowerCase().includes(q) || e.workerCode.toLowerCase().includes(q)
      );
    }

    entries.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    res.json(entries);
  } catch (err) {
    console.error("[Muster Roll] GET /muster-roll error:", err);
    res.status(500).json({ error: "Failed to fetch muster roll entries." });
  }
});

// ── GET /api/muster-roll/:id ──────────────────────────────────────────────
router.get("/muster-roll/:id", authenticateToken, (req, res) => {
  try {
    const entry = musterRollEntries.find((e) => e.id === parseInt(req.params.id));
    if (!entry) return res.status(404).json({ error: "Muster roll entry not found." });
    res.json(entry);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch muster roll entry." });
  }
});

// ── POST /api/muster-roll ─────────────────────────────────────────────────
router.post("/muster-roll", authenticateToken, requireRole("builder"), (req, res) => {
  try {
    const {
      workerId,
      projectId,
      date,
      attendance,
      hoursWorked = 0,
      overtimeHours = 0,
      wageRate,
      overtimeRate = 0,
      remarks = "",
    } = req.body;

    // Required field validation
    if (!workerId) return res.status(400).json({ error: "Worker is required." });
    if (!projectId) return res.status(400).json({ error: "Project is required." });
    if (!date) return res.status(400).json({ error: "Date is required." });
    if (!attendance) return res.status(400).json({ error: "Attendance status is required." });
    if (!ATTENDANCE_TYPES.includes(attendance)) {
      return res.status(400).json({ error: `Invalid attendance. Must be one of: ${ATTENDANCE_TYPES.join(", ")}.` });
    }
    if (parseFloat(hoursWorked) < 0) return res.status(400).json({ error: "Hours worked cannot be negative." });
    if (parseFloat(overtimeHours) < 0) return res.status(400).json({ error: "Overtime hours cannot be negative." });
    if (wageRate !== undefined && parseFloat(wageRate) < 0) return res.status(400).json({ error: "Wage rate cannot be negative." });
    if (parseFloat(overtimeRate) < 0) return res.status(400).json({ error: "Overtime rate cannot be negative." });

    const wid = parseInt(workerId);
    const pid = parseInt(projectId);
    const worker = workers.find((w) => w.id === wid);
    if (!worker) return res.status(404).json({ error: "Worker not found." });

    const project = projects.find((p) => p.id === pid);
    if (!project) return res.status(404).json({ error: "Project not found." });

    // Use worker's default rates if not overridden in request
    const effectiveWageRate = wageRate !== undefined ? parseFloat(wageRate) : worker.wageRate;
    const effectiveOtRate = overtimeRate !== undefined ? parseFloat(overtimeRate) : worker.overtimeRate;

    // Server-side wage calculation — IGNORE any totals from client
    const { dailyWage, overtimeAmount, totalLabourCost } = calculateWages(
      attendance,
      overtimeHours,
      effectiveWageRate,
      effectiveOtRate
    );

    const newId = musterRollEntries.length > 0 ? Math.max(...musterRollEntries.map((e) => e.id)) + 1 : 1;
    const newEntry = {
      id: newId,
      workerId: wid,
      workerName: worker.name,
      workerCode: worker.workerId,
      projectId: pid,
      projectName: project.name,
      contractor: worker.contractor,
      category: worker.category,
      date,
      attendance,
      hoursWorked: parseFloat(hoursWorked) || 0,
      overtimeHours: parseFloat(overtimeHours) || 0,
      wageRate: effectiveWageRate,
      overtimeRate: effectiveOtRate,
      // Server-calculated — cannot be overridden from client:
      dailyWage,
      overtimeAmount,
      totalLabourCost,
      remarks: (remarks || "").trim(),
      createdBy: req.user.id,
      createdByName: req.user.name,
      createdAt: new Date().toISOString(),
    };

    musterRollEntries.push(newEntry);
    res.status(201).json(newEntry);
  } catch (err) {
    console.error("[Muster Roll] POST /muster-roll error:", err);
    res.status(500).json({ error: "Failed to create muster roll entry." });
  }
});

// ── POST /api/muster-roll/bulk ────────────────────────────────────────────
router.post("/muster-roll/bulk", authenticateToken, requireRole("builder"), (req, res) => {
  try {
    const { projectId, date, entries: rawEntries = [] } = req.body;
    if (!projectId) return res.status(400).json({ error: "Project is required." });
    if (!date) return res.status(400).json({ error: "Date is required." });
    if (!rawEntries.length) return res.status(400).json({ error: "At least one entry is required." });

    const pid = parseInt(projectId);
    const project = projects.find((p) => p.id === pid);
    if (!project) return res.status(404).json({ error: "Project not found." });

    const saved = [];
    for (const raw of rawEntries) {
      const { workerId, attendance, hoursWorked = 0, overtimeHours = 0, remarks = "" } = raw;
      if (!workerId || !attendance) continue;
      if (!ATTENDANCE_TYPES.includes(attendance)) continue;

      const wid = parseInt(workerId);
      const worker = workers.find((w) => w.id === wid);
      if (!worker) continue;

      const { dailyWage, overtimeAmount, totalLabourCost } = calculateWages(
        attendance,
        overtimeHours,
        worker.wageRate,
        worker.overtimeRate
      );

      const newId = musterRollEntries.length > 0 ? Math.max(...musterRollEntries.map((e) => e.id)) + 1 : 1;
      const entry = {
        id: newId,
        workerId: wid,
        workerName: worker.name,
        workerCode: worker.workerId,
        projectId: pid,
        projectName: project.name,
        contractor: worker.contractor,
        category: worker.category,
        date,
        attendance,
        hoursWorked: parseFloat(hoursWorked) || 0,
        overtimeHours: parseFloat(overtimeHours) || 0,
        wageRate: worker.wageRate,
        overtimeRate: worker.overtimeRate,
        dailyWage,
        overtimeAmount,
        totalLabourCost,
        remarks: (remarks || "").trim(),
        createdBy: req.user.id,
        createdByName: req.user.name,
        createdAt: new Date().toISOString(),
      };

      musterRollEntries.push(entry);
      saved.push(entry);
    }

    res.status(201).json({ saved: saved.length, entries: saved });
  } catch (err) {
    console.error("[Muster Roll] POST /muster-roll/bulk error:", err);
    res.status(500).json({ error: "Failed to save bulk attendance." });
  }
});

// ── PUT /api/muster-roll/:id ──────────────────────────────────────────────
router.put("/muster-roll/:id", authenticateToken, requireRole("builder"), (req, res) => {
  try {
    const eId = parseInt(req.params.id);
    const eIdx = musterRollEntries.findIndex((e) => e.id === eId);
    if (eIdx === -1) return res.status(404).json({ error: "Muster roll entry not found." });

    const existing = musterRollEntries[eIdx];
    const { attendance, hoursWorked, overtimeHours, wageRate, overtimeRate, remarks } = req.body;

    if (attendance && !ATTENDANCE_TYPES.includes(attendance)) {
      return res.status(400).json({ error: `Invalid attendance. Must be one of: ${ATTENDANCE_TYPES.join(", ")}.` });
    }

    const effectiveAttendance = attendance || existing.attendance;
    const effectiveOtHours = overtimeHours !== undefined ? parseFloat(overtimeHours) : existing.overtimeHours;
    const effectiveWageRate = wageRate !== undefined ? parseFloat(wageRate) : existing.wageRate;
    const effectiveOtRate = overtimeRate !== undefined ? parseFloat(overtimeRate) : existing.overtimeRate;

    const { dailyWage, overtimeAmount, totalLabourCost } = calculateWages(
      effectiveAttendance,
      effectiveOtHours,
      effectiveWageRate,
      effectiveOtRate
    );

    musterRollEntries[eIdx] = {
      ...existing,
      attendance: effectiveAttendance,
      hoursWorked: hoursWorked !== undefined ? parseFloat(hoursWorked) : existing.hoursWorked,
      overtimeHours: effectiveOtHours,
      wageRate: effectiveWageRate,
      overtimeRate: effectiveOtRate,
      dailyWage,
      overtimeAmount,
      totalLabourCost,
      remarks: remarks !== undefined ? remarks.trim() : existing.remarks,
    };

    res.json(musterRollEntries[eIdx]);
  } catch (err) {
    console.error("[Muster Roll] PUT /muster-roll/:id error:", err);
    res.status(500).json({ error: "Failed to update muster roll entry." });
  }
});

// ── DELETE /api/muster-roll/:id ───────────────────────────────────────────
router.delete("/muster-roll/:id", authenticateToken, requireRole("builder"), (req, res) => {
  try {
    const eId = parseInt(req.params.id);
    const eIdx = musterRollEntries.findIndex((e) => e.id === eId);
    if (eIdx === -1) return res.status(404).json({ error: "Muster roll entry not found." });
    musterRollEntries.splice(eIdx, 1);
    res.json({ message: "Entry deleted successfully." });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete entry." });
  }
});

module.exports = router;
