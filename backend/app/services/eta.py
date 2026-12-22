"""Haversine distance and delivery ETA calculation."""

import math

from app.config import get_settings


EARTH_RADIUS_KM = 6371.0


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Return great-circle distance in kilometers between two GPS points."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)

    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    return EARTH_RADIUS_KM * c


def calculate_travel_minutes(
    rest_lat: float,
    rest_lng: float,
    user_lat: float,
    user_lng: float,
) -> tuple[float, int]:
    """Return (road_distance_km, travel_minutes)."""
    settings = get_settings()
    straight_km = haversine_km(rest_lat, rest_lng, user_lat, user_lng)
    road_km = straight_km * settings.road_distance_factor
    # Minimum 3 minutes dispatch/rider pickup buffer; capped realistically inside a city.
    raw_minutes = (road_km / max(settings.avg_speed_kmph, 1.0)) * 60.0
    travel_minutes = max(3, int(round(raw_minutes)))
    return round(road_km, 2), travel_minutes


def calculate_eta_minutes(
    prep_minutes: int,
    rest_lat: float,
    rest_lng: float,
    user_lat: float,
    user_lng: float,
) -> tuple[float, int, int]:
    """Return (road_distance_km, travel_minutes, total_eta_minutes).

    Matches dataset README formula:
        Delivery ETA = prep_minutes + travel time from restaurant lat/lng to user address.
    """
    road_km, travel_minutes = calculate_travel_minutes(rest_lat, rest_lng, user_lat, user_lng)
    total_eta = int(prep_minutes) + travel_minutes
    return road_km, travel_minutes, total_eta
