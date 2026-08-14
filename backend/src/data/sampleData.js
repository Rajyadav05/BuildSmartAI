// ══════════════════════════════════════════════════════════════════════════
// BuildSmart AI — Data Access Layer & Store
// Mirrors PostgreSQL schema: Users, Agents, Projects, Bookings, Reviews
// Enforces Data-Layer Unique Email Index Constraints
// ══════════════════════════════════════════════════════════════════════════

class UniqueConstraintError extends Error {
  constructor(message, existingUser) {
    super(message);
    this.name = "UniqueConstraintError";
    this.existingUser = existingUser;
    this.isDuplicate = true;
  }
}

const users = [
  { id: 1, name: "Rajesh Kumar",  email: "rajesh@buildsmart.com", passwordHash: "$2b$10$Y8BXJGiEXpJ/MrZBfDybGOxBj9VwnuS8NDigrsdhzd9bMOwqaysBG", role: "builder",  company: "Kumar Constructions",  phone: "+91-9876543210", avatar: "RK", joinedDate: "2024-06-15" },
  { id: 2, name: "Priya Sharma",  email: "priya@gmail.com",       passwordHash: "$2b$10$Y8BXJGiEXpJ/MrZBfDybGOxBj9VwnuS8NDigrsdhzd9bMOwqaysBG", role: "client",   company: null,                   phone: "+91-9876543211", avatar: "PS", joinedDate: "2025-01-20" },
  { id: 3, name: "Vikram Singh",  email: "vikram@buildtech.in",   passwordHash: "$2b$10$Y8BXJGiEXpJ/MrZBfDybGOxBj9VwnuS8NDigrsdhzd9bMOwqaysBG", role: "builder",  company: "BuildTech Solutions",  phone: "+91-9876543212", avatar: "VS", joinedDate: "2024-03-10" },
  { id: 4, name: "Ananya Desai",  email: "ananya@gmail.com",      passwordHash: "$2b$10$Y8BXJGiEXpJ/MrZBfDybGOxBj9VwnuS8NDigrsdhzd9bMOwqaysBG", role: "client",   company: null,                   phone: "+91-9876543213", avatar: "AD", joinedDate: "2025-02-28" },
  { id: 5, name: "Suresh Reddy",  email: "suresh@gmail.com",      passwordHash: "$2b$10$Y8BXJGiEXpJ/MrZBfDybGOxBj9VwnuS8NDigrsdhzd9bMOwqaysBG", role: "client",   company: null,                   phone: "+91-9876543214", avatar: "SR", joinedDate: "2025-03-15" },
];

// Data-Layer Unique Index for Normalized Emails
const UniqueEmailIndex = new Map();

// Populate initial index
users.forEach((u) => {
  UniqueEmailIndex.set(u.email.trim().toLowerCase(), u);
});

function findUserByEmail(email) {
  if (!email) return null;
  const normalized = email.trim().toLowerCase();
  return UniqueEmailIndex.get(normalized) || null;
}

function addUser(userData) {
  if (!userData || !userData.email) {
    throw new Error("User object must contain an email address.");
  }
  const normalizedEmail = userData.email.trim().toLowerCase();
  
  if (UniqueEmailIndex.has(normalizedEmail)) {
    const existing = UniqueEmailIndex.get(normalizedEmail);
    throw new UniqueConstraintError(
      `An account with this email already exists as a ${existing.role === "builder" ? "Builder" : "Client"}.`,
      existing
    );
  }

  const newUser = {
    id: users.length + 1,
    ...userData,
    email: normalizedEmail,
  };

  users.push(newUser);
  UniqueEmailIndex.set(normalizedEmail, newUser);
  return newUser;
}

const agents = [
  { id: 1, name: "Amit Patel",      skill: "Structural",  rating: 4.8, availability: true,  distance: 12, workload: 3,  hourlyRate: 850,  completedProjects: 47, experience: 12, avatar: "AP" },
  { id: 2, name: "Deepak Verma",    skill: "Electrical",  rating: 4.5, availability: true,  distance: 8,  workload: 5,  hourlyRate: 750,  completedProjects: 35, experience: 8,  avatar: "DV" },
  { id: 3, name: "Meena Joshi",     skill: "Interior",    rating: 4.9, availability: false, distance: 25, workload: 7,  hourlyRate: 900,  completedProjects: 62, experience: 15, avatar: "MJ" },
  { id: 4, name: "Karan Malhotra",  skill: "Plumbing",    rating: 4.2, availability: true,  distance: 15, workload: 2,  hourlyRate: 650,  completedProjects: 28, experience: 6,  avatar: "KM" },
  { id: 5, name: "Sunita Rao",      skill: "Structural",  rating: 4.6, availability: true,  distance: 20, workload: 4,  hourlyRate: 800,  completedProjects: 41, experience: 10, avatar: "SR" },
  { id: 6, name: "Rahul Gupta",     skill: "Finishing",   rating: 4.7, availability: true,  distance: 5,  workload: 6,  hourlyRate: 780,  completedProjects: 53, experience: 11, avatar: "RG" },
  { id: 7, name: "Pooja Iyer",      skill: "Electrical",  rating: 4.4, availability: true,  distance: 30, workload: 1,  hourlyRate: 720,  completedProjects: 22, experience: 5,  avatar: "PI" },
  { id: 8, name: "Arun Nair",       skill: "Interior",    rating: 4.3, availability: true,  distance: 18, workload: 3,  hourlyRate: 680,  completedProjects: 31, experience: 7,  avatar: "AN" },
];

