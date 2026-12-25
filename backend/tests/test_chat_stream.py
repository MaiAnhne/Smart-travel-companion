import json
from contextlib import contextmanager

from app.routers.destinations import seed_destinations
from app.services import chat_stream as chat
from app.services.travel_chat import Question


def test_stay_followup():
    q = Question(destination="nha-trang", message="Muon di 2 nguoi thi nen dat phong o dau",
                 history=[dict(question="Thời tiết ngày mai",message="Dự báo")])
    parts = [json.loads(line) for line in chat.events(q,seed_destinations())]
    assert parts[0]["tool"] == "stay" and "maps/search" in parts[0]["stayUrl"]
    assert "Trần Phú" in parts[1]["delta"] and "950.000" in parts[1]["delta"]
    next_q = Question(destination="nha-trang",message="Chỗ yên tĩnh hơn, 2 đêm",
                      history=[dict(question=q.message,message=parts[1]["delta"])])
    result = [json.loads(line) for line in chat.events(next_q,seed_destinations())]
    assert "Hòn Chồng" in result[1]["delta"].splitlines()[0]
    assert "1.900.000" in result[1]["delta"] and "2 người" in result[1]["delta"]


def test_context_tools_and_guest(monkeypatch):
    places = seed_destinations()
    q = Question(destination="nha-trang", message="Chi phí?", history=[
        dict(question="Thích biển, 2 người, 6tr", message="OK"),
        dict(question="3 ngày", message="OK")])
    _, facts, tool, reply = chat.dispatch(q, places)
    assert tool == "cost" and "5.020.000" in reply and facts["budget"] == 6
    assert "biển" in facts["preferences"]
    for message, expected in [("Lập lịch trình","plan"),("Thời tiết ngày mai","weather"),("Bản đồ","map")]:
        assert chat.dispatch(q.model_copy(update={"message":message}),places)[2] == expected
    q = Question(message="Điểm đã lưu", favorites=["hue"], member=True)
    assert chat.dispatch(q, places)[0][0]["id"] == "hue"
    monkeypatch.setenv("ITINERARY_MODEL_URL","https://example.org/v1")
    assert not chat.local_url()
    q = Question(message="Đi biển ở đâu?", destination="nha-trang")
    parts = [json.loads(line) for line in chat.events(q,places)]
    assert len(parts[0]["destinations"]) == 3 and parts[-1]["done"]


def test_local_model_tools(monkeypatch):
    monkeypatch.setenv("ITINERARY_MODEL_URL","http://localhost:11434/v1")
    class Response:
        def raise_for_status(self):
            pass
        def iter_lines(self):
            yield json.dumps({"message":{"tool_calls":[{"function":{"name":"map"}}]}})
    @contextmanager
    def fake(*args, **kwargs):
        assert len(kwargs["json"]["tools"]) == 4
        yield Response()
    monkeypatch.setattr(chat.httpx,"stream",fake)
    parts = [json.loads(line) for line in chat.events(Question(message="Huế ở phía nào?"),seed_destinations())]
    assert parts[1]["tool"] == "map" and "Huế" in parts[2]["delta"]
