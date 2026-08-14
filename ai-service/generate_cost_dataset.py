"""
generate_cost_dataset.py — generates a training dataset for the cost ML model.

Why generate instead of scrape/download: there is no public dataset of real
Indian construction *project costs* (as opposed to real-estate resale prices).
So we generate synthetic rows by sampling realistic project specs and running
them through the rate-grounded BOQ engine (boq_engine.py), then adding
realistic market noise (rate fluctuation, site-specific variance, wastage).

This makes the training data DEFENSIBLE: every row traces back to real
Mumbai-region material rates and standard civil-engineering thumb rules,
not an arbitrary formula.

Output: cost_training_data.csv with columns:
  area_sqft, floors, material_quality, location_tier, structure_type,
  total_built_up_sqft, total_cost, cost_per_sqft
"""

import numpy as np
import pandas as pd
from boq_engine import estimate_boq
from rates import STRUCTURE_THUMB_RULES

RANDOM_STATE = 42
N_SAMPLES = 6000

STRUCTURE_TYPES = list(STRUCTURE_THUMB_RULES.keys())


def generate_dataset(n=N_SAMPLES, seed=RANDOM_STATE):
    rng = np.random.default_rng(seed)
    rows = []

    for _ in range(n):
        area = rng.uniform(400, 12000)             # sqft per floor
        floors = rng.integers(1, 8)                 # 1-7 floors
        material_quality = rng.integers(1, 6)        # 1-5
        location_tier = rng.integers(1, 4)            # 1-3
        structure_type = rng.choice(STRUCTURE_TYPES)

        result = estimate_boq(
            area_sqft=area,
            floors=int(floors),
            material_quality=int(material_quality),
            location_tier=int(location_tier),
            structure_type=structure_type,
        )

        base_cost = result["total_cost"]

        # ── Realistic market noise ──
        # 1) Rate-day fluctuation: cement/steel prices vary day to day (~+/-6%)
        rate_noise = rng.normal(loc=1.0, scale=0.06)
        # 2) Site-specific variance: soil condition, access, wastage (~+/-8%)
        site_noise = rng.normal(loc=1.0, scale=0.08)
        # 3) Small chance of a "difficult site" outlier (rocky soil, poor access, etc.)
        outlier_mult = 1.0
        if rng.random() < 0.05:
            outlier_mult = rng.uniform(1.15, 1.35)

        noisy_cost = base_cost * rate_noise * site_noise * outlier_mult
        noisy_cost = max(noisy_cost, 100_000)

        rows.append({
            "area_sqft": round(area, 1),
            "floors": int(floors),
            "material_quality": int(material_quality),
            "location_tier": int(location_tier),
            "structure_type": structure_type,
            "total_built_up_sqft": result["inputs"]["total_built_up_sqft"],
            "total_cost": round(noisy_cost, 0),
            "cost_per_sqft": round(noisy_cost / result["inputs"]["total_built_up_sqft"], 1),
        })

    return pd.DataFrame(rows)


if __name__ == "__main__":
    df = generate_dataset()
    df.to_csv("cost_training_data.csv", index=False)
    print(f"[OK] Generated {len(df)} rows -> cost_training_data.csv")
    print(df.describe(include="all"))
