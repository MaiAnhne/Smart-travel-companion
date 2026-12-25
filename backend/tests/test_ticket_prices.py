import json
import httpx
import pytest
from app.services import tickets
from app.services.budget_estimate import estimate_budget
from app.services.chat_stream import events
from app.services.travel_chat import Question
from app.routers.destinations import seed_destinations


def test_prices(monkeypatch):
    monkeypatch.setattr(tickets,"_cache",{})
    html = """<table><tr>Giá vé VinWonders Nha Trang</tr>
      <tr>Từ 140cm trở lên 100cm đến dưới 140cm trên 60 tuổi</tr>
      <tr>01 Vé vào cửa tiêu chuẩn và Cáp treo 2 chiều Miễn phí 1.090.000 VND 800.000 VND 800.000 VND</tr></table>"""
    with pytest.raises(ValueError):
        tickets.parse_table("nha-trang",html.replace("tiêu chuẩn","sau 16:00"))
    def get(url, **kwargs):
        return httpx.Response(200,request=httpx.Request("GET",url),text=html)
    monkeypatch.setattr(tickets.httpx,"get",get)
    q=Question(message="Giá vé VinWonders Nha Trang 2 người")
    result=list(map(json.loads,events(q,seed_destinations())))
    assert "2.180.000" in result[1]["delta"]
    plan={"days":[{"activities":[{"place":"VinWonders Nha Trang"}]}]}
    assert estimate_budget("nha-trang",1,plan,{})["activities"]==1090000
    assert estimate_budget("nha-trang",1,plan,{"activities":123})["activities"]==123
    assert "tham khảo" in tickets.quote("hoi-an")[1]["note"]