const projects = [
  { id: 1, name: "Sunrise Villa",           clientId: 2, clientName: "Priya Sharma",  builderId: 1, status: "in_progress", budget: 4500000,  spent: 2100000,  progress: 45,  startDate: "2026-01-15", endDate: "2026-08-30",  location: "Mumbai",    area: 2500, floors: 2, type: "Residential",  assignedAgentId: 1, description: "2BHK luxury villa with garden and pool" },
  { id: 2, name: "Tech Park Phase 2",       clientId: 4, clientName: "Ananya Desai",  builderId: 1, status: "in_progress", budget: 12000000, spent: 8500000,  progress: 72,  startDate: "2025-09-01", endDate: "2026-06-15",  location: "Pune",      area: 8000, floors: 4, type: "Commercial",   assignedAgentId: 2, description: "Commercial tech park with parking" },
  { id: 3, name: "Green Meadows Apartment", clientId: 5, clientName: "Suresh Reddy",  builderId: 3, status: "planning",    budget: 7500000,  spent: 500000,   progress: 8,   startDate: "2026-04-01", endDate: "2027-02-28",  location: "Bangalore", area: 5000, floors: 3, type: "Residential",  assignedAgentId: 5, description: "3BHK apartment complex with amenities" },
  { id: 4, name: "City Mall Renovation",    clientId: 4, clientName: "Ananya Desai",  builderId: 1, status: "completed",   budget: 3200000,  spent: 3050000,  progress: 100, startDate: "2025-06-01", endDate: "2025-12-20",  location: "Delhi",     area: 4000, floors: 2, type: "Commercial",   assignedAgentId: 3, description: "Complete mall interior renovation" },
  { id: 5, name: "Lakeside Bungalow",       clientId: 2, clientName: "Priya Sharma",  builderId: 3, status: "on_hold",     budget: 6800000,  spent: 1200000,  progress: 18,  startDate: "2026-02-10", endDate: "2026-11-30",  location: "Udaipur",   area: 3500, floors: 2, type: "Residential",  assignedAgentId: 6, description: "Premium lakeside bungalow" },
  { id: 6, name: "Warehouse Complex",       clientId: 5, clientName: "Suresh Reddy",  builderId: 1, status: "in_progress", budget: 5500000,  spent: 3200000,  progress: 58,  startDate: "2025-11-01", endDate: "2026-07-30",  location: "Chennai",   area: 6000, floors: 1, type: "Industrial",   assignedAgentId: 4, description: "Industrial warehouse with loading docks" },
];

const bookings = [
  { id: 1, userId: 2, projectId: 1, serviceType: "Full Construction",    date: "2025-12-20", status: "confirmed", amount: 4500000  },
  { id: 2, userId: 4, projectId: 2, serviceType: "Commercial Build",     date: "2025-08-15", status: "confirmed", amount: 12000000 },
  { id: 3, userId: 5, projectId: 3, serviceType: "Apartment Complex",    date: "2026-03-10", status: "pending",   amount: 7500000  },
  { id: 4, userId: 4, projectId: 4, serviceType: "Renovation",           date: "2025-05-20", status: "completed", amount: 3200000  },
  { id: 5, userId: 2, projectId: 5, serviceType: "Bungalow Construction", date: "2026-01-25", status: "on_hold",  amount: 6800000  },
];

const reviews = [
  { id: 1, agentId: 1, userId: 2, projectId: 1, rating: 5, comment: "Excellent structural work. Very professional and timely.",          date: "2026-03-15" },
  { id: 2, agentId: 2, userId: 4, projectId: 2, rating: 4, comment: "Good electrical work, minor delays but quality output.",             date: "2026-02-20" },
  { id: 3, agentId: 3, userId: 4, projectId: 4, rating: 5, comment: "Outstanding interior work. Exceeded expectations!",                  date: "2025-12-25" },
  { id: 4, agentId: 5, userId: 5, projectId: 3, rating: 4, comment: "Reliable and skilled. Would recommend for structural projects.",     date: "2026-03-28" },
  { id: 5, agentId: 6, userId: 2, projectId: 5, rating: 4, comment: "Great finishing quality, hope project resumes soon.",                date: "2026-03-10" },
];

