"""Short, stateless travel conversations grounded in the local catalogue."""
import json
import os
import re
from threading import BoundedSemaphore
from urllib.parse import urlparse

import httpx
from pydantic import BaseModel, Field, ConfigDict

from app.services.itinerary_catalog import LOCAL_MEALS, preference_text
from app.services.budget_estimate import daily_costs

_slots = BoundedSemaphore(1)
_quiz_slot = BoundedSemaphore(1)


def local_url():
    url = os.getenv("ITINERARY_MODEL_URL", "").rstrip("/")
    parsed = urlparse(url)
    if (parsed.scheme == "http" and parsed.hostname in {"localhost","127.0.0.1","ollama","::1"}
            and parsed.path == "/v1" and not parsed.query and not parsed.fragment
            and "cloud" not in os.getenv("ITINERARY_MODEL","").lower()):
        return url
    return ""


class Quiz(BaseModel):
    candidates: list[str] = Field(min_length=1, max_length=5)
    days: int = Field(ge=2, le=4)
    activity: int = Field(ge=0, le=2)


def recommend(quiz, places):
    options = {p["id"]: {k: p[k] for k in ("name", "description", "days", "highlights")}
               for p in places if p["id"] in quiz.candidates}
    fallback = {"source": "catalog", "destination": next((i for i in quiz.candidates if i in options), None)}
    url = local_url()
    if not options or not url or not _quiz_slot.acquire(blocking=False):
        return fallback
    try:
        data = {"days": quiz.days, "interest": ["nghỉ ngơi", "khám phá", "ẩm thực"][quiz.activity],
                "options": options}
        response = httpx.post(url + "/chat/completions", trust_env=False, timeout=httpx.Timeout(85, connect=2), json={
            "model": os.getenv("ITINERARY_MODEL", "qwen3:4b"), "reasoning_effort": "none",
            "max_tokens": 180, "temperature": 0.2, "response_format": {"type": "json_object"},
            "messages": [{"role": "system", "content": (
                'Chọn một điểm phù hợp nhất với số ngày và sở thích. Chỉ trả JSON '
                '{"id":"khóa trong options","reason":"hai câu tiếng Việt giải thích và gợi ý trải nghiệm"}. '
                'Chỉ dùng thông tin đã cho.')}, {"role": "user", "content": json.dumps(data, ensure_ascii=False)}]
        })
        response.raise_for_status()
        result = json.loads(response.json()["choices"][0]["message"]["content"])
        if (isinstance(result, dict) and result.get("id") in options
                and isinstance(result.get("reason"), str) and result["reason"].strip()):
            return {"source": "ollama", "destination": result["id"], "reason": result["reason"].strip()[:700]}
    except (httpx.HTTPError, ValueError, TypeError, IndexError, KeyError):
        pass
    finally:
        _quiz_slot.release()
    return fallback


class Turn(BaseModel):
    question: str = Field(max_length=500)
    message: str = Field(max_length=4000)


