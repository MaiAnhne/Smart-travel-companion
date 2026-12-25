import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.models.user import fake_users_db
from app.routers import itineraries


class Cursor(list):
    def sort(self, field, direction):
        return Cursor(sorted(self, key=lambda row: row["created_at"], reverse=direction < 0))

    def limit(self, size):
        return self[:size]


class HistoryStore:
    def __init__(self):
        self.turns = []

    def find(self, filters, projection):
        matches = (turn for turn in self.turns if all(turn[key] == value for key, value in filters.items()))
        return Cursor({key: value for key, value in turn.items() if projection.get(key, 1)} for turn in matches)

    def find_one(self, filters, projection):
        return next(iter(self.find(filters, projection)), None)

    def find_one_and_update(self, filters, update, projection, return_document):
        match = next((turn for turn in self.turns if all(turn[key] == value for key, value in filters.items())), None)
        if match is not None:
            match.update(update["$set"])
            return {key: value for key, value in match.items() if projection.get(key, 1)}

    def aggregate(self, pipeline):
        owner = pipeline[0]["$match"]["owner"]
        bounds = pipeline[-2].get("$match")
        dated = (turn for turn in self.turns if turn["owner"] == owner and "scheduled_at" in turn)
        latest = {}
        for turn in sorted(dated, key=lambda item: item["scheduled_at"], reverse=True):
            latest.setdefault(turn["thread_id"], turn)
        return [
            {key: value for key, value in turn.items() if pipeline[-1]["$project"].get(key, 1)}
            for turn in latest.values() if bounds is None or (
                turn["start_date"] <= bounds["start_date"]["$lte"] and turn["end_date"] >= bounds["end_date"]["$gte"]
            )
        ]

    def insert_one(self, turn):
        self.turns.append(turn)


@pytest.fixture
def planner(monkeypatch):
    fake_users_db.clear()
    store = HistoryStore()
    monkeypatch.setenv("ITINERARY_MODEL_URL", "http://ollama:11434/v1")
    monkeypatch.setattr(itineraries, "history_enabled", lambda: True)
    monkeypatch.setattr(itineraries, "conversation_collection", lambda: store)
    client = TestClient(app)
    yield client, store
    fake_users_db.clear()


def signup(client, email):
    credentials = {"email": email, "password": "sample-travel-pass"}
    assert client.post("/auth/signup", json={**credentials, "full_name": "Demo User"}).status_code == 201
    result = client.post("/auth/login", json=credentials)
    return {"Authorization": "Bearer " + result.json()["access_token"]}


def test_local_history_and_calendar(monkeypatch):
    from app.services import conversations

    monkeypatch.delenv("MYSQL_HOST", raising=False)
    monkeypatch.setenv("MONGODB_URL", "mongodb://unused.invalid")
    conversations._temporary_collection.cache_clear()
    fake_users_db.clear()
    try:
        with TestClient(app) as client:
            headers = signup(client, "local@example.invalid")
            other = signup(client, "other@example.invalid")
            payload = {"destination": "ha-long", "days": 1, "start_date": "2027-01-01", "use_ai": False}
            saved = client.post("/itineraries", headers=headers, json=payload)
            assert saved.status_code == 201
            for path in ("/itineraries", "/itineraries?week_start=2027-01-01"):
                turns = client.get(path, headers=headers).json()["turns"]
                assert [turn["id"] for turn in turns] == [saved.json()["id"]]
                assert client.get(path, headers=other).json()["turns"] == []
    finally:
        conversations._temporary_collection.cache_clear()
        fake_users_db.clear()


