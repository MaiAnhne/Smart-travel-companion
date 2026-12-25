from urllib.parse import urlsplit

import pytest

from fastapi.testclient import TestClient

from app.main import app


def test_public_destination_catalog_links_to_vietnam_travel():
    client = TestClient(app)
    response = client.get("/destinations")

    assert response.status_code == 200
    places = response.json()["places"]
    assert len(places) == len({place["id"] for place in places})
    assert len(places) >= 31
    for place in places:
        guide = urlsplit(place["guide_url"])
        assert (guide.scheme, guide.hostname) == ("https", "vietnam.travel")
        assert guide.path.removeprefix("/vi").startswith(("/place-to-go/", "/things-to-do/"))
        assert "budget" not in place
        assert urlsplit(place["photo"]["original"]).hostname == "commons.wikimedia.org"
        assert urlsplit(place["photo"]["license_url"]).hostname == "creativecommons.org"
        assert place["photo"]["alt"] and place["photo"]["author"]
        photo = client.get(place["photo"]["url"])
        assert photo.status_code == 200
        assert photo.headers["content-type"] == "image/webp"

    halong = next(place for place in places if place["id"] == "ha-long")
    assert halong["daily_rates"]["general"] is True
    hanoi = next(place for place in places if place["id"] == "ha-noi")
    assert {"Lăng Chủ tịch Hồ Chí Minh", "Văn Miếu – Quốc Tử Giám"} <= set(hanoi["highlights"])
    assert hanoi["daily_rates"] == {
        "general": False, "lodging": 1_150_000, "meals": 420_000, "transport": 120_000,
    }
    assert halong["guide_url"] == "https://vietnam.travel/place-to-go/red-river-delta/ha-long/"


def test_destination_search_accepts_unaccented_landmarks():
    client = TestClient(app)
    result = client.get("/destinations", params={"q": "song nho que"}).json()
    assert [place["id"] for place in result["places"]] == ["ha-giang"]


def test_all_provinces_are_searchable_with_landmarks_and_meals():
    client = TestClient(app)
    places = client.get("/destinations").json()["places"]
    provinces = {place["province"] for place in places}
    assert len(provinces) == 34
    assert all(len(p["highlights"]) >= 3 and p["specialties"] for p in places)
    for province in provinces:
        matches = client.get("/destinations", params={"q": province}).json()["places"]
        assert {p["id"] for p in matches} == {p["id"] for p in places if p["province"] == province}
    for query, slug in [("son la", "ta-xua"), ("mui ca mau", "ca-mau"), ("doi a1", "dien-bien")]:
        assert slug in {p["id"] for p in client.get("/destinations", params={"q": query}).json()["places"]}


@pytest.mark.parametrize("term", ["Hà Nội", "Ha Noi", "hanoi"])
def test_hanoi_search_only_returns_hanoi(term):
    response = TestClient(app).get("/destinations", params={"q": term})
    assert [place["id"] for place in response.json()["places"]] == ["ha-noi"]


def test_destination_search_suggests_names_prefixes_as_the_user_types():
    client = TestClient(app)
    suggestions = client.get("/destinations", params={"q": "H"}).json()["places"]
    assert {"ha-noi", "hoi-an", "hue", "ha-long", "ha-giang"} <= {place["id"] for place in suggestions}
    narrowed = client.get("/destinations", params={"q": "ha n"}).json()["places"]
    assert [place["id"] for place in narrowed] == ["ha-noi"]
    assert client.get("/destinations", params={"q": "xyz"}).json()["places"] == []


@pytest.mark.parametrize(("term", "slug"), [
    ("Tà Xùa", "ta-xua"),
    ("Ta Xua", "ta-xua"),
    ("Sa Pa", "sapa"),
    ("sapa", "sapa"),
    ("Cao Bang", "cao-bang"),
    ("thac ban gioc", "cao-bang"),
])
def test_expanded_catalog_search(term, slug):
    response = TestClient(app).get("/destinations", params={"q": term})
    assert [place["id"] for place in response.json()["places"]] == [slug]

def test_vinpearl_nha_trang():
    client = TestClient(app)
    for query in ("vin pearl nha trang", "vinwonders nha trang", "vinpearl land"):
        places = client.get("/destinations", params={"q": query}).json()["places"]
        assert "nha-trang" in [p["id"] for p in places]
