"""Amounts in VND for planning. Lodging and daily allowances are editable estimates."""

import re

from app.services.itinerary_catalog import place_key, preference_text
from app.services.tickets import PARKS, quote
from app.services.airfares import ALIASES, AIRPORTS, lookup

COST_KEYS = ("lodging", "meals", "transport", "activities")
DAILY_RATE_VERSION = 2
DAILY_COST_GUIDE = "https://www.vietnamtourism.com/en/vietnam-for-students-and-gap-year-travelers-budgets-and-visas"
HUE_TICKET_GUIDE = "https://vbpl.moj.gov.vn/FileData/TW/Lists/vbpq/Attachments/185769/VanBanGoc_55.2025.NQ.HDND.signed.pdf#page=3"

# Planning assumptions based on mid-range travel costs:
# https://www.vietnamtourism.com/en/vietnam-for-students-and-gap-year-travelers-budgets-and-visas
# Room per night for one or two people, food and local travel per person per day.
DEFAULT_PROFILE = (800_000, 350_000, 100_000)
PROFILES = {
    "hue": (850_000, 350_000, 100_000),
    "ha-noi": (1_150_000, 420_000, 120_000),
    "ninh-binh": (850_000, 350_000, 120_000),
    "hoi-an": (950_000, 380_000, 100_000),
    "da-nang": (1_000_000, 400_000, 120_000),
    "nha-trang": (950_000, 400_000, 120_000),
    "phu-quoc": (1_200_000, 450_000, 150_000),
    "con-dao": (1_200_000, 450_000, 150_000),
}

# Adult single-entry prices for the named sites. Other stops get a planning allowance.
# https://stp.hue.gov.vn/?cn=178&gd=12&tc=10041
HUE_TICKETS = {
    "đại nội huế": 200_000,
    "lăng minh mạng": 150_000,
    "lăng tự đức": 150_000,
    "lăng khải định": 150_000,
    "cung an định": 50_000,
    "sông hương": 0,  # Riverside walk in the catalog.
}

# Reference per-person return fares, never treated as a live quote.
# https://www.vietnamairlines.com/en-vn/flights-from-hanoi-to-hue
# https://vexere.com/vi-VN/xe-trang-an-limousine/so-dien-thoai-dia-chi-xe-trang-an-limousine-ninh-binh-v1142.html
ROUTE_ESTIMATES = {
    ("ha noi", "hue"): ("flight", 2_500_000, "Vietnam Airlines", "https://www.vietnamairlines.com/en-vn/flights-from-hanoi-to-hue"),
    ("ha noi", "ninh-binh"): ("coach", 360_000, "Tràng An Limousine trên Vexere",
                             "https://vexere.com/vi-VN/xe-trang-an-limousine/so-dien-thoai-dia-chi-xe-trang-an-limousine-ninh-binh-v1142.html"),
}

HANOI_ORIGIN = r"(?:tp\.?\s*|thanh pho\s+)?(?:ha noi|hanoi|noi bai|han)"


def route_origin(origin):
    normalized = preference_text(origin).strip()
    return "ha noi" if re.fullmatch(rf"{HANOI_ORIGIN}(?:\s*\(han\))?", normalized) else normalized


def budget_with_preferences(supplied, preferences):
    text = preference_text(preferences)
    result = dict(supplied)
    if not supplied.get("origin") and re.search(rf"\btu\s+{HANOI_ORIGIN}\b", text):
        result["origin"] = "Hà Nội"
    if not result.get("origin"):
        return supplied
    if "transport_mode" not in result:
        for label, mode in (("may bay", "flight"), ("o to", "car"), ("xe khach|limousine", "coach"), ("tau hoa", "train")):
            if re.search(rf"\b(?:di|bang)\s+(?:{label})\b", text):
                result["transport_mode"] = mode
                break
    return result


def add_budget_sources(destination, budget):
    if not budget or "sources" in budget:
        return budget
    fields = set(budget.get("estimated_fields", ()))
    sources = []
    if fields.intersection(("lodging", "meals", "transport")):
        sources.append({
            "label": "Chỗ ở, ăn uống và đi lại tại điểm đến",
            "note": "Dự trù phòng riêng tầm trung (tối đa 2 người/phòng) và 3 bữa mỗi ngày, gồm một bữa tại quán hoặc nhà hàng. Giá có thể thay đổi theo ngày đi.",
            "source": "Bảng chi phí du lịch Việt Nam",
            "url": DAILY_COST_GUIDE,
        })
    if "activities" in fields:
        tickets = {"label": "Vé và hoạt động", "note": "Dự phòng 60.000 ₫ mỗi người cho mỗi điểm tham quan chưa có giá."}
        if destination == "hue":
            tickets.update(
                note="Dùng phí vé lẻ người lớn cho điểm có dữ liệu. Điểm khác dự phòng 60.000 ₫ mỗi người.",
                source="Nghị quyết 55/2025/NQ-HĐND của Huế",
                url=HUE_TICKET_GUIDE,
            )
        sources.append(tickets)
    route = ROUTE_ESTIMATES.get((route_origin(budget.get("origin", "")), destination))
    if route and "intercity" in fields and not budget.get("air_sources"):
        sources.append({
            "label": "Khứ hồi", "note": "Mức tham khảo mỗi người. Giá thực tế phụ thuộc ngày và nơi đặt vé.",
            "source": route[2], "url": route[3],
        })
    sources.extend(budget.get("air_sources", []))
    return {**budget, "sources": sources} if sources else budget