def test_itinerary_history_is_private_and_continues_the_same_thread(planner, monkeypatch):
    client, store = planner
    first = signup(client, "first@example.com")
    second = signup(client, "second@example.com")
    prompts = []

    def fake_model(place, days, preferences, previous):
        prompts.append(previous)
        return itineraries.Itinerary(days=[itineraries.Day(day=1, activities=[
            itineraries.Activity(place=place["highlights"][0], period="Sáng", time="09:45",
                                 end_time="10:45", kind="visit", suggestion="Đi bộ ngắm cảnh."),
        ])])

    monkeypatch.setattr(itineraries, "create_plan", fake_model)
    payload = {"destination": "ha-long", "days": 1, "preferences": "Đi chậm"}
    assert client.post("/itineraries", json=payload).status_code == 401
    response = client.post("/itineraries", json=payload, headers=first)
    assert response.status_code == 201
    thread_id = response.json()["thread_id"]
    assert response.json()["plan"]["days"][0]["activities"][0]["place"] == "Vịnh Hạ Long"
    assert response.json()["plan"]["days"][0]["activities"][0]["time"] == "09:45"
    assert client.get("/itineraries", headers=second).json()["turns"] == []
    assert client.post("/itineraries", json={**payload, "thread_id": thread_id}, headers=second).status_code == 404
    assert client.post("/itineraries", json={**payload, "thread_id": thread_id}, headers=first).status_code == 201
    assert len(store.turns) == 2 and prompts == [[], ["Đi chậm"]]
    assert len(client.get("/itineraries", headers=first).json()["turns"]) == 2


def test_local_model_failure_produces_saved_catalog_itinerary(planner, monkeypatch):
    client, store = planner
    headers = signup(client, "fallback@example.com")

    def offline(*args):
        raise itineraries.LocalModelUnavailable

    monkeypatch.setattr(itineraries, "create_plan", offline)
    response = client.post("/itineraries", json={"destination": "ha-noi", "days": 5}, headers=headers)
    assert response.status_code == 201
    result = response.json()
    assert result["engine"] == "catalog"
    days = result["plan"]["days"]
    assert [day["day"] for day in days] == [1, 2, 3, 4, 5]
    assert all([stop["kind"] for stop in day["activities"]] == ["visit", "meal", "visit", "meal"] for day in days)
    activities = [stop for day in days for stop in day["activities"]]
    assert len({stop["place"] for stop in activities}) == len(activities)
    assert {"Văn Miếu – Quốc Tử Giám", "Hoàng thành Thăng Long", "Phở bò Hà Nội", "Bún chả Hà Nội"} <= {
        stop["place"] for stop in activities
    }
    assert store.turns[0]["engine"] == "catalog"


def test_quick_plan_skips_the_model_and_is_saved(planner, monkeypatch):
    client, store = planner
    headers = signup(client, "quick@example.com")

    def unexpected_model_call(*args):
        pytest.fail("Quick planning must not call the model")

    monkeypatch.setattr(itineraries, "create_plan", unexpected_model_call)
    response = client.post("/itineraries", json={
        "destination": "hoi-an", "days": 2, "start_date": "2027-01-29", "use_ai": False,
    }, headers=headers)
    assert response.status_code == 201
    assert response.json()["engine"] == "catalog"
    assert store.turns[0]["start_date"] == "2027-01-29"
    assert client.get("/itineraries", headers=headers).json()["supports_quick_plan"] is True


