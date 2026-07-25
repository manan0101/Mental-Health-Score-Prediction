import importlib.util
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]

spec = importlib.util.spec_from_file_location("main", ROOT / "main.py")
main = importlib.util.module_from_spec(spec)
spec.loader.exec_module(main)


def test_predict_returns_prediction_for_valid_payload():
    payload = main.StudentData(
        age=22,
        gender="Male",
        country="India",
        acedemic_level="Graduate",
        most_used_platform="YouTube",
        purpose_of_use="Entertainment",
        avg_daily_usage_hours=5,
        daily_unlocks=50,
        study_hours=2,
        physical_activity_hours=0.1,
        sleep_hours_per_night=5.8,
        stress_level="Medium",
    )

    response = main.predict(payload)

    assert response.predicted_mental_health_score is not None
    assert isinstance(response.predicted_mental_health_score, float)