def daily_costs(destination, people):
    room, meals, local_transport = PROFILES.get(destination, DEFAULT_PROFILE)
    return {"lodging": ((people + 1) // 2) * room, "meals": meals, "transport": local_transport}


def calculate_totals(budget, days):
    people = budget["people"]
    total = (days - 1) * budget["lodging"] + people * (
        days * budget["meals"] + budget["transport"] + budget["activities"] + (budget.get("intercity") or 0)
    )
    return {**budget, "total": total, "per_person": (2 * total + people) // (2 * people)}


def refresh_estimated_daily_costs(destination, days, budget):
    if not budget:
        return budget
    fields = {"lodging", "meals"}.intersection(budget.get("estimated_fields", ()))
    if fields and budget.get("daily_rate_version") != DAILY_RATE_VERSION:
        defaults = daily_costs(destination, budget["people"])
        budget = {key: value for key, value in budget.items() if key != "sources"}
        budget.update({key: defaults[key] for key in fields})
        budget["daily_rate_version"] = DAILY_RATE_VERSION
        budget = calculate_totals(budget, days)
    return add_budget_sources(destination, budget)


def estimate_budget(destination, days, plan, supplied, departure=None):
    """Fill only omitted costs, including when the user supplies only a spending limit."""
    people = supplied.get("people", 1)
    defaults = daily_costs(destination, people)
    visits = {
        place_key(item["place"]): item["place"]
        for day in plan.get("days", ())
        for item in day["activities"]
        if item.get("kind", "visit") == "visit"
    }
    prices = HUE_TICKETS if destination == "hue" else {}
    ticket_source = None
    if ("activities" not in supplied and destination in PARKS
            and place_key(PARKS[destination][0]) in visits):
        amount, ticket_source = quote(destination)
        prices = {place_key(PARKS[destination][0]): amount}
    defaults["transport"] *= days
    defaults["activities"] = sum(prices.get(place, 60_000) for place in visits)
    estimated_fields = [key for key in COST_KEYS if key not in supplied]
    amounts = {key: supplied.get(key, defaults[key]) for key in COST_KEYS}
    origin = " ".join(supplied.get("origin", "").split())
    mode = supplied.get("transport_mode")
    route = ROUTE_ESTIMATES.get((route_origin(origin), destination))
    if not mode and route:
        mode = route[0]
        estimated_fields.append("transport_mode")
    intercity = supplied.get("intercity")
    air_sources = []
    airport = ALIASES.get(route_origin(origin).replace(".",""))
    if not mode and departure and airport and destination in AIRPORTS and airport != destination and intercity is None:
        mode = "flight"
        estimated_fields.append("transport_mode")
    if (intercity is None and mode == "flight" and airport and destination in AIRPORTS
            and airport != destination and (departure or not route)):
        intercity,air_sources = lookup(airport,destination,departure,days)
        if intercity is not None:
            estimated_fields.append("intercity")
    elif intercity is None and route and mode == route[0]:
        intercity = route[1]
        estimated_fields.append("intercity")
    result = {"people": people, **amounts, "limit": supplied.get("limit", 0)}
    if air_sources:
        result["air_sources"] = air_sources
    if origin:
        result["origin"] = origin
    if mode:
        result["transport_mode"] = mode
    if intercity is not None:
        result["intercity"] = intercity
    if estimated_fields:
        result["estimated_fields"] = estimated_fields
    if {"lodging", "meals"}.intersection(estimated_fields):
        result["daily_rate_version"] = DAILY_RATE_VERSION
    budget = add_budget_sources(destination, calculate_totals(result, days))
    if "activities" in estimated_fields and visits:
        details = [f"{name}: {prices.get(key,60000):,} ₫".replace(",",".") +
                   (" (dự phòng)" if key not in prices else "") for key,name in visits.items()]
        entry = next(s for s in budget["sources"] if s["label"]=="Vé và hoạt động")
        entry["note"] = "Mỗi người · " + " · ".join(details)
    if ticket_source:
        budget["sources"].append(ticket_source)
    return budget
