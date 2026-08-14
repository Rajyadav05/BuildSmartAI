const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";

// ── Helper ──────────────────────────────────────────────────────────────
async function request(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...options.headers };

  if (typeof window !== "undefined") {
    const token = localStorage.getItem("buildsmart_token");
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `API Error: ${res.status}`);
  }
  return data;
}

// ── Auth Endpoints ──────────────────────────────────────────────────────
export const loginUser = (credentials) =>
  request("/auth/login", { method: "POST", body: JSON.stringify(credentials) });

export const registerUser = (userData) =>
  request("/auth/register", { method: "POST", body: JSON.stringify(userData) });

export const getMe = () => request("/auth/me");

// ── AI Endpoints ────────────────────────────────────────────────────────
export const predictCost = (data) =>
  request("/predict-cost", { method: "POST", body: JSON.stringify(data) });

export const predictTime = (data) =>
  request("/predict-time", { method: "POST", body: JSON.stringify(data) });

export const assignAgent = (data) =>
  request("/assign-agent", { method: "POST", body: JSON.stringify(data) });

export const predictMaterials = (data) =>
  request("/predict-materials", { method: "POST", body: JSON.stringify(data) });

export const predictRisk = (data) =>
  request("/predict-risk", { method: "POST", body: JSON.stringify(data) });

export const getSuppliers = (material) =>
  request(`/suppliers${material ? `?material=${material}` : ""}`);

// ── Data Endpoints ──────────────────────────────────────────────────────
export const getProjects = () => request("/projects");
export const getProjectStats = () => request("/projects/stats");
export const getProject = (id) => request(`/projects/${id}`);
export const createProject = (data) =>
  request("/projects", { method: "POST", body: JSON.stringify(data) });
export const updateProject = (id, data) =>
  request(`/projects/${id}`, { method: "PUT", body: JSON.stringify(data) });
export const getMonthlyData = () => request("/monthly-data");
export const getAgents = () => request("/agents");
export const getUsers = () => request("/users");
export const getServices = (params = {}) => {
  const qs = new URLSearchParams(params).toString();
  return request(`/services${qs ? `?${qs}` : ""}`);
};
export const getBookings = () => request("/bookings");

export const getProjectMilestones = (projectId) =>
  request(`/projects/${projectId}/milestones`);

export const updateProjectMilestone = (projectId, data) =>
  request(`/projects/${projectId}/milestones`, { method: "PUT", body: JSON.stringify(data) });

export const getProjectLogs = (projectId) =>
  request(`/projects/${projectId}/logs`);

export const createProjectLog = (projectId, logData) =>
  request(`/projects/${projectId}/logs`, { method: "POST", body: JSON.stringify(logData) });

export const askChatAssistant = (question) =>
  request("/qa-chat", { method: "POST", body: JSON.stringify({ question }) });

// ── Real ML Model Endpoints ─────────────────────────────────────────────
export const predictPrice = (data) =>
  request("/predict-price", { method: "POST", body: JSON.stringify(data) });

export const getLocations = () => request("/locations");

// ── RA Bill Endpoints ────────────────────────────────────────────────────
export const getRaBills = (params = {}) => {
  const qs = new URLSearchParams(params).toString();
  return request(`/ra-bills${qs ? `?${qs}` : ""}`);
};
export const getRaBill = (id) => request(`/ra-bills/${id}`);
export const createRaBill = (data) =>
  request("/ra-bills", { method: "POST", body: JSON.stringify(data) });
export const updateRaBill = (id, data) =>
  request(`/ra-bills/${id}`, { method: "PUT", body: JSON.stringify(data) });
export const deleteRaBill = (id) =>
  request(`/ra-bills/${id}`, { method: "DELETE" });
export const submitRaBill = (id) =>
  request(`/ra-bills/${id}/submit`, { method: "POST", body: JSON.stringify({}) });
export const approveRaBill = (id) =>
  request(`/ra-bills/${id}/approve`, { method: "POST", body: JSON.stringify({}) });
export const rejectRaBill = (id, reason) =>
  request(`/ra-bills/${id}/reject`, { method: "POST", body: JSON.stringify({ reason }) });
export const markPaidRaBill = (id) =>
  request(`/ra-bills/${id}/mark-paid`, { method: "POST", body: JSON.stringify({}) });

// ── Muster Roll Endpoints ─────────────────────────────────────────────────
export const getWorkers = (params = {}) => {
  const qs = new URLSearchParams(params).toString();
  return request(`/workers${qs ? `?${qs}` : ""}`);
};
export const createWorker = (data) =>
  request("/workers", { method: "POST", body: JSON.stringify(data) });
export const updateWorker = (id, data) =>
  request(`/workers/${id}`, { method: "PUT", body: JSON.stringify(data) });

export const getMusterRoll = (params = {}) => {
  const qs = new URLSearchParams(params).toString();
  return request(`/muster-roll${qs ? `?${qs}` : ""}`);
};
export const createMusterEntry = (data) =>
  request("/muster-roll", { method: "POST", body: JSON.stringify(data) });
export const createBulkMusterEntries = (data) =>
  request("/muster-roll/bulk", { method: "POST", body: JSON.stringify(data) });
export const updateMusterEntry = (id, data) =>
  request(`/muster-roll/${id}`, { method: "PUT", body: JSON.stringify(data) });
export const deleteMusterEntry = (id) =>
  request(`/muster-roll/${id}`, { method: "DELETE" });
export const getMusterRollSummary = (params = {}) => {
  const qs = new URLSearchParams(params).toString();
  return request(`/muster-roll/summary${qs ? `?${qs}` : ""}`);
};

// ── Phase 3: BOQ Endpoints ────────────────────────────────────────────────
export const getBOQ = (params = {}) => {
  const qs = new URLSearchParams(params).toString();
  return request(`/boq${qs ? `?${qs}` : ""}`);
};
export const getBOQItem = (id) => request(`/boq/${id}`);
export const createBOQItem = (data) =>
  request("/boq", { method: "POST", body: JSON.stringify(data) });
export const updateBOQItem = (id, data) =>
  request(`/boq/${id}`, { method: "PUT", body: JSON.stringify(data) });
export const deleteBOQItem = (id) =>
  request(`/boq/${id}`, { method: "DELETE" });
export const getBOQCategories = () => request("/boq-categories");

// ── Phase 3: Cost Control Endpoints ──────────────────────────────────────
export const getProjectCostControl = (projectId) =>
  request(`/projects/${projectId}/cost-control`);
export const getProjectCostBreakdown = (projectId) =>
  request(`/projects/${projectId}/cost-breakdown`);
export const saveProjectCostSettings = (projectId, data) =>
  request(`/projects/${projectId}/cost-settings`, {
    method: "POST",
    body: JSON.stringify(data),
  });

// ── Phase 4: Direct Cost & Timeline Endpoints ────────────────────────────
export const getDirectCosts = (params = {}) => {
  const qs = new URLSearchParams(params).toString();
  return request(`/direct-costs${qs ? `?${qs}` : ""}`);
};
export const getDirectCost = (id) => request(`/direct-costs/${id}`);
export const createDirectCost = (data) =>
  request("/direct-costs", { method: "POST", body: JSON.stringify(data) });
export const updateDirectCost = (id, data) =>
  request(`/direct-costs/${id}`, { method: "PUT", body: JSON.stringify(data) });
export const deleteDirectCost = (id) =>
  request(`/direct-costs/${id}`, { method: "DELETE" });
export const getDirectCostCategories = () => request("/direct-cost-categories");
export const getProjectCostTimeline = (projectId) =>
  request(`/projects/${projectId}/cost-timeline`);