def test_weekly_calendar_keeps_the_latest_scheduled_revision_and_private_details(planner, monkeypatch):
    client, _ = planner
    monkeypatch.setenv("ITINERARY_MODEL_URL", "")
    first = signup(client, "schedule@example.com")
    other = signup(client, "someone-else@example.com")
    payload = {"destination": "hoi-an", "days": 3}

    saved = client.post("/itineraries", json={**payload, "start_date": "2026-12-20"}, headers=first)
    assert saved.status_code == 201
    itinerary = saved.json()
    assert itinerary["end_date"] == "2026-12-22"
    for week in ("2026-12-14", "2026-12-21"):
        scheduled = client.get("/itineraries", params={"week_start": week}, headers=first).json()["turns"]
        assert [turn["id"] for turn in scheduled] == [itinerary["id"]]
        assert scheduled[0]["plan"] == itinerary["plan"]
        assert client.get("/itineraries", params={"week_start": week}, headers=other).json()["turns"] == []

    revised = client.post("/itineraries", json={**payload, "start_date": "2026-12-29",
                          "thread_id": itinerary["thread_id"]}, headers=first).json()
    assert client.get("/itineraries?week_start=2026-12-21", headers=first).json()["turns"] == []
    assert [turn["id"] for turn in client.get("/itineraries?week_start=2026-12-28", headers=first)
            .json()["turns"]] == [revised["id"]]
    trips = client.get("/itineraries?scheduled=true", headers=first).json()["turns"]
    assert [turn["id"] for turn in trips] == [revised["id"]]
    assert "plan" not in trips[0]
    assert client.get("/itineraries?scheduled=true", headers=other).json()["turns"] == []
    detail = {"itinerary_id": revised["id"]}
    assert client.get("/itineraries", params=detail, headers=first).json()["turns"] == [revised]
    assert client.get("/itineraries", params=detail, headers=other).status_code == 404


@pytest.mark.parametrize("preferences, expected", [
    ("", ["lunch", "dinner", "dessert"]),
    ("Không ăn đồ ngọt", ["lunch", "dinner"]),
])
def test_hue_calendars_keep_lunch_dinner_and_optional_dessert_separate(planner, preferences, expected):
    client, _ = planner
    headers = signup(client, "hue-meals@example.com")
    response = client.post("/itineraries", json={
        "destination": "hue", "days": 3, "start_date": "2027-01-01", "use_ai": False,
        "preferences": preferences,
    }, headers=headers)
    assert response.status_code == 201
    weekly = client.get("/itineraries?week_start=2026-12-28", headers=headers).json()["turns"][0]
    assert weekly["plan"] == response.json()["plan"]
    names = set()
    for day in weekly["plan"]["days"]:
        meals = [item for item in day["activities"] if item["kind"] == "meal"]
        assert [meal["meal_type"] for meal in meals] == expected
        for meal in meals:
            assert meal["place"] not in names
            assert meal["place"].startswith("Chè ") == (meal["meal_type"] == "dessert")
            names.add(meal["place"])


def test_saved_itinerary_can_be_added_to_the_calendar_without_regenerating(planner, monkeypatch):
    client, _ = planner
    monkeypatch.setenv("ITINERARY_MODEL_URL", "")
    first = signup(client, "archived@example.com")
    other = signup(client, "other-archive@example.com")
    saved = client.post("/itineraries", json={"destination": "ha-noi", "days": 2}, headers=first).json()
    assert client.get("/itineraries?week_start=2026-12-28", headers=first).json()["turns"] == []
    update = {"id": saved["id"], "start_date": "2026-12-31"}
    assert client.patch("/itineraries", json=update, headers=other).status_code == 404
    result = client.patch("/itineraries", json=update, headers=first)
    assert result.status_code == 200
    entry = result.json()
    assert entry["end_date"] == "2027-01-01"
    assert entry["plan"] == saved["plan"]
    assert client.get("/itineraries?week_start=2026-12-28", headers=first).json()["turns"] == [entry]
    assert client.patch("/itineraries", json={**update, "start_date": "9999-12-31"}, headers=first).status_code == 422


def test_budget_is_saved_in_vnd_and_can_be_updated_without_rescheduling(planner):
    client, store = planner
    owner = signup(client, "budget@example.com")
    other = signup(client, "another-budget@example.com")
    budget = {"people": 2, "lodging": 600_000, "meals": 250_000, "transport": 400_000,
              "activities": 200_000, "limit": 4_000_000}
    response = client.post("/itineraries", headers=owner, json={
        "destination": "ha-noi", "days": 3, "use_ai": False, "start_date": "2027-01-30", "budget": budget,
    })
    assert response.status_code == 201
    turn = response.json()
    assert turn["budget"] == {**budget, "total": 3_900_000, "per_person": 1_950_000}
    original_schedule = store.turns[0]["scheduled_at"]
    update = {"id": turn["id"], "budget": {**budget, "limit": 3_000_000}}
    assert client.patch("/itineraries", headers=other, json=update).status_code == 404
    updated = client.patch("/itineraries", headers=owner, json=update).json()
    assert updated["budget"]["limit"] == 3_000_000
    assert updated["plan"] == turn["plan"] and updated["end_date"] == turn["end_date"]
    assert store.turns[0]["scheduled_at"] == original_schedule
    assert client.get("/itineraries?week_start=2027-02-01", headers=owner).json()["turns"] == [updated]
    assert client.patch("/itineraries", headers=owner, json={"id": turn["id"], "budget": None}).json()["budget"] is None