const services = [
  { id: 1, name: "Residential Construction", description: "Complete home construction from foundation to finishing",          minBudget: 2000000,  maxBudget: 20000000, duration: "6-18 months", icon: "🏠", category: "construction" },
  { id: 2, name: "Commercial Build",         description: "Office spaces, retail outlets, and commercial complexes",          minBudget: 5000000,  maxBudget: 50000000, duration: "8-24 months", icon: "🏢", category: "construction" },
  { id: 3, name: "Renovation & Remodeling",  description: "Interior and exterior renovation of existing structures",          minBudget: 500000,   maxBudget: 10000000, duration: "2-6 months",  icon: "🔨", category: "renovation"   },
  { id: 4, name: "Interior Design",          description: "Complete interior design and execution",                           minBudget: 300000,   maxBudget: 5000000,  duration: "1-4 months",  icon: "🎨", category: "design"       },
  { id: 5, name: "Structural Consultation",  description: "Expert structural analysis and consultation",                      minBudget: 50000,    maxBudget: 500000,   duration: "1-2 weeks",   icon: "📐", category: "consultation" },
  { id: 6, name: "Industrial Construction",  description: "Warehouses, factories, and industrial facilities",                 minBudget: 3000000,  maxBudget: 30000000, duration: "6-12 months", icon: "🏭", category: "construction" },
];

const monthlyData = [
  { month: "Jul",  budget: 1200000,  actual: 1150000  },
  { month: "Aug",  budget: 1400000,  actual: 1380000  },
  { month: "Sep",  budget: 1600000,  actual: 1720000  },
  { month: "Oct",  budget: 1800000,  actual: 1650000  },
  { month: "Nov",  budget: 2000000,  actual: 2100000  },
  { month: "Dec",  budget: 1900000,  actual: 1850000  },
  { month: "Jan",  budget: 2200000,  actual: 2050000  },
  { month: "Feb",  budget: 2400000,  actual: 2380000  },
  { month: "Mar",  budget: 2600000,  actual: 2750000  },
  { month: "Apr",  budget: 2100000,  actual: 2000000  },
];

const suppliers = [
  { id: 1, name: "Ultratech Cement Depot", material: "Cement", rating: 4.8, distance: 5, priceIndex: 1.05, availability: true, location: "Mumbai" },
  { id: 2, name: "Ambuja Cement Supply", material: "Cement", rating: 4.5, distance: 12, priceIndex: 0.95, availability: true, location: "Mumbai" },
  { id: 3, name: "ACC Cement Hub", material: "Cement", rating: 4.2, distance: 22, priceIndex: 0.85, availability: true, location: "Pune" },
  { id: 4, name: "Tata Tiscon Steel Store", material: "Steel", rating: 4.9, distance: 8, priceIndex: 1.10, availability: true, location: "Mumbai" },
  { id: 5, name: "JSW NeoSteel Traders", material: "Steel", rating: 4.6, distance: 15, priceIndex: 1.00, availability: true, location: "Mumbai" },
  { id: 6, name: "Sail Steel Yards", material: "Steel", rating: 4.3, distance: 28, priceIndex: 0.90, availability: false, location: "Pune" },
  { id: 7, name: "Lafarge Brickworks Ltd", material: "Bricks", rating: 4.4, distance: 18, priceIndex: 0.95, availability: true, location: "Pune" },
  { id: 8, name: "JK Brick Kilns", material: "Bricks", rating: 4.1, distance: 30, priceIndex: 0.80, availability: true, location: "Mumbai" },
  { id: 9, name: "Apex Clay Bricks", material: "Bricks", rating: 4.7, distance: 9, priceIndex: 1.15, availability: true, location: "Mumbai" },
  { id: 10, name: "Reliable Sand & Aggregates", material: "Sand", rating: 4.5, distance: 14, priceIndex: 1.00, availability: true, location: "Mumbai" },
  { id: 11, name: "Riverbed Sand Miners", material: "Sand", rating: 4.0, distance: 35, priceIndex: 0.85, availability: true, location: "Pune" },
  { id: 12, name: "Asian Paints Exclusive", material: "Paint", rating: 4.9, distance: 3, priceIndex: 1.20, availability: true, location: "Mumbai" },
  { id: 13, name: "Berger Paints Depot", material: "Paint", rating: 4.6, distance: 7, priceIndex: 1.00, availability: true, location: "Mumbai" },
  { id: 14, name: "Nerolac Paint Hub", material: "Paint", rating: 4.2, distance: 15, priceIndex: 0.90, availability: true, location: "Pune" },
];

