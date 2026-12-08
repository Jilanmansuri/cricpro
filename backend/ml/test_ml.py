"""Unit tests for CricPro scikit-learn training & prediction modules."""

import os
import tempfile
import unittest

from predict_match import predict_single
from train_predictor import train_and_evaluate


class TestMatchPredictorML(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        os.environ["CRICPRO_ML_ARTIFACTS_DIR"] = self._tmp.name

    def tearDown(self) -> None:
        os.environ.pop("CRICPRO_ML_ARTIFACTS_DIR", None)
        self._tmp.cleanup()

    def test_insufficient_data_guard(self) -> None:
        records = [
            {"winRateDiff": 0.2, "teamAWon": 1, "firstInningsRuns": 175},
            {"winRateDiff": -0.2, "teamAWon": 0, "firstInningsRuns": 152},
        ]
        meta = train_and_evaluate({"records": records, "minSamples": 15})
        self.assertFalse(meta["sufficientData"])
        self.assertFalse(meta["trained"])

        pred = predict_single({"features": {"winRateDiff": 0.2}})
        self.assertFalse(pred["sufficientData"])
        self.assertTrue(pred["isPrediction"])

    def test_train_and_predict_with_valid_samples(self) -> None:
        records = []
        for idx in range(24):
            favored = 1 if idx % 2 == 0 else -1
            records.append({
                "winRateDiff": 0.35 * favored,
                "avgRunsForDiff": 18.0 * favored,
                "avgRunsAgainstDiff": 12.0 * favored,
                "xiBattingDiff": 80.0 * favored,
                "xiBowlingDiff": 60.0 * favored,
                "h2hWinRateDiff": 0.25 * favored,
                "venueChaseBias": 0.05,
                "venueAvgFirstInnings": 172.0 + (idx % 5) * 4,
                "tossAdvantage": favored,
                "pitchBattingBias": 0.0,
                "formatOvers": 20.0,
                "teamAWon": 1 if idx % 2 == 0 else 0,
                "firstInningsRuns": 182 if idx % 2 == 0 else 154,
            })

        meta = train_and_evaluate({"records": records, "minSamples": 15})
        self.assertTrue(meta["sufficientData"])
        self.assertTrue(meta["trained"])
        self.assertGreaterEqual(meta["metrics"]["accuracy"], 0.7)

        pred = predict_single({
            "features": {
                "winRateDiff": 0.35,
                "avgRunsForDiff": 20.0,
                "avgRunsAgainstDiff": 10.0,
                "xiBattingDiff": 85.0,
                "xiBowlingDiff": 55.0,
                "h2hWinRateDiff": 0.2,
                "venueChaseBias": 0.05,
                "venueAvgFirstInnings": 175.0,
                "tossAdvantage": 1.0,
                "pitchBattingBias": 0.0,
                "formatOvers": 20.0,
            },
            "featureCompleteness": 0.9,
        })
        self.assertTrue(pred["sufficientData"])
        self.assertGreater(pred["teamAWinProbability"], pred["teamBWinProbability"])
        self.assertAlmostEqual(pred["teamAWinProbability"] + pred["teamBWinProbability"], 100.0, places=1)
        self.assertIn("expectedScoreRange", pred)
        self.assertGreater(len(pred["importantFactors"]), 0)


if __name__ == "__main__":
    unittest.main()
