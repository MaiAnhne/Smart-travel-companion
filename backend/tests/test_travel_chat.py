from fastapi.testclient import TestClient
import httpx

from app.main import app
from app.services import travel_chat


def test_guest_chat_with_followup(monkeypatch):
    monkeypatch.delenv("ITINERARY_MODEL_URL", raising=False)
    client = TestClient(app)
    path = "/destinations/chat"
    result = client.post(path, json={"message":"Nha Trang an gi?"}).json()
    assert result["destinations"] == ["nha-trang"]
    assert "Bánh căn" in result["message"]
    result = client.post(path, json={"message":"Chi phí 2 người?", "previous":"3 ngày",
                                    "destination":"nha-trang"}).json()
    assert "5.020.000" in result["message"]
    for message in ["Đi biển ở đâu", "di bien o dau?", "Nên đi biển chỗ nào?"]:
        result = client.post(path, json={"message":message, "previous":"Gợi ý lịch trình 2 ngày",
                                        "destination":"nha-trang"}).json()
        assert set(result["destinations"]) == {"da-nang", "nha-trang", "phu-quoc"}
        assert "Ngày 1" not in result["message"]
    assert client.post(path, json={"message":" "}).status_code == 422
    assert client.post(path, json={"message":"a"*501}).status_code == 422
    assert client.get("/auth/me").status_code == 401


def test_ollama_and_catalog_fallback(monkeypatch):
    monkeypatch.setenv("ITINERARY_MODEL_URL","http://ollama:11434/v1")
    def model(url, **options):
        assert url == "http://ollama:11434/v1/chat/completions"
        return httpx.Response(200, request=httpx.Request("POST",url),
                              json={"choices":[{"message":{"content":"Thử cơm hến."}}]})
    monkeypatch.setattr(travel_chat.httpx,"post",model)
    client=TestClient(app)
    def ask():
        return client.post("/destinations/chat",json={"message":"Huế ăn gì?"}).json()
    assert ask()["source"] == "ollama"
    def unavailable(*args, **kwargs):
        raise httpx.ConnectError("offline")
    monkeypatch.setattr(travel_chat.httpx,"post",unavailable)
    assert ask()["source"] == "catalog"