const milestones = [
  { id: 1, projectId: 1, name: "Site Planning & Permitting", status: "completed", date: "2026-01-20", remarks: "All approvals in place." },
  { id: 2, projectId: 1, name: "Excavation & Foundation", status: "completed", date: "2026-03-10", remarks: "Foundation concrete poured." },
  { id: 3, projectId: 1, name: "Framing & Structure", status: "in_progress", date: "2026-05-12", remarks: "Pillar casting active." },
  { id: 4, projectId: 1, name: "Plumbing, Wiring & Plastering", status: "not_started", date: null, remarks: "" },
  { id: 5, projectId: 1, name: "Interior Finishing & Paint", status: "not_started", date: null, remarks: "" },
  { id: 6, projectId: 1, name: "Final Walkthrough & Handover", status: "not_started", date: null, remarks: "" },
  { id: 7, projectId: 2, name: "Site Planning & Permitting", status: "completed", date: "2025-09-10", remarks: "NOC secured." },
  { id: 8, projectId: 2, name: "Excavation & Foundation", status: "completed", date: "2025-11-20", remarks: "Dual cell basement completed." },
  { id: 9, projectId: 2, name: "Framing & Structure", status: "completed", date: "2026-02-28", remarks: "All 4 floors casted." },
  { id: 10, projectId: 2, name: "Plumbing, Wiring & Plastering", status: "in_progress", date: "2026-05-01", remarks: "Electrical trunking underway." },
  { id: 11, projectId: 2, name: "Interior Finishing & Paint", status: "not_started", date: null, remarks: "" },
  { id: 12, projectId: 2, name: "Final Walkthrough & Handover", status: "not_started", date: null, remarks: "" },
  { id: 13, projectId: 3, name: "Site Planning & Permitting", status: "in_progress", date: "2026-04-10", remarks: "Zoning approval pending." },
  { id: 14, projectId: 3, name: "Excavation & Foundation", status: "not_started", date: null, remarks: "" },
  { id: 15, projectId: 3, name: "Framing & Structure", status: "not_started", date: null, remarks: "" },
  { id: 16, projectId: 3, name: "Plumbing, Wiring & Plastering", status: "not_started", date: null, remarks: "" },
  { id: 17, projectId: 3, name: "Interior Finishing & Paint", status: "not_started", date: null, remarks: "" },
  { id: 18, projectId: 3, name: "Final Walkthrough & Handover", status: "not_started", date: null, remarks: "" },
  { id: 19, projectId: 4, name: "Site Planning & Permitting", status: "completed", date: "2025-06-15", remarks: "Structural audit complete." },
  { id: 20, projectId: 4, name: "Excavation & Foundation", status: "completed", date: "2025-08-01", remarks: "Footings reinforced." },
  { id: 21, projectId: 4, name: "Framing & Structure", status: "completed", date: "2025-09-30", remarks: "Shell completed." },
  { id: 22, projectId: 4, name: "Plumbing, Wiring & Plastering", status: "completed", date: "2025-11-15", remarks: "Fittings completed." },
  { id: 23, projectId: 4, name: "Interior Finishing & Paint", status: "completed", date: "2025-12-10", remarks: "Cladding and paint finished." },
  { id: 24, projectId: 4, name: "Final Walkthrough & Handover", status: "completed", date: "2025-12-20", remarks: "Project handed over to owners." },
  { id: 25, projectId: 5, name: "Site Planning & Permitting", status: "completed", date: "2026-02-20", remarks: "Sanctions active." },
  { id: 26, projectId: 5, name: "Excavation & Foundation", status: "in_progress", date: "2026-03-05", remarks: "Excavation paused." },
  { id: 27, projectId: 5, name: "Framing & Structure", status: "not_started", date: null, remarks: "" },
  { id: 28, projectId: 5, name: "Plumbing, Wiring & Plastering", status: "not_started", date: null, remarks: "" },
  { id: 29, projectId: 5, name: "Interior Finishing & Paint", status: "not_started", date: null, remarks: "" },
  { id: 30, projectId: 5, name: "Final Walkthrough & Handover", status: "not_started", date: null, remarks: "" },
  { id: 31, projectId: 6, name: "Site Planning & Permitting", status: "completed", date: "2025-11-10", remarks: "Warehouse design approved." },
  { id: 32, projectId: 6, name: "Excavation & Foundation", status: "completed", date: "2026-01-15", remarks: "Heavy columns footings completed." },
  { id: 33, projectId: 6, name: "Framing & Structure", status: "in_progress", date: "2026-03-20", remarks: "Gantry girders installation." },
  { id: 34, projectId: 6, name: "Plumbing, Wiring & Plastering", status: "not_started", date: null, remarks: "" },
  { id: 35, projectId: 6, name: "Interior Finishing & Paint", status: "not_started", date: null, remarks: "" },
  { id: 36, projectId: 6, name: "Final Walkthrough & Handover", status: "not_started", date: null, remarks: "" }
];

const dailyLogs = [
  { id: 1, projectId: 1, date: "2026-05-10", workers: 12, tasks: "Scaffolding erection on northern wing", cementBags: 15, steelTons: 0.2, bricks: 0 },
  { id: 2, projectId: 1, date: "2026-05-11", workers: 14, tasks: "Beam reinforcement welding", cementBags: 5, steelTons: 0.8, bricks: 0 },
  { id: 3, projectId: 2, date: "2026-05-09", workers: 22, tasks: "Electrical conduit wiring on 3rd floor", cementBags: 0, steelTons: 0.0, bricks: 0 },
];

// ══════════════════════════════════════════════════════════════════════════
// RA Bill Module — In-Memory Store
// Pattern mirrors the existing arrays above (data resets on server restart).
// ══════════════════════════════════════════════════════════════════════════

