"""
rates.py — Indian construction material & labor rate tables.

Grounded in real market data (Mumbai/Maharashtra region, ~July-Aug 2026):
  - Cement (PPC/OPC 53, 50kg bag): Mumbai retail ~Rs 400-460/bag
  - TMT steel (Fe500/Fe500D): Mumbai retail ~Rs 55-65/kg
  - Thumb rules: 3.5-4.5 kg steel/sqft (residential), 5-7 kg/sqft (commercial G+4+),
    0.35-0.5 cement bags/sqft depending on structure

⚠️ IMPORTANT FOR YOUR REPORT: these are indicative rates for a demo/prototype,
sourced from public market-rate aggregators, not a live rate feed. State this
explicitly in your defense — it's honest and it's still a massive upgrade over
an invented formula. In a real product, this table would be replaced by:
  1. CPWD / Maharashtra PWD DSR published rate schedules (official, free, PDF/site)
  2. A manually-updated weekly rate entry screen for the builder's own city
  3. (Later) a scraped/vendor-fed live rate API

Update RATE_LAST_UPDATED and the tables below whenever you refresh from source.
"""

RATE_LAST_UPDATED = "2026-08-14"

# ── Location tiers ─────────────────────────────────────────────────────────
# 1 = Metro (Mumbai, Delhi NCR, Bengaluru) - higher material + labor cost
# 2 = Urban / Tier-2 (Pune, Nagpur, Nashik)
# 3 = Rural / Tier-3
LOCATION_TIER_MULT = {
    1: 1.15,   # metro premium (freight, logistics, labor demand)
    2: 1.00,   # baseline
    3: 0.85,   # rural discount (lower labor cost, but higher freight on steel)
}

# ── Base material unit rates (INR), baseline = location tier 2, standard quality ──
BASE_RATES = {
    "cement_per_bag": 415,          # 50kg PPC bag, mid-market
    "steel_per_kg": 58,             # TMT Fe500D, mid-market
    "sand_per_brass": 6500,         # 1 brass = 100 cu.ft, river/M-sand blended
    "aggregate_per_brass": 5200,
    "bricks_per_1000": 7800,        # red clay bricks
    "aac_blocks_per_cum": 3400,     # alternative to bricks, common in Mumbai
    "labor_mason_per_day": 900,
    "labor_helper_per_day": 550,
    "labor_skilled_electrician_per_day": 1000,
    "labor_skilled_plumber_per_day": 950,
    "tiles_per_sqft": 65,           # vitrified, standard
    "paint_per_sqft": 22,
    "plumbing_per_sqft": 85,
    "electrical_per_sqft": 110,
}

# ── Material quality multipliers ────────────────────────────────────────────
# 1=Basic 2=Standard 3=Premium 4=Luxury 5=Ultra-Luxury
MATERIAL_QUALITY_MULT = {
    1: 0.70,
    2: 1.00,
    3: 1.35,
    4: 1.80,
    5: 2.50,
}

# ── Structure type thumb-rule factors ───────────────────────────────────────
# steel_kg_per_sqft, cement_bags_per_sqft, complexity_factor (affects labor days)
STRUCTURE_THUMB_RULES = {
    "residential_low_rise": {"steel_kg_per_sqft": 4.0, "cement_bags_per_sqft": 0.40, "complexity": 1.0},
    "residential_high_rise": {"steel_kg_per_sqft": 5.5, "cement_bags_per_sqft": 0.48, "complexity": 1.3},
    "commercial": {"steel_kg_per_sqft": 6.5, "cement_bags_per_sqft": 0.55, "complexity": 1.4},
    "industrial": {"steel_kg_per_sqft": 8.5, "cement_bags_per_sqft": 0.50, "complexity": 1.2},
}

# ── Cost category shares used to distribute "finishing" style costs ────────
# (tiles/paint/plumbing/electrical/overhead/permits are handled directly per-sqft
#  via BASE_RATES so this dict is only for the small residual soft-cost items)
OVERHEAD_PCT_OF_HARD_COST = 0.08          # site setup, supervision, misc
PERMITS_FLAT_PCT_OF_TOTAL = 0.02          # municipal approvals, NOCs (rough)
CONTRACTOR_MARGIN_PCT = 0.10              # contractor's margin on top of hard costs
