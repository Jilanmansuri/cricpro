"""
CricPro Match Outcome & Score Prediction Trainer (scikit-learn).

Trains a calibrated logistic win-probability classifier and ridge expected-score
regressor strictly from historical MongoDB match features supplied by Node.js.
Never fabricates synthetic historical matches; enforces a minimum sample threshold.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import datetime, timezone
from typing import Any, Dict, List

import joblib
import numpy as np
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.metrics import accuracy_score, brier_score_loss, log_loss, mean_absolute_error, roc_auc_score
from sklearn.model_selection import KFold, StratifiedKFold, cross_val_predict
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

FEATURE_KEYS: List[str] = [
    "winRateDiff",
    "avgRunsForDiff",
    "avgRunsAgainstDiff",
    "xiBattingDiff",
    "xiBowlingDiff",
    "h2hWinRateDiff",
    "venueChaseBias",
    "venueAvgFirstInnings",
    "tossAdvantage",
    "pitchBattingBias",
    "formatOvers",
]

FEATURE_LABELS: Dict[str, str] = {
    "winRateDiff": "Recent Team Win-Rate Form Differential",
    "avgRunsForDiff": "Average Scoring Output Differential",
    "avgRunsAgainstDiff": "Bowling Containment Differential",
    "xiBattingDiff": "Squad Batting Strength Differential",
    "xiBowlingDiff": "Squad Bowling Strength Differential",
    "h2hWinRateDiff": "Head-to-Head Edge",
    "venueChaseBias": "Venue Batting First vs Chasing Trend",
    "venueAvgFirstInnings": "Venue Par Score Context",
    "tossAdvantage": "Toss Winner Advantage",
    "pitchBattingBias": "Pitch Condition Factor",
    "formatOvers": "Match Overs Format",
}

DEFAULT_MIN_SAMPLES = 15


def get_artifacts_dir() -> str:
    env_dir = os.environ.get("CRICPRO_ML_ARTIFACTS_DIR")
    if env_dir:
        os.makedirs(env_dir, exist_ok=True)
        return env_dir
    base_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "artifacts")
    os.makedirs(base_dir, exist_ok=True)
    return base_dir


def extract_feature_vector(row: Dict[str, Any]) -> List[float]:
    return [float(row.get(k, 0.0) or 0.0) for k in FEATURE_KEYS]


def train_and_evaluate(payload: Dict[str, Any]) -> Dict[str, Any]:
    records: List[Dict[str, Any]] = payload.get("records") or []
    min_samples = int(payload.get("minSamples") or DEFAULT_MIN_SAMPLES)
    artifacts_dir = get_artifacts_dir()
    meta_path = os.path.join(artifacts_dir, "model_metadata.json")
    bundle_path = os.path.join(artifacts_dir, "model_bundle.joblib")

    sample_count = len(records)
    if sample_count < min_samples:
        metadata = {
            "trained": False,
            "sufficientData": False,
            "sampleCount": sample_count,
            "minRequiredSamples": min_samples,
            "reason": (
                f"Insufficient verified historical matches ({sample_count}/{min_samples}) "
                "to train a reliable scikit-learn prediction model without misleading results."
            ),
            "trainedAt": datetime.now(timezone.utc).isoformat(),
            "algorithm": "LogisticRegression + Ridge (scikit-learn)",
        }
        with open(meta_path, "w", encoding="utf-8") as fh:
            json.dump(metadata, fh, indent=2)
        return metadata

    X = np.array([extract_feature_vector(r) for r in records], dtype=np.float64)
    y_win = np.array([int(r.get("teamAWon", 0)) for r in records], dtype=np.int32)
    y_score = np.array([float(r.get("firstInningsRuns", 0.0) or 0.0) for r in records], dtype=np.float64)

    unique_classes, class_counts = np.unique(y_win, return_counts=True)
    if len(unique_classes) < 2 or int(np.min(class_counts)) < 2:
        metadata = {
            "trained": False,
            "sufficientData": False,
            "sampleCount": sample_count,
            "minRequiredSamples": min_samples,
            "reason": (
                "Historical matches lack class balance across outcomes; "
                "at least 2 wins and 2 losses are required for cross-validated ML training."
            ),
            "trainedAt": datetime.now(timezone.utc).isoformat(),
            "algorithm": "LogisticRegression + Ridge (scikit-learn)",
        }
        with open(meta_path, "w", encoding="utf-8") as fh:
            json.dump(metadata, fh, indent=2)
        return metadata

    clf_pipeline = Pipeline([
        ("scaler", StandardScaler()),
        ("clf", LogisticRegression(C=0.6, max_iter=1000, random_state=42)),
    ])

    n_splits = max(2, min(5, int(np.min(class_counts))))
    skf = StratifiedKFold(n_splits=n_splits, shuffle=True, random_state=42)
    oof_probs = cross_val_predict(clf_pipeline, X, y_win, cv=skf, method="predict_proba")[:, 1]
    oof_preds = (oof_probs >= 0.5).astype(int)

    cv_accuracy = float(accuracy_score(y_win, oof_preds))
    cv_brier = float(brier_score_loss(y_win, oof_probs))
    cv_log_loss = float(log_loss(y_win, oof_probs, labels=[0, 1]))
    try:
        cv_roc_auc = float(roc_auc_score(y_win, oof_probs))
    except ValueError:
        cv_roc_auc = 0.5

    clf_pipeline.fit(X, y_win)

    # Train expected 1st-innings score regressor on valid non-zero scores
    valid_score_mask = y_score > 0
    score_pipeline = None
    score_mae = 22.0
    if int(np.sum(valid_score_mask)) >= max(6, min_samples // 2):
        X_score = X[valid_score_mask]
        y_score_valid = y_score[valid_score_mask]
        reg_splits = max(2, min(5, len(y_score_valid)))
        kf = KFold(n_splits=reg_splits, shuffle=True, random_state=42)
        score_pipeline = Pipeline([
            ("scaler", StandardScaler()),
            ("reg", Ridge(alpha=3.0)),
        ])
        oof_score = cross_val_predict(score_pipeline, X_score, y_score_valid, cv=kf)
        score_mae = float(max(8.0, mean_absolute_error(y_score_valid, oof_score)))
        score_pipeline.fit(X_score, y_score_valid)

    bundle = {
        "featureKeys": FEATURE_KEYS,
        "featureLabels": FEATURE_LABELS,
        "clf": clf_pipeline,
        "scoreReg": score_pipeline,
        "scoreMae": score_mae,
    }
    joblib.dump(bundle, bundle_path)

    coefs = clf_pipeline.named_steps["clf"].coef_[0].tolist()
    feature_weights = [
        {
            "key": k,
            "label": FEATURE_LABELS[k],
            "coefficient": round(float(c), 4),
        }
        for k, c in zip(FEATURE_KEYS, coefs)
    ]

    metadata = {
        "trained": True,
        "sufficientData": True,
        "sampleCount": sample_count,
        "minRequiredSamples": min_samples,
        "cvFolds": n_splits,
        "algorithm": "LogisticRegression + Ridge (scikit-learn)",
        "metrics": {
            "accuracy": round(cv_accuracy, 4),
            "rocAuc": round(cv_roc_auc, 4),
            "brierScore": round(cv_brier, 4),
            "logLoss": round(cv_log_loss, 4),
            "scoreMae": round(score_mae, 2),
        },
        "featureWeights": feature_weights,
        "trainedAt": datetime.now(timezone.utc).isoformat(),
    }

    with open(meta_path, "w", encoding="utf-8") as fh:
        json.dump(metadata, fh, indent=2)

    return metadata


def main() -> None:
    parser = argparse.ArgumentParser(description="Train CricPro scikit-learn match predictor.")
    parser.add_argument("--input", type=str, help="Path to JSON training payload; defaults to stdin.")
    args = parser.parse_args()

    if args.input:
        with open(args.input, "r", encoding="utf-8") as fh:
            payload = json.load(fh)
    else:
        raw = sys.stdin.read()
        payload = json.loads(raw) if raw.strip() else {}

    result = train_and_evaluate(payload)
    print(json.dumps(result))


if __name__ == "__main__":
    main()
