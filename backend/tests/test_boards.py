from fastapi.testclient import TestClient

from app.main import app
from app.services import conversations
from app.services import travel_chat


def test_quiz_restricts_model_choice_to_shortlist(monkeypatch):
    quiz = travel_chat.Quiz(candidates=["hue", "hoi-an"], days=2, activity=1)
    places = [{"id": slug, "name": slug, "description": "", "days": "2", "highlights": []}
              for slug in ("hue", "hoi-an", "ha-noi")]
    monkeypatch.setenv("ITINERARY_MODEL_URL", "http://ollama:11434/v1")
    for slug in ("hoi-an", "ha-noi"):
        message = '{"id":"' + slug + '","reason":"test"}'
        response = travel_chat.httpx.Response(200, request=travel_chat.httpx.Request("POST", "http://ollama"),
                                              json={"choices": [{"message": {"content": message}}]})
        monkeypatch.setattr(travel_chat.httpx, "post", lambda *a, **kw: response)
        result = travel_chat.recommend(quiz, places)
        assert result["destination"] == ("hoi-an" if slug == "hoi-an" else "hue")


def test_shared_board(monkeypatch):
    monkeypatch.delenv("MYSQL_HOST", raising=False)
    monkeypatch.delenv("MONGODB_URL", raising=False)
    monkeypatch.setattr("app.models.user.fake_users_db", [])
    conversations._temporary_collection.cache_clear()
    with TestClient(app) as client:
        def account(name):
            login = {"email": name+"@example.invalid", "password": "local-test-pass"}
            assert client.post("/auth/signup", json={**login, "full_name": name}).status_code == 201
            token = client.post("/auth/login", json=login).json()["access_token"]
            return {"Authorization": "Bearer "+token}

        owner, guest = account("Owner"), account("Friend")
        result = client.post("/itineraries", headers=owner, json={
            "destination": "ha-long", "days": 2, "use_ai": False, "preferences": "private test"
        }).json()
        path = "/trips/boards/from/"+result["id"]
        assert client.post(path, headers=guest).status_code == 404
        board = client.post(path, headers=owner).json()
        assert board["mine"] and len(board["days"]) == 2
        assert client.post(path, headers=owner).json()["code"] == board["code"]
        path = "/trips/boards/"+board["code"]
        assert client.get(path).status_code == 401
        response = client.get(path, headers=guest)
        assert not response.json()["mine"]
        assert "budget" not in response.text and "private test" not in response.text
        assert client.post(path, headers=guest, json={"day": 3, "text": "invalid"}).status_code == 409
        assert client.post(path, headers=guest, json={"day": 1, "text": "Lunch?"}).status_code == 200
        assert client.get(path, headers=owner).json()["notes"][0]["author"] == "Friend"
        assert client.delete(path, headers=guest).status_code == 404
        assert client.delete(path, headers=owner).status_code == 200
        assert client.get(path, headers=guest).status_code == 404
    conversations._temporary_collection.cache_clear()
