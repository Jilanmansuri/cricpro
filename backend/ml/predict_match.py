"""
CricPro Match Predictor Inference CLI (scikit-learn).

Loads persisted joblib artifacts trained on real MongoDB historical matches
and outputs calibrated win probabilities, score range, factor explanations,
and confidence metrics. Refuses to fabricate predictions when model is untrained
or historical sample size is below threshold.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from typing import Any, Dict, List

import joblib
import numpy as np

from train_predictor import FEATURE_KEYS, FEATURE_LABELS, get_artifacts_dir


def predict_single(payload: Dict[str, Any]) -> Dict[str, Any]:
    artifacts_dir = get_artifacts_dir()
    meta_path = os.path.join(artifacts_dir, "model_metadata.json")
    bundle_path = os.path.join(artifacts_dir, "model_bundle.joblib")

    metadata: Dict[str, Any] = {}
    if os.path.exists(meta_path):
        with open(meta_path, "r", encoding="utf-8") as fh:
            metadata = json.load(fh)

    if not metadata.get("sufficientData") or not os.path.exists(bundle_path):
        return {
            "isPrediction": True,
            "sufficientData": False,
            "reason": metadata.get(
                "reason",
                "Prediction model has not yet met minimum verified historical match requirements.",
            ),
            "modelEvaluation": metadata or None,
        }

    bundle = joblib.load(bundle_path)
    clf = bundle["clf"]
    score_reg = bundle.get("scoreReg")
    score_mae = float(bundle.get("scoreMae") or 20.0)

    features_dict: Dict[str, Any] = payload.get("features") or {}
    x_vec = np.array([[float(features_dict.get(k, 0.0) or 0.0) for k in FEATURE_KEYS]], dtype=np.float64)

    probs = clf.predict_proba(x_vec)[0]
    classes = list(clf.named_steps["clf"].classes_)
    prob_a = float(probs[classes.index(1)]) if 1 in classes else 0.5
    # Avoid extreme 0%/100% overconfidence from linear separation
    prob_a_clamped = float(np.clip(prob_a, 0.04, 0.96))
    prob_b_clamped = 1.0 - prob_a_clamped

    # Factor breakdown using standardized feature * logistic weight
    scaler = clf.named_steps["scaler"]
    x_scaled = scaler.transform(x_vec)[0]
    coefs = clf.named_steps["clf"].coef_[0]

    contributions: List[Dict[str, Any]] = []
    for idx, key in enumerate(FEATURE_KEYS):
        contrib = float(x_scaled[idx] * coefs[idx])
        contributions.append({
            "factorKey": key,
            "factorLabel": FEATURE_LABELS.get(key, key),
            "rawDiff": round(float(x_vec[0, idx]), 3),
            "impactScore": round(contrib, 4),
            "favors": "Team A" if contrib > 0.02 else ("Team B" if contrib < -0.02 else "Neutral"),
        })

    contributions.sort(key=lambda c: abs(c["impactScore"]), reverse=True)

    # Expected first-innings score range
    overs = float(features_dict.get("formatOvers") or 20.0)
    fallback_par = overs * 8.0
    if score_reg is not None:
        pred_mid = float(score_reg.predict(x_vec)[0])
        pred_mid = float(np.clip(pred_mid, max(40.0, overs * 3.5), max(120.0, overs * 14.0)))
    else:
        pred_mid = float(features_dict.get("venueAvgFirstInnings") or fallback_par)

    low_score = int(max(30, round(pred_mid - score_mae)))
    high_score = int(round(pred_mid + score_mae))

    # Confidence calculation grounded in CV accuracy, sample count, H2H completeness, and separation
    metrics = metadata.get("metrics") or {}
    cv_acc = float(metrics.get("accuracy") or 0.55)
    sample_count = int(metadata.get("sampleCount") or 0)
    margin = abs(prob_a_clamped - 0.5) * 2.0  # 0 to 1
    completeness = float(payload.get("featureCompleteness") or 0.7)
    sample_factor = min(1.0, sample_count / 60.0)

    confidence_raw = (0.45 * cv_acc + 0.25 * completeness + 0.15 * sample_factor + 0.15 * margin) * 100.0
    confidence_score = round(float(np.clip(confidence_raw, 25.0, 92.0)), 1)

    if confidence_score >= 72:
        confidence_tier = "High"
    elif confidence_score >= 54:
        confidence_tier = "Moderate"
    else:
        confidence_tier = "Low"

    return {
        "isPrediction": True,
        "sufficientData": True,
        "teamAWinProbability": round(prob_a_clamped * 100.0, 1),
        "teamBWinProbability": round(prob_b_clamped * 100.0, 1),
        "expectedScoreRange": {
            "low": low_score,
            "expected": int(round(pred_mid)),
            "high": high_score,
            "maeMargin": round(score_mae, 1),
        },
        "confidence": {
            "score": confidence_score,
            "tier": confidence_tier,
        },
        "importantFactors": contributions[:6],
        "modelEvaluation": metadata,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Run CricPro scikit-learn match prediction.")
    parser.add_argument("--input", type=str, help="Path to JSON prediction payload; defaults to stdin.")
    args = parser.parse_args()

    if args.input:
        with open(args.input, "r", encoding="utf-8") as fh:
            payload = json.load(fh)
    else:
        raw = sys.stdin.read()
        payload = json.loads(raw) if raw.strip() else {}

    result = predict_single(payload)
    print(json.dumps(result))


if __name__ == "__main__":
    main()