class Question(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    message: str = Field(min_length=1, max_length=500)
    destination: str = Field(default="", max_length=60)
    previous: str = Field(default="", max_length=500)
    history: list[Turn] = Field(default_factory=list, max_length=12)
    stream: bool = False
    member: bool = False
    favorites: list[str] = Field(default_factory=list, max_length=42)


def normalize(text):
    return " ".join(re.findall(r"[a-z0-9]+", preference_text(text)))


def destinations_for(question, places):
    text = " " + normalize(question.message) + " "

    def mentioned(label):
        value = normalize(label)
        return any(" " + alias + " " in text for alias in (value, value.replace(" ", "")))

    direct = [p for p in places if mentioned(p["name"]) or mentioned(p["id"])]
    if direct:
        return direct[:3]
    for place in places:
        labels = [*place["highlights"], *(m.place for m in LOCAL_MEALS.get(place["id"], ()))]
        for park in place["entertainment"]:
            labels.extend([park["name"], *park["aliases"]])
        if any(mentioned(label) for label in labels):
            return [place]
    provinces = [p for p in places if mentioned(p["province"])]
    if provinces:
        return provinces[:3]
    if re.search(r"\b(di dau|o dau|di dau choi|goi y|cho nao|noi nao|dau dep)\b", text):
        for keyword, ids in (("bien", ["nha-trang","phu-quoc","da-nang"]),
                             ("nui", ["sapa","ta-xua","ha-giang"]),
                             ("di dau", ["hoi-an","ninh-binh","da-lat"])):
            if f" {keyword} " in text:
                return [p for p in places if p["id"] in ids]
    return [p for p in places if p["id"] == question.destination]


def local_reply(place, text, previous):
    meals = [m.place for m in LOCAL_MEALS.get(place["id"], ())]
    parks = [v["name"] for v in place["entertainment"]]
    stops = place["highlights"] + parks
    if re.search(r"\b(thoi tiet|mua khong|nhiet do)\b", text):
        return "Mở Thời tiết bên dưới và chọn ngày khởi hành để xem dự báo tại " + place["name"] + "."
    if re.search(r"\b(an gi|mon an|am thuc|dac san|quan an)\b", text):
        return "Ở " + place["name"] + ", bạn có thể thử " + ", ".join(meals[:5]) + "."
    if re.search(r"\b(vui choi|giai tri|tre em|vinpearl|vinwonders)\b", text) and parks:
        return "Gợi ý vui chơi tại " + place["name"] + ": " + ", ".join(parks) + "."
    days = re.search(r"\b(\d{1,2}) ngay\b", text + " " + previous)
    count = max(1, int(days[1])) if days else 2
    if re.search(r"\b(chi phi|ngan sach|bao nhieu|bao tien|du tru|trieu)\b", text):
        people = re.search(r"\b(\d{1,2}) nguoi\b", text + " " + previous)
        guests = max(1, int(people[1])) if people else 1
        rates = daily_costs(place["id"], guests)
        total = (count-1)*rates["lodging"] + count*guests*(rates["meals"]+rates["transport"])
        amount = f"{total:,}".replace(",", ".")
        return (f"{place['name']} · {count} ngày, {guests} người: khoảng {amount} ₫ cho phòng, ăn uống và đi lại tại chỗ. "
                "Chưa tính vé tham quan và di chuyển khứ hồi.")
    if re.search(r"\b(\d{1,2} ngay|lich trinh)\b", text):
        lines = [f"Gợi ý tại {place['name']}:"]
        for i in range(min(count, len(stops))):
            line = f"Ngày {i+1} · {stops[i]}"
            if i < len(meals):
                line += " · Thử " + meals[i]
            lines.append(line)
        if count > len(stops):
            lines.append("Các ngày còn lại bạn có thể nghỉ ngơi hoặc chọn thêm điểm đến.")
        return "\n".join(lines)
    return place["description"] + "\nĐiểm nên ghé: " + ", ".join(stops[:4]) + "."


def answer(question, places):
    from app.services.chat_stream import memory
    from app.services.lodging import lodging
    from app.services.chat_cost import cost_answer
    from app.services.tickets import ticket_reply
    selected = destinations_for(question, places)
    ids = [p["id"] for p in selected]
    text = normalize(question.message)
    stay = lodging(question, selected, memory(question))
    if stay:
        return {"message":stay[0],"destinations":ids,"source":"catalog","stayUrl":stay[1]}
    facts = memory(question)
    if question.previous and not question.history:
        facts = memory(question.model_copy(update={"history":[Turn(question=question.previous,message="")]}))
    cost = cost_answer(question,places,facts)
    if cost:
        targets,reply,sources = cost
        return {"message":reply,"destinations":[p["id"] for p in targets],"source":"catalog","sources":sources}
    ticket = ticket_reply(text, selected, facts.get("people",1))
    if ticket:
        return {"message":ticket[0], "destinations":ids, "source":"ticket","ticketUrl":ticket[1]}
    previous = normalize(question.previous) if ids == [question.destination] else ""
    if not selected:
        reply = "Bạn muốn đi đâu hoặc thích biển hay núi? Thử hỏi “Đi biển ở đâu?” hoặc “Huế có món gì ngon?”"
    elif len(selected)>1:
        reply = "\n\n".join(p["name"]+" · "+p["days"]+" ngày\n"+p["description"] for p in selected)
    else:
        reply = local_reply(selected[0], text, previous)
    fallback = {"message":reply, "destinations":ids, "source":"catalog"}
    if len(selected)==1 and re.search(r"\b(chi phi|ngan sach|bao nhieu|bao tien|du tru|trieu|thoi tiet|mua khong|nhiet do)\b", text):
        return fallback
    url = local_url()
    if not url or not _slots.acquire(blocking=False):
        return fallback
    try:
        context = [{
            "name":p["name"], "visits":p["highlights"], "food":[m.place for m in LOCAL_MEALS.get(p["id"], ())],
            "parks":[v["name"] for v in p["entertainment"]],
        } for p in selected]
        response = httpx.post(url+"/chat/completions", trust_env=False, timeout=httpx.Timeout(18,connect=2), json={
            "model":os.getenv("ITINERARY_MODEL","qwen3:4b"),"temperature":0.25,"max_tokens":420,
            "reasoning_effort":"none","stream":False,
            "messages":[
                {"role":"system","content":(
                    "Bạn là hướng dẫn viên du lịch Việt Nam. Trả lời tiếng Việt dưới 120 từ, văn bản thuần. "
                    "Chỉ tư vấn du lịch. Dựa vào dữ liệu và gợi ý cung cấp. Nếu chưa rõ hãy hỏi ngắn gọn. "
                    "Không tự đặt giá, địa chỉ, giờ mở cửa, dự báo hay khẳng định đã đặt dịch vụ. "
                    "Không thay đổi con số dự toán. Chỉ dẫn khách dùng nút Thời tiết để xem dự báo.")},
                {"role":"user","content":json.dumps({"data":context,"suggestion":reply,
                    "previous":question.previous if previous else "","question":question.message},ensure_ascii=False)}
            ]})
        response.raise_for_status()
        content = response.json()["choices"][0]["message"]["content"]
        if isinstance(content,str) and content.strip() and "<think>" not in content:
            return {**fallback,"message":content.strip()[:2000],"source":"ollama"}
    except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError):
        pass
    finally:
        _slots.release()
    return fallback