/* DEMO DATA — clearly identified as demo, not real company records */
const raBills = [
  {
    id: 1,
    billNumber: "RA-001",
    projectId: 1,
    projectName: "Sunrise Villa",
    contractor: "Kumar Constructions",
    billingPeriodStart: "2026-07-01",
    billingPeriodEnd: "2026-07-31",
    billDate: "2026-07-31",
    description: "July 2026 Running Account Bill — structural works",
    status: "APPROVED",
    retentionRate: 5,
    tdsRate: 2,
    otherDeduction: 0,
    advanceRecovery: 50000,
    // Server-calculated totals (computed at creation time)
    grossValue: 1115000,
    retentionAmount: 55750,
    tdsAmount: 22300,
    totalDeductions: 128050,
    netPayable: 986950,
    // Audit trail
    createdBy: 1,
    createdByName: "Rajesh Kumar",
    submittedBy: 1,
    submittedByName: "Rajesh Kumar",
    submittedAt: "2026-08-01T09:00:00Z",
    approvedBy: 1,
    approvedByName: "Rajesh Kumar",
    approvedAt: "2026-08-03T11:00:00Z",
    rejectedBy: null,
    rejectedByName: null,
    rejectedAt: null,
    rejectionReason: null,
    paidBy: null,
    paidByName: null,
    paidAt: null,
    createdAt: "2026-07-31T10:00:00Z",
    updatedAt: "2026-08-03T11:00:00Z",
  },
  {
    id: 2,
    billNumber: "RA-002",
    projectId: 2,
    projectName: "Tech Park Phase 2",
    contractor: "BuildTech Solutions",
    billingPeriodStart: "2026-07-01",
    billingPeriodEnd: "2026-07-31",
    billDate: "2026-07-31",
    description: "July 2026 RA Bill — electrical & plumbing works",
    status: "DRAFT",
    retentionRate: 5,
    tdsRate: 2,
    otherDeduction: 0,
    advanceRecovery: 0,
    grossValue: 480000,
    retentionAmount: 24000,
    tdsAmount: 9600,
    totalDeductions: 33600,
    netPayable: 446400,
    createdBy: 3,
    createdByName: "Vikram Singh",
    submittedBy: null,
    submittedByName: null,
    submittedAt: null,
    approvedBy: null,
    approvedByName: null,
    approvedAt: null,
    rejectedBy: null,
    rejectedByName: null,
    rejectedAt: null,
    rejectionReason: null,
    paidBy: null,
    paidByName: null,
    paidAt: null,
    createdAt: "2026-08-10T14:00:00Z",
    updatedAt: "2026-08-10T14:00:00Z",
  },
];

/* DEMO DATA — line items for RA bills above */
const raBillItems = [
  // Items for Bill RA-001
  {
    id: 1,
    billId: 1,
    itemCode: "RCC-01",
    description: "RCC Column Work",
    unit: "cum",
    contractQty: 500,
    previousCertifiedQty: 200,
    currentQty: 150,
    cumulativeQty: 350,
    rate: 4500,
    previousAmount: 900000,
    currentAmount: 675000,
    cumulativeAmount: 1575000,
  },
  {
    id: 2,
    billId: 1,
    itemCode: "BRK-01",
    description: "Brick Masonry",
    unit: "cum",
    contractQty: 800,
    previousCertifiedQty: 300,
    currentQty: 200,
    cumulativeQty: 500,
    rate: 2200,
    previousAmount: 660000,
    currentAmount: 440000,
    cumulativeAmount: 1100000,
  },
  // Items for Bill RA-002
  {
    id: 3,
    billId: 2,
    itemCode: "ELEC-01",
    description: "Electrical Conduit & Wiring (3rd floor)",
    unit: "rmt",
    contractQty: 2000,
    previousCertifiedQty: 800,
    currentQty: 600,
    cumulativeQty: 1400,
    rate: 800,
    previousAmount: 640000,
    currentAmount: 480000,
    cumulativeAmount: 1120000,
  },
];

// ══════════════════════════════════════════════════════════════════════════
// Muster Roll Module — In-Memory Store
// ══════════════════════════════════════════════════════════════════════════

/* DEMO DATA — clearly identified */
const workers = [
  { id: 1, workerId: "W-001", name: "Ramesh Kumar",  contractor: "Kumar Constructions", projectId: 1, category: "Mason",       phone: "+91-9876540001", wageRate: 700,  overtimeRate: 120, createdAt: "2026-07-01T00:00:00Z" },
  { id: 2, workerId: "W-002", name: "Suresh Mehta",  contractor: "Kumar Constructions", projectId: 1, category: "Helper",      phone: "+91-9876540002", wageRate: 550,  overtimeRate: 90,  createdAt: "2026-07-01T00:00:00Z" },
  { id: 3, workerId: "W-003", name: "Amit Yadav",    contractor: "Kumar Constructions", projectId: 1, category: "Electrician", phone: "+91-9876540003", wageRate: 900,  overtimeRate: 150, createdAt: "2026-07-01T00:00:00Z" },
  { id: 4, workerId: "W-004", name: "Dinesh Patil",  contractor: "BuildTech Solutions", projectId: 2, category: "Mason",       phone: "+91-9876540004", wageRate: 720,  overtimeRate: 120, createdAt: "2026-07-01T00:00:00Z" },
  { id: 5, workerId: "W-005", name: "Raju Nair",     contractor: "BuildTech Solutions", projectId: 2, category: "Plumber",     phone: "+91-9876540005", wageRate: 850,  overtimeRate: 140, createdAt: "2026-07-01T00:00:00Z" },
];

