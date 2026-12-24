import numpy as np
from shapely.geometry import LineString, Polygon

from tiergarten import railway


def test_a_track_goes_straight_on_at_a_switch() -> None:
    segments = [
        ("light_rail", LineString([(0, 0), (50, 0)])),
        ("light_rail", LineString([(100, 0), (50, 0)])),
        ("light_rail", LineString([(50, 0), (60, 30)])),
        ("standard_gauge", LineString([(100, 0), (150, 1)])),
    ]
    line = railway.follow(segments, "light_rail", (10, 1))
    assert line.coords[0] == (0, 0) and line.coords[-1] == (100, 0)


def test_low_values_win_over_passing_trains() -> None:
    values = np.full(60, 40.0)
    values[20:26] = 43.6
    assert np.allclose(railway.middle(values, 8, 25), 40)


def test_gaps_are_filled_between_their_ends() -> None:
    values = np.r_[np.full(30, 40.0), np.full(20, np.nan), np.full(30, 42.0)]
    out = railway.smooth(values, 2)
    assert len(out) == 80 and 40.8 < out[40] < 41.2


def test_offsets_are_positive_to_the_north() -> None:
    axis = railway.Axis(LineString([(0, 0), (100, 0)]))
    low, high = axis.crossings(Polygon([(0, 3), (100, 3), (100, 9), (0, 9)]))
    assert np.allclose(low[1:-1], 3) and np.allclose(high[1:-1], 9)
    assert axis.span(Polygon([(20, -5), (30, -5), (30, 5), (20, 5)])) == [20, 30]