def test_auto_budget_uses_plan_and_fills_only_omitted_prices(planner):
    client, store = planner
    headers = signup(client, "automatic-budget@example.com")
    response = client.post("/itineraries", headers=headers, json={
        "destination": "hue", "days": 3, "use_ai": False, "start_date": "2027-01-01",
        "budget": {"people": 2, "meals": 0, "limit": 3_000_000},
    })
    assert response.status_code == 201
    turn = response.json()
    budget = turn["budget"]
    assert budget["meals"] == 0
    assert budget["activities"] >= 200_000
    assert budget["total"] == 2 * budget["lodging"] + 2 * (budget["transport"] + budget["activities"])
    assert budget["estimated_fields"] == ["lodging", "transport", "activities"]
    assert store.turns[0]["budget"] == budget

    store.turns[0].pop("budget")
    weekly = client.get("/itineraries?week_start=2026-12-28", headers=headers).json()["turns"][0]
    trip_list = client.get("/itineraries?scheduled=true", headers=headers).json()["turns"][0]
    assert weekly["budget"] == trip_list["budget"] and "plan" not in trip_list
    assert weekly["budget"]["total"] > 0
    assert weekly["budget"]["estimated_fields"] == ["lodging", "meals", "transport", "activities"]
    assert any("NQ-HĐND" in item.get("source", "") for item in weekly["budget"]["sources"])


def test_saved_budget_updates_only_automatic_daily_rates(planner):
    client, store = planner
    headers = signup(client, "daily-rate-update@example.com")
    turn = client.post("/itineraries", headers=headers, json={
        "destination": "hue", "days": 3, "use_ai": False, "start_date": "2027-01-01",
        "budget": {"people": 2, "lodging": 600_000, "transport": 100_000, "intercity": 720_000},
    }).json()
    previous = store.turns[0]["budget"]
    previous.pop("daily_rate_version")
    previous["meals"] = 170_000
    previous["total"] -= 2 * 3 * (350_000 - 170_000)
    refreshed = client.get("/itineraries?week_start=2026-12-28", headers=headers).json()["turns"][0]["budget"]
    assert refreshed["lodging"] == 600_000
    assert refreshed["meals"] == 350_000
    assert refreshed["transport"] == 100_000
    assert refreshed["intercity"] == 720_000
    assert refreshed["total"] == turn["budget"]["total"]


@pytest.mark.parametrize("destination, mode, fare", [
    ("hue", "flight", 2_500_000),
    ("ninh-binh", "coach", 360_000),
])
def test_intercity_estimate_is_added_separately_and_can_be_overridden(planner, destination, mode, fare):
    client, _ = planner
    headers = signup(client, "round-trip@example.com")
    payload = {"destination": destination, "days": 2, "use_ai": False,
               "budget": {"origin": " Hà Nội ", "people": 2}}
    response = client.post("/itineraries", headers=headers, json=payload)
    assert response.status_code == 201
    turn = response.json()
    budget = turn["budget"]
    assert budget["origin"] == "Hà Nội"
    assert budget["transport_mode"] == mode and budget["intercity"] == fare
    assert "intercity" in budget["estimated_fields"]
    assert any(item["label"] == "Khứ hồi" and item.get("url") for item in budget["sources"])
    custom = client.patch("/itineraries", headers=headers, json={
        "id": turn["id"], "budget": {**payload["budget"], "transport_mode": "car", "intercity": 400_000},
    }).json()["budget"]
    assert custom["transport_mode"] == "car" and custom["intercity"] == 400_000
    assert custom["transport"] == budget["transport"]
    assert custom["total"] - budget["total"] == 2 * (400_000 - fare)
    assert "intercity" not in custom["estimated_fields"]


