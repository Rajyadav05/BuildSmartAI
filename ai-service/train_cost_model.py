"""
train_cost_model.py — trains and evaluates the construction cost ML model.

This REPLACES the old in-memory train_models() cost model in main.py, which
was fit on data generated from an arbitrary formula (1200 * area * ...).

This version trains on cost_training_data.csv, which was generated from the
rate-grounded BOQ engine (see generate_cost_dataset.py) — so every training
row traces back to real Mumbai-region material rates and standard
civil-engineering thumb rules.

Run order:
    python generate_cost_dataset.py   # creates cost_training_data.csv
    python train_cost_model.py        # trains + saves cost_model.pkl

Output: cost_model.pkl (a full sklearn Pipeline incl. one-hot encoding for
structure_type, so main.py can call .predict() directly on a DataFrame).
"""

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_absolute_percentage_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

DATA_PATH = "cost_training_data.csv"
MODEL_OUTPUT_PATH = "cost_model.pkl"
RANDOM_STATE = 42

NUMERIC_FEATURES = ["area_sqft", "floors", "material_quality", "location_tier"]
CATEGORICAL_FEATURES = ["structure_type"]
TARGET = "total_cost"


def main():
    df = pd.read_csv(DATA_PATH)

    X = df[NUMERIC_FEATURES + CATEGORICAL_FEATURES]
    y = df[TARGET]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=RANDOM_STATE
    )

    preprocessor = ColumnTransformer(
        transformers=[
            ("cat", OneHotEncoder(handle_unknown="ignore"), CATEGORICAL_FEATURES),
        ],
        remainder="passthrough",  # numeric features pass through unchanged
    )

    model = RandomForestRegressor(
        n_estimators=300,
        max_depth=14,
        min_samples_leaf=3,
        random_state=RANDOM_STATE,
        n_jobs=-1,
    )

    pipeline = Pipeline(steps=[
        ("preprocessor", preprocessor),
        ("regressor", model),
    ])

    pipeline.fit(X_train, y_train)

    preds = pipeline.predict(X_test)
    mae = mean_absolute_error(y_test, preds)
    mape = mean_absolute_percentage_error(y_test, preds)
    r2 = r2_score(y_test, preds)

    print("=" * 60)
    print("Cost Model Evaluation (held-out 20% test set)")
    print("=" * 60)
    print(f"MAE:  Rs {mae:,.0f}")
    print(f"MAPE: {mape * 100:.2f}%")
    print(f"R2:   {r2:.4f}")
    print("=" * 60)

    # Feature importance (numeric features + one-hot structure_type columns)
    ohe_names = pipeline.named_steps["preprocessor"].named_transformers_["cat"].get_feature_names_out(CATEGORICAL_FEATURES)
    all_feature_names = list(ohe_names) + NUMERIC_FEATURES
    importances = pipeline.named_steps["regressor"].feature_importances_
    fi = sorted(zip(all_feature_names, importances), key=lambda x: -x[1])
    print("\nFeature importances:")
    for name, imp in fi:
        print(f"  {name:35s} {imp:.4f}")

    joblib.dump(pipeline, MODEL_OUTPUT_PATH)
    print(f"\n[OK] Model saved -> {MODEL_OUTPUT_PATH}")


if __name__ == "__main__":
    main()