/* DEMO DATA — attendance entries */
const musterRollEntries = [
  {
    id: 1,
    workerId: 1,
    workerName: "Ramesh Kumar",
    workerCode: "W-001",
    projectId: 1,
    projectName: "Sunrise Villa",
    contractor: "Kumar Constructions",
    category: "Mason",
    date: "2026-08-14",
    attendance: "PRESENT",
    hoursWorked: 8,
    overtimeHours: 2,
    wageRate: 700,
    overtimeRate: 120,
    dailyWage: 700,
    overtimeAmount: 240,
    totalLabourCost: 940,
    remarks: "",
    createdBy: 1,
    createdByName: "Rajesh Kumar",
    createdAt: "2026-08-14T18:00:00Z",
  },
  {
    id: 2,
    workerId: 2,
    workerName: "Suresh Mehta",
    workerCode: "W-002",
    projectId: 1,
    projectName: "Sunrise Villa",
    contractor: "Kumar Constructions",
    category: "Helper",
    date: "2026-08-14",
    attendance: "HALF_DAY",
    hoursWorked: 4,
    overtimeHours: 0,
    wageRate: 550,
    overtimeRate: 90,
    dailyWage: 275,
    overtimeAmount: 0,
    totalLabourCost: 275,
    remarks: "Left early — family emergency",
    createdBy: 1,
    createdByName: "Rajesh Kumar",
    createdAt: "2026-08-14T18:00:00Z",
  },
  {
    id: 3,
    workerId: 3,
    workerName: "Amit Yadav",
    workerCode: "W-003",
    projectId: 1,
    projectName: "Sunrise Villa",
    contractor: "Kumar Constructions",
    category: "Electrician",
    date: "2026-08-14",
    attendance: "ABSENT",
    hoursWorked: 0,
    overtimeHours: 0,
    wageRate: 900,
    overtimeRate: 150,
    dailyWage: 0,
    overtimeAmount: 0,
    totalLabourCost: 0,
    remarks: "Sick leave",
    createdBy: 1,
    createdByName: "Rajesh Kumar",
    createdAt: "2026-08-14T18:00:00Z",
  },
];

// ══════════════════════════════════════════════════════════════════════════
// Phase 3 — BOQ + Cost Control — In-Memory Store
// ══════════════════════════════════════════════════════════════════════════