def test_origin_from_preferences_includes_hue_return_fare(planner):
    client, _ = planner
    headers = signup(client, "hue-return-fare@example.com")
    payload = {"destination": "hue", "days": 3, "use_ai": False, "preferences": "Đi máy bay từ Hà Nội"}
    budget = client.post("/itineraries", headers=headers, json=payload).json()["budget"]
    assert (budget["origin"], budget["transport_mode"], budget["intercity"], budget["total"]) == (
        "Hà Nội", "flight", 2_500_000, 6_170_000,
    )
    payload["preferences"] = "Đi ô tô từ Hà Nội"
    driving = client.post("/itineraries", headers=headers, json=payload).json()["budget"]
    assert driving["transport_mode"] == "car"
    assert "intercity" not in driving


@pytest.mark.parametrize(
    ("time", "period"),
    [("24:00", "Tối"), ("9:30", "Sáng"), ("13:30", "Sáng"), ("08:30", "Sáng")],
)
def test_model_plan_rejects_invalid_or_duplicate_times(time, period):
    destination = {"id": "ha-noi", "highlights": ["Hồ Tây", "Hồ Hoàn Kiếm"]}
    plan = itineraries.Itinerary(days=[itineraries.Day(day=1, activities=[
        itineraries.Activity(place="Hồ Tây", period="Sáng", time="08:30", end_time="10:30", kind="visit", suggestion=""),
        itineraries.Activity(place="Hồ Hoàn Kiếm", period=period, time=time, end_time="15:30", kind="visit", suggestion=""),
        itineraries.Activity(place="Phở bò Hà Nội", period="Tối", time="18:00", end_time="19:00", kind="meal", suggestion=""),
    ])])

    with pytest.raises(ValueError, match="activity time|Activity time"):
        itineraries.validate_model_plan(plan, destination, 1)


def test_model_plan_sorts_valid_activity_times():
    destination = {"id": "ha-noi", "highlights": ["Hồ Tây", "Hồ Hoàn Kiếm"]}
    plan = itineraries.Itinerary(days=[itineraries.Day(day=1, activities=[
        itineraries.Activity(place="Hồ Tây", period="Tối", time="19:10", end_time="20:00", kind="visit", suggestion=""),
        itineraries.Activity(place="Hồ Hoàn Kiếm", period="Sáng", time="09:45", end_time="10:45", kind="visit", suggestion=""),
        itineraries.Activity(place="Phở bò Hà Nội", period="Chiều", time="12:00", end_time="13:00", kind="meal", suggestion=""),
    ])])

    result = itineraries.validate_model_plan(plan, destination, 1)
    assert [activity.time for activity in result.days[0].activities] == ["09:45", "12:00", "19:10"]


def test_model_rejects_a_place_repeated_on_another_day():
    activity = itineraries.Activity(place="Hồ Tây", period="Sáng", time="08:30", end_time="10:30", kind="visit", suggestion="")
    plan = itineraries.Itinerary(days=[
        itineraries.Day(day=1, activities=[activity]),
        itineraries.Day(day=2, activities=[activity]),
    ])
    with pytest.raises(ValueError, match="Repeated itinerary place"):
        itineraries.validate_model_plan(plan, {"highlights": ["Hồ Tây"]}, 2)


