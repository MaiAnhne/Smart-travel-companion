from datetime import date
import json
from app.services import airfares
from app.services.budget_estimate import estimate_budget
from app.services.chat_stream import events
from app.services.travel_chat import Question
from app.routers.destinations import seed_destinations


def test_direction_date_and_manual_price(monkeypatch):
    day = date(2027,1,3)
    row = "<tr><td>Hanoi (HAN)</td><td>Nha Trang (CXR)</td> One-way / Economy Depart: 03/01/2027 From 1.236.181 VND *</tr>"
    assert airfares.parse_fares(row,"HAN","CXR")=={day:1236181}
    assert not airfares.parse_fares(row,"CXR","HAN")
    assert not airfares.parse_fares(row.replace("Economy","Business"),"HAN","CXR")
    def fake(a,b):
        return ({day:1236181} if a=="ha-noi" else {date(2027,1,5):1000000},a,"now")
    monkeypatch.setattr(airfares,"fetch",fake)
    def budget(days,**kw):
        return estimate_budget("nha-trang",days,{},dict(origin="Hà Nội",people=2,**kw),day)
    assert "intercity" not in budget(2)
    assert budget(3)["intercity"]==2236181
    assert budget(3)["total"]==5020000+2*2236181
    assert budget(3,intercity=520000)["intercity"]==520000


def test_repeat_cost_and_followup(monkeypatch):
    places=seed_destinations()
    monkeypatch.setattr(airfares,"fetch",lambda a,b:({},a,"now"))
    def ask(m,history=None):
        q=Question(message=m,destination="nha-trang",history=history or [])
        return json.loads(list(events(q,places))[1])["delta"]
    first=ask("Tính chi phí")
    assert first==ask("tinh tong tien du lich nha trang")
    assert "1.990.000" in first and "dự phòng" in first
    reply=ask("Từ Hà Nội 03/01/2027 đến 05/01/2027, 2 người",
              [{"question":"Tính chi phí","message":first}])
    assert "HAN → CXR" in reply and "2 người · 3 ngày" in reply and "Chưa cộng" in reply
