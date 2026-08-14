"""
boq_engine.py — deterministic, explainable BOQ (Bill of Quantities) cost estimator.

This is the "show the math" layer: given project specs, it computes real
material quantities (bags of cement, kg of steel, etc.) using standard
civil-engineering thumb rules, prices them using rates.py, and returns a
full line-item breakdown.

This function is used TWICE in the final system:
  1. Directly, as a transparent calculator (no ML needed) — builders can
     see exactly why a number is what it is.
  2. As the generator for synthetic training data (see generate_cost_dataset.py),
     so the ML model that predicts a "market-calibrated" cost is trained on
     numbers that are grounded in real rates, not an arbitrary formula.
"""

from rates import (
    BASE_RATES,
    MATERIAL_QUALITY_MULT,
    LOCATION_TIER_MULT,
    STRUCTURE_THUMB_RULES,
    OVERHEAD_PCT_OF_HARD_COST,
    PERMITS_FLAT_PCT_OF_TOTAL,
    CONTRACTOR_MARGIN_PCT,
)


def estimate_boq(area_sqft: float, floors: int, material_quality: int,
                  location_tier: int, structure_type: str = "residential_low_rise"):
    """
    Returns a dict with quantities, a full cost breakdown, and total_cost.

    area_sqft: built-up area in sq. ft (per floor; total built-up = area * floors)
    floors: number of floors
    material_quality: 1-5 (Basic..Ultra-Luxury)
    location_tier: 1-3 (Metro/Urban/Rural)
    structure_type: one of STRUCTURE_THUMB_RULES keys
    """
    if structure_type not in STRUCTURE_THUMB_RULES:
        structure_type = "residential_low_rise"

    rules = STRUCTURE_THUMB_RULES[structure_type]
    qmult = MATERIAL_QUALITY_MULT.get(material_quality, 1.0)
    lmult = LOCATION_TIER_MULT.get(location_tier, 1.0)

    total_built_up = area_sqft * max(floors, 1)

    # ── Quantities (thumb-rule based) ──
    steel_kg = total_built_up * rules["steel_kg_per_sqft"]
    cement_bags = total_built_up * rules["cement_bags_per_sqft"]
    sand_brass = total_built_up * 0.012          # ~thumb rule: 0.012 brass/sqft
    aggregate_brass = total_built_up * 0.010
    bricks = total_built_up * 8.0                # ~8 bricks/sqft for walling (varies by AAC use)

    # ── Material costs (rate x quantity x quality x location) ──
    steel_cost = steel_kg * BASE_RATES["steel_per_kg"] * lmult
    cement_cost = cement_bags * BASE_RATES["cement_per_bag"] * lmult
    sand_cost = sand_brass * BASE_RATES["sand_per_brass"] * lmult
    aggregate_cost = aggregate_brass * BASE_RATES["aggregate_per_brass"] * lmult
    brick_cost = (bricks / 1000) * BASE_RATES["bricks_per_1000"] * lmult

    structural_material_cost = steel_cost + cement_cost + sand_cost + aggregate_cost + brick_cost

    # ── Finishing costs (quality-sensitive, per sqft of total built-up) ──
    tiles_cost = total_built_up * BASE_RATES["tiles_per_sqft"] * qmult
    paint_cost = total_built_up * BASE_RATES["paint_per_sqft"] * qmult
    plumbing_cost = total_built_up * BASE_RATES["plumbing_per_sqft"] * qmult
    electrical_cost = total_built_up * BASE_RATES["electrical_per_sqft"] * qmult
    finishing_cost = tiles_cost + paint_cost + plumbing_cost + electrical_cost

    # ── Labor (mason/helper days scale with built-up area & complexity) ──
    mason_days = (total_built_up / 100) * 6 * rules["complexity"]
    helper_days = mason_days * 1.5
    labor_cost = (mason_days * BASE_RATES["labor_mason_per_day"] +
                  helper_days * BASE_RATES["labor_helper_per_day"]) * lmult

    hard_cost = (structural_material_cost + finishing_cost + labor_cost) * qmult

    overhead_cost = hard_cost * OVERHEAD_PCT_OF_HARD_COST
    contractor_margin = hard_cost * CONTRACTOR_MARGIN_PCT

    subtotal = hard_cost + overhead_cost + contractor_margin
    permits_cost = subtotal * PERMITS_FLAT_PCT_OF_TOTAL

    total_cost = subtotal + permits_cost

    return {
        "inputs": {
            "area_sqft_per_floor": area_sqft,
            "floors": floors,
            "total_built_up_sqft": total_built_up,
            "material_quality": material_quality,
            "location_tier": location_tier,
            "structure_type": structure_type,
        },
        "quantities": {
            "steel_kg": round(steel_kg, 1),
            "cement_bags": round(cement_bags, 1),
            "sand_brass": round(sand_brass, 2),
            "aggregate_brass": round(aggregate_brass, 2),
            "bricks": round(bricks),
            "mason_days": round(mason_days, 1),
            "helper_days": round(helper_days, 1),
        },
        "breakdown": {
            "Structural Materials (steel+cement+sand+aggregate+bricks)": round(structural_material_cost * qmult, 0),
            "Finishing (tiles/paint/plumbing/electrical)": round(finishing_cost, 0),
            "Labor": round(labor_cost * qmult, 0),
            "Overhead": round(overhead_cost, 0),
            "Contractor Margin": round(contractor_margin, 0),
            "Permits & Approvals": round(permits_cost, 0),
        },
        "total_cost": round(total_cost, 0),
        "cost_per_sqft": round(total_cost / total_built_up, 0) if total_built_up else 0,
    }


if __name__ == "__main__":
    # quick sanity check
    import json
    result = estimate_boq(area_sqft=1000, floors=2, material_quality=3,
                           location_tier=1, structure_type="residential_low_rise")
    print(json.dumps(result, indent=2))