def test_five_day_hoi_an_plan_has_unique_stops_and_daily_sightseeing():
    destination = itineraries.get_destination("hoi-an")
    plan = itineraries.catalog_plan(destination, 5, "Ngắm cảnh, đi bộ và ngắm di tích lịch sử")
    activities = [activity for day in plan.days for activity in day.activities]
    assert len(activities) == len({activity.place for activity in activities})
    assert all(any(activity.kind == "visit" for activity in day.activities) for day in plan.days)
    assert {"Cao lầu Hội An", "Làng gốm Thanh Hà", "Rừng dừa Bảy Mẫu"} <= {activity.place for activity in activities}


def test_catalog_uses_both_beach_and_dining_preferences():
    destination = itineraries.get_destination("da-nang")
    plan = itineraries.catalog_plan(destination, 3, "Tắm biển, ăn hải sản")
    assert plan.days[0].activities[0].place == "Bãi biển Mỹ Khê"
    assert {"Bánh xèo tôm", "Hải sản nướng"} <= {
        activity.place for day in plan.days for activity in day.activities if activity.kind == "meal"
    }
    vegetarian = itineraries.catalog_plan(destination, 1, "Ăn chay, tắm biển")
    vegetarian_meals = [activity for activity in vegetarian.days[0].activities if activity.kind == "meal"]
    assert vegetarian_meals and all("chay" in activity.place for activity in vegetarian_meals)
    avoid = itineraries.catalog_plan(destination, 1, "Không ăn hải sản nhưng thích tắm biển")
    assert avoid.days[0].activities[0].place == "Bãi biển Mỹ Khê"
    assert all("không có hải sản" in activity.suggestion for activity in avoid.days[0].activities if activity.kind == "meal")


@pytest.mark.parametrize("requested, first_time", [
    ("khởi hành lúc 9 giờ", "09:00"),
    ("bắt đầu lúc 9h30", "09:30"),
    ("xuat phat 10:15", "10:15"),
    ("bắt đầu lúc 2 giờ chiều", "14:00"),
])
def test_catalog_uses_requested_start_time(requested, first_time):
    destination = itineraries.get_destination("ha-noi")
    plan = itineraries.catalog_plan(destination, 2, requested)
    assert all(day.activities[0].time == first_time for day in plan.days)
    for day in plan.days:
        assert all(a.end_time <= b.time for a, b in zip(day.activities, day.activities[1:]))


def test_every_destination_has_local_meals():
    from app.routers.destinations import seed_destinations

    for destination in seed_destinations():
        plan = itineraries.catalog_plan(destination, 1)
        assert any(a.kind == "meal" for a in plan.days[0].activities), destination["id"]


def test_ta_xua_four_days_with_specialties():
    destination = itineraries.get_destination("ta-xua")
    plan = itineraries.catalog_plan(destination, 4, "Ngắm cảnh, leo núi")
    assert len(plan.days) == 4
    for day in plan.days:
        assert {a.kind for a in day.activities} == {"visit", "meal"}
    meals = [a.place for day in plan.days for a in day.activities if a.kind == "meal"]
    assert "Pa pỉnh tộp" in meals
    assert len(meals) == len(set(meals))


def test_light_walking_keeps_nature_and_excludes_hikes():
    destination = itineraries.get_destination("ninh-binh")
    plan = itineraries.catalog_plan(destination, 3, "Không leo núi, thích ngắm cảnh và đi bộ nhẹ")
    visits = [item.place for day in plan.days for item in day.activities if item.kind == "visit"]
    assert visits[0] == "Đầm Vân Long"
    assert "Hang Múa" not in visits

def test_entertainment_preference():
    place = itineraries.get_destination("nha-trang")
    for preferences in ["Vin pearl", "VinWonders Nha Trang", "Vui chơi giải trí"]:
        day = itineraries.catalog_plan(place, 1, preferences).days[0]
        assert day.activities[0].place == "VinWonders Nha Trang"
        assert all(a.end_time <= b.time for a,b in zip(day.activities,day.activities[1:]))
    plan = itineraries.catalog_plan(place, 4, "Không đi công viên")
    assert not any("Vin" in a.place for day in plan.days for a in day.activities)
