import pytest

from floodsense.config import SCENARIOS
from floodsense.model import ensure_model
from floodsense.predictor import predict


@pytest.fixture(scope="module")
def model():
    return ensure_model()


def test_low_risk_shows_no_exposure(model):
    p = predict(model, "sunamganj", **SCENARIOS["dry spell"])
    assert p.level == "Low"
    assert (p.exposed_population, p.exposed_cropland_ha) == (0, 0)


def test_gauge_at_danger_level_forces_high(model):
    p = predict(
        model, "sunamganj", 0, 0, 0, 0,
        river_level_ratio=1.0, soil_moisture=0.3, is_gauge_override=True,
    )
    assert p.level == "High"
    assert p.exposed_population > 0


def test_estimated_river_level_does_not_force_high(model):
    p = predict(model, "sylhet", 0, 0, 130, 0, soil_moisture=0.3)
    assert p.level != "High"