/* DEMO DATA — Project-level Bill of Quantities */
const boqItems = [
  // Project 1 — Sunrise Villa (area: 2500 sqft, 2 floors, Residential)
  { id: 1, projectId: 1, itemCode: "SV-CIV-01",  description: "Earthwork Excavation",              category: "CIVIL",      unit: "cum",  quantity: 150,  rate: 350,  estimatedAmount: 52500,   createdBy: 1, createdByName: "Rajesh Kumar", createdAt: "2026-01-20T00:00:00Z" },
  { id: 2, projectId: 1, itemCode: "SV-STR-01",  description: "RCC Column Work (M25)",             category: "STRUCTURAL", unit: "cum",  quantity: 500,  rate: 4500, estimatedAmount: 2250000,  createdBy: 1, createdByName: "Rajesh Kumar", createdAt: "2026-01-20T00:00:00Z" },
  { id: 3, projectId: 1, itemCode: "SV-STR-02",  description: "RCC Beam & Slab (M25)",             category: "STRUCTURAL", unit: "cum",  quantity: 380,  rate: 4200, estimatedAmount: 1596000,  createdBy: 1, createdByName: "Rajesh Kumar", createdAt: "2026-01-20T00:00:00Z" },
  { id: 4, projectId: 1, itemCode: "SV-MAS-01",  description: "Brick Masonry (Ext. Walls)",        category: "MASONRY",    unit: "cum",  quantity: 800,  rate: 2200, estimatedAmount: 1760000,  createdBy: 1, createdByName: "Rajesh Kumar", createdAt: "2026-01-20T00:00:00Z" },
  { id: 5, projectId: 1, itemCode: "SV-MAS-02",  description: "Brick Masonry (Int. Partition)",    category: "MASONRY",    unit: "cum",  quantity: 420,  rate: 2000, estimatedAmount: 840000,   createdBy: 1, createdByName: "Rajesh Kumar", createdAt: "2026-01-20T00:00:00Z" },
  { id: 6, projectId: 1, itemCode: "SV-PLS-01",  description: "Internal Cement Plaster (12mm)",   category: "PLASTER",    unit: "sqm",  quantity: 1800, rate: 180,  estimatedAmount: 324000,   createdBy: 1, createdByName: "Rajesh Kumar", createdAt: "2026-01-20T00:00:00Z" },
  { id: 7, projectId: 1, itemCode: "SV-PLS-02",  description: "External Waterproof Plaster",       category: "PLASTER",    unit: "sqm",  quantity: 950,  rate: 220,  estimatedAmount: 209000,   createdBy: 1, createdByName: "Rajesh Kumar", createdAt: "2026-01-20T00:00:00Z" },
  { id: 8, projectId: 1, itemCode: "SV-FLR-01",  description: "Vitrified Tile Flooring",           category: "FLOORING",   unit: "sqm",  quantity: 320,  rate: 850,  estimatedAmount: 272000,   createdBy: 1, createdByName: "Rajesh Kumar", createdAt: "2026-01-20T00:00:00Z" },
  { id: 9, projectId: 1, itemCode: "SV-ELC-01",  description: "Electrical Wiring & Conduit",       category: "ELECTRICAL", unit: "rmt",  quantity: 1200, rate: 280,  estimatedAmount: 336000,   createdBy: 1, createdByName: "Rajesh Kumar", createdAt: "2026-01-20T00:00:00Z" },
  { id: 10, projectId: 1, itemCode: "SV-PLB-01", description: "CPVC Water Supply Piping",          category: "PLUMBING",   unit: "rmt",  quantity: 450,  rate: 320,  estimatedAmount: 144000,   createdBy: 1, createdByName: "Rajesh Kumar", createdAt: "2026-01-20T00:00:00Z" },
  { id: 11, projectId: 1, itemCode: "SV-PNT-01", description: "Interior Emulsion Paint (2 coats)", category: "PAINTING",   unit: "sqm",  quantity: 1800, rate: 95,   estimatedAmount: 171000,   createdBy: 1, createdByName: "Rajesh Kumar", createdAt: "2026-01-20T00:00:00Z" },
  { id: 12, projectId: 1, itemCode: "SV-FIN-01", description: "Doors, Windows & Hardware",         category: "FINISHING",  unit: "nos",  quantity: 18,   rate: 12000, estimatedAmount: 216000,  createdBy: 1, createdByName: "Rajesh Kumar", createdAt: "2026-01-20T00:00:00Z" },

  // Project 2 — Tech Park Phase 2 (area: 8000 sqft, 4 floors, Commercial)
  { id: 13, projectId: 2, itemCode: "TP-STR-01", description: "RCC Frame Structure (M30)",         category: "STRUCTURAL", unit: "cum",  quantity: 1200, rate: 5200, estimatedAmount: 6240000,  createdBy: 3, createdByName: "Vikram Singh", createdAt: "2025-09-05T00:00:00Z" },
  { id: 14, projectId: 2, itemCode: "TP-MAS-01", description: "AAC Block Masonry",                 category: "MASONRY",    unit: "cum",  quantity: 950,  rate: 2800, estimatedAmount: 2660000,  createdBy: 3, createdByName: "Vikram Singh", createdAt: "2025-09-05T00:00:00Z" },
  { id: 15, projectId: 2, itemCode: "TP-ELC-01", description: "HV/LV Electrical Conduit & Wiring", category: "ELECTRICAL", unit: "rmt",  quantity: 2000, rate: 800,  estimatedAmount: 1600000,  createdBy: 3, createdByName: "Vikram Singh", createdAt: "2025-09-05T00:00:00Z" },
  { id: 16, projectId: 2, itemCode: "TP-PLB-01", description: "SWR Drainage & Plumbing",           category: "PLUMBING",   unit: "rmt",  quantity: 800,  rate: 420,  estimatedAmount: 336000,   createdBy: 3, createdByName: "Vikram Singh", createdAt: "2025-09-05T00:00:00Z" },
  { id: 17, projectId: 2, itemCode: "TP-FLR-01", description: "Vitrified Tile (Commercial Grade)", category: "FLOORING",   unit: "sqm",  quantity: 900,  rate: 1100, estimatedAmount: 990000,   createdBy: 3, createdByName: "Vikram Singh", createdAt: "2025-09-05T00:00:00Z" },
  { id: 18, projectId: 2, itemCode: "TP-FIN-01", description: "False Ceiling (Grid + Tiles)",      category: "FINISHING",  unit: "sqm",  quantity: 700,  rate: 650,  estimatedAmount: 455000,   createdBy: 3, createdByName: "Vikram Singh", createdAt: "2025-09-05T00:00:00Z" },
];

/* DEMO DATA — saved AI estimates per project */
const projectCostSettings = [
  {
    projectId: 1,
    estimatedCost: 3212951,
    estimatedCostBreakdown: {
      Materials:  1124833,
      Labor:       899626,
      Foundation:  321295,
      Overhead:    257036,
      Permits:     160648,
      Finishing:   449513,
    },
    confidence: 0.82,
    aiInputs: { area: 2500, material_quality: 3, location_tier: 1, floors: 2, structure_type: "residential_low_rise" },
    savedBy: 1,
    savedByName: "Rajesh Kumar",
    savedAt: "2026-01-22T10:00:00Z",
  },
  {
    projectId: 2,
    estimatedCost: 9840000,
    estimatedCostBreakdown: {
      Materials:  3444000,
      Labor:      2755200,
      Foundation:  984000,
      Overhead:    787200,
      Permits:     492000,
      Finishing:  1377600,
    },
    confidence: 0.91,
    aiInputs: { area: 8000, material_quality: 3, location_tier: 2, floors: 4, structure_type: "commercial" },
    savedBy: 3,
    savedByName: "Vikram Singh",
    savedAt: "2025-09-08T09:00:00Z",
  },
];

// ══════════════════════════════════════════════════════════════════════════
// Phase 4 — Direct Cost Management — In-Memory Store
// ══════════════════════════════════════════════════════════════════════════

