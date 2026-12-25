import re
from datetime import datetime

from app.services.airfares import AIRPORTS, ALIASES
from app.services.budget_estimate import estimate_budget
from app.services.travel_chat import normalize, destinations_for

COST = re.compile(r"\b(chi phi|tong tien|tong cong|bao tien|ngan sach|het bao nhieu|du tien|ton bao nhieu|du tru|bao nhieu tien|ve may bay|gia ve bay|gia chuyen bay|tinh tien|du toan|khu hoi)\b")
ORIGIN = re.compile(r"\b(?:tu|xuat phat o|bay o|khoi hanh o) ("+"|".join(sorted(ALIASES,key=len,reverse=True))+r")\b")
DATE = re.compile(r"\b(\d{1,2}[/-]\d{1,2}[/-]\d{4})\b")


def money(n):
    return f"{n:,} ₫".replace(",",".")


def cost_answer(q,places,facts):
    text = normalize(q.message)
    last = normalize(q.history[-1].question) if q.history else ""
    follow = COST.search(last) and (ORIGIN.search(text) or DATE.search(q.message) or re.search(r"\d+ (nguoi|ngay)",text))
    if not COST.search(text) and not follow:
        return
    lines = [turn.question for turn in q.history]+[q.message]
    history = normalize(" ".join(lines))
    origins = ORIGIN.findall(history)
    route = re.search(r"\b("+"|".join(sorted(ALIASES,key=len,reverse=True))+r") (?:den|di|toi|bay den) ",text)
    if route:
        origins.append(route[1])
        text = text[route.end():]
    origin = ALIASES[origins[-1]] if origins else None
    query = ORIGIN.sub("",text).strip()
    targets = destinations_for(q.model_copy(update={"message":query}),places)
    if len(targets)!=1:
        return targets,"Bạn muốn tính chi phí đến đâu? Cho mình biết cả nơi khởi hành, số người và ngày đi nhé.",[]
    place = targets[0]
    days,people = facts.get("days",2),facts.get("people",1)
    dates = next((DATE.findall(line) for line in reversed(lines) if DATE.search(line)),[])
    try:
        parsed = [datetime.strptime(d.replace("-","/"),"%d/%m/%Y").date() for d in dates]
    except ValueError:
        return targets,"Ngày chưa hợp lệ. Bạn nhập lại theo dạng ngày/tháng/năm nhé.",[]
    if len(parsed)==2:
        days = (parsed[1]-parsed[0]).days+1
    if not 1 <= days <= 7:
        return targets,"Mình có thể dự toán lịch từ 1 đến 7 ngày. Bạn kiểm tra lại ngày đi và ngày về nhé.",[]
    from app.routers.itineraries import catalog_plan
    plan = catalog_plan(place,days,facts.get("preferences","")).model_dump()
    supplied = {"people":people}
    if origin:
        supplied["origin"] = AIRPORTS[origin][2]
        if re.search(r"\b(bay|hang khong)\b",history) or (place["id"] in AIRPORTS and not re.search(r"\b(xe khach|o to|tau hoa)\b",history)):
            supplied["transport_mode"] = "flight"
    b = estimate_budget(place["id"],days,plan,supplied,parsed[0] if parsed else None)
    rooms = (people+1)//2
    lodging = (days-1)*b["lodging"]
    meals = people*days*b["meals"]
    local = people*b["transport"]
    rows = [f"{place['name']} · {people} người · {days} ngày {days-1} đêm",
            f"Phòng: {rooms} × {days-1} đêm × {money(b['lodging']//rooms)} = {money(lodging)}",
            f"Ăn uống: {people} × {days} ngày × {money(b['meals'])} = {money(meals)}",
            f"Đi lại tại chỗ: {people} × {days} ngày × {money(b['transport']//days)} = {money(local)}",
            f"Tạm tính tại chỗ: {money(lodging+meals+local)}",
            f"Vé theo lịch gợi ý: {people} × {money(b['activities'])} = {money(people*b['activities'])}"]
    for item in b.get("sources",[]):
        if item["label"] not in ("Chỗ ở, ăn uống và đi lại tại điểm đến","Khứ hồi"):
            rows.append(item["label"]+" · "+item["note"])
    if "intercity" in b:
        rows.append(f"Khứ hồi từ {b['origin']}: {people} × {money(b['intercity'])} = {money(people*b['intercity'])}")
    else:
        rows.append("Chưa cộng chi phí khứ hồi.")
    rows.append(f"Tổng dự trù: {money(b['total'])}"+(f" · {money(b['per_person'])}/người." if people>1 else "."))
    if b.get("air_sources"):
        rows.append("Giá phổ thông tham khảo, có thể thay đổi. Chưa tính hành lý mua thêm và đưa đón sân bay.")
    if not origin or not parsed:
        rows.append("Để tra vé máy bay, hãy nhập nơi đi và ngày đi – về, ví dụ “Từ Hà Nội 10/03/2027 đến 12/03/2027”.")
    return targets,"\n".join(rows),[s for s in b.get("sources",[]) if s.get("url")]