/* DEMO DATA — Project direct expenses (Materials, Equipment, Transport, Overhead, Other) */
const directCosts = [
  // Project 1 — Sunrise Villa
  {
    id: 1,
    projectId: 1,
    date: "2026-06-15",
    category: "EQUIPMENT",
    description: "JCB Excavator Hire (Foundation Work)",
    vendor: "Apex Earthmovers",
    invoiceNumber: "INV-2026-042",
    quantity: 3,
    unit: "days",
    rate: 8500,
    amount: 25500,
    paymentStatus: "PAID",
    notes: "Excavation for footings and underground water tank",
    createdBy: 1,
    createdByName: "Rajesh Kumar",
    createdAt: "2026-06-15T10:00:00Z",
    updatedBy: null,
    updatedByName: null,
    updatedAt: null,
  },
  {
    id: 2,
    projectId: 1,
    date: "2026-07-10",
    category: "MATERIAL",
    description: "Ultratech OPC 53 Grade Cement",
    vendor: "Ultratech Cement Depot",
    invoiceNumber: "INV-2026-089",
    quantity: 100,
    unit: "bags",
    rate: 415,
    amount: 41500,
    paymentStatus: "PAID",
    notes: "Direct procurement for slab casting batch 1",
    createdBy: 1,
    createdByName: "Rajesh Kumar",
    createdAt: "2026-07-10T11:00:00Z",
    updatedBy: null,
    updatedByName: null,
    updatedAt: null,
  },
  {
    id: 3,
    projectId: 1,
    date: "2026-07-22",
    category: "TRANSPORTATION",
    description: "Aggregates Delivery & Freight",
    vendor: "City Logistics",
    invoiceNumber: "INV-2026-104",
    quantity: 4,
    unit: "trips",
    rate: 3200,
    amount: 12800,
    paymentStatus: "PARTIALLY_PAID",
    notes: "20mm & 10mm crushed aggregate site delivery",
    createdBy: 1,
    createdByName: "Rajesh Kumar",
    createdAt: "2026-07-22T14:00:00Z",
    updatedBy: null,
    updatedByName: null,
    updatedAt: null,
  },
  {
    id: 4,
    projectId: 1,
    date: "2026-08-05",
    category: "SITE_OVERHEAD",
    description: "Temporary Electrical Connection & Water Supply",
    vendor: "MSEB / Local Utility",
    invoiceNumber: "INV-2026-118",
    quantity: 1,
    unit: "LS",
    rate: 18500,
    amount: 18500,
    paymentStatus: "UNPAID",
    notes: "Monthly temporary construction supply and site water tankering",
    createdBy: 1,
    createdByName: "Rajesh Kumar",
    createdAt: "2026-08-05T09:00:00Z",
    updatedBy: null,
    updatedByName: null,
    updatedAt: null,
  },
  {
    id: 5,
    projectId: 1,
    date: "2026-08-12",
    category: "OTHER",
    description: "Site Safety Gear (Helmets, Safety Boots, Harnesses)",
    vendor: "SafetyFirst Supplies",
    invoiceNumber: "INV-2026-135",
    quantity: 25,
    unit: "sets",
    rate: 950,
    amount: 23750,
    paymentStatus: "PAID",
    notes: "Mandatory PPE replenishment for full site team",
    createdBy: 1,
    createdByName: "Rajesh Kumar",
    createdAt: "2026-08-12T16:00:00Z",
    updatedBy: null,
    updatedByName: null,
    updatedAt: null,
  },

  // Project 2 — Tech Park Phase 2
  {
    id: 6,
    projectId: 2,
    date: "2026-07-05",
    category: "MATERIAL",
    description: "Tata Tiscon TMT Fe500D Rebar 12mm",
    vendor: "Tata Tiscon Steel Store",
    invoiceNumber: "INV-TP-012",
    quantity: 5,
    unit: "tons",
    rate: 68000,
    amount: 340000,
    paymentStatus: "PAID",
    notes: "3rd floor beam rebar procurement",
    createdBy: 3,
    createdByName: "Vikram Singh",
    createdAt: "2026-07-05T09:00:00Z",
    updatedBy: null,
    updatedByName: null,
    updatedAt: null,
  },
  {
    id: 7,
    projectId: 2,
    date: "2026-07-28",
    category: "EQUIPMENT",
    description: "Mobile Tower Crane Hire",
    vendor: "HeavyLifting Corp",
    invoiceNumber: "INV-TP-028",
    quantity: 1,
    unit: "month",
    rate: 120000,
    amount: 120000,
    paymentStatus: "UNPAID",
    notes: "Heavy precast girder placement",
    createdBy: 3,
    createdByName: "Vikram Singh",
    createdAt: "2026-07-28T10:00:00Z",
    updatedBy: null,
    updatedByName: null,
    updatedAt: null,
  },
];

module.exports = {
  users,
  addUser,
  findUserByEmail,
  UniqueConstraintError,
  agents,
  projects,
  bookings,
  reviews,
  services,
  monthlyData,
  suppliers,
  milestones,
  dailyLogs,
  // RA Bill module
  raBills,
  raBillItems,
  // Muster Roll module
  workers,
  musterRollEntries,
  // Phase 3 — BOQ + Cost Control
  boqItems,
  projectCostSettings,
  // Phase 4 — Direct Costs
  directCosts,
};
