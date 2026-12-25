import json
import math
import os
import re
from collections import Counter
from datetime import datetime, timedelta, timezone

import httpx

from app.services.travel_chat import _slots, destinations_for, local_reply, normalize, local_url
from app.services.itinerary_catalog import LOCAL_MEALS
from app.services.tickets import ticket_reply
from app.services.lodging import lodging
from app.services.chat_cost import cost_answer


def memory(q):
    facts = {}
    for line in [t.question for t in q.history] + [q.message]:
        text = normalize(line)
        for key, pattern in (("days", r"\b(\d{1,2}) ngay\b"), ("people", r"\b(\d{1,2}) nguoi\b"),
                             ("budget", r"\b(\d{1,3}) *(?:trieu|tr)\b")):
            match = re.search(pattern, text)
            if match:
                facts[key] = max(1, int(match[1]))
        if "nguoi yeu" in text and "nguoi" not in text.replace("nguoi yeu",""):
            facts["people"] = 2
        if re.search(r"\b(thich|muon|uu tien|tranh|khong thich)\b", text):
            facts["preferences"] = (facts.get("preferences","")+" "+line)[-400:]
    return facts


def retrieve(query, places):
    """Rank catalogue documents by inverse document frequency and matched terms."""
    def tokens(text):
        return set(normalize(text).split()) - set("toi minh di o co gi nao cho muon thich la va an hay nhung den dau".split())
    docs = []
    for p in places:
        docs.append(tokens(" ".join([p["name"],p["province"],p["description"],p["category"],
            *p["highlights"], *(v["name"] for v in p["entertainment"]),
            *(m.place for m in LOCAL_MEALS.get(p["id"],()))])))
    freq = Counter(word for doc in docs for word in doc)
    words = tokens(query)
    scores = [sum(math.log((1+len(docs))/freq[w]) for w in words & doc) for doc in docs]
    return [places[i] for i in sorted(range(len(scores)),key=scores.__getitem__,reverse=True)
            if scores[i] >= 2][:3]


TOOLS = {"weather":"thời tiết", "map":"bản đồ", "cost":"chi phí", "plan":"lịch trình"}


def dispatch(q, places, requested=None):
    facts = memory(q)
    text = normalize(q.message)
    selected = destinations_for(q, places)
    if q.member and "da luu" in text:
        selected = [p for p in places if p["id"] in q.favorites][:3]
        if not selected:
            return [],facts,"catalog","Bạn chưa lưu điểm đến nào. Hãy nhấn trái tim trên ảnh để lưu."
    if not selected:
        selected = retrieve(q.message+" "+facts.get("preferences",""), places)
    if not selected:
        return [], facts,"catalog","Bạn muốn đi đâu, trong mấy ngày và có ngân sách khoảng bao nhiêu?"
    if len(selected)>1:
        if "bien" in text.split() and {p["id"] for p in selected} == {"da-nang","nha-trang","phu-quoc"}:
            return selected,facts,"beaches",("Đà Nẵng · Bãi biển Mỹ Khê nếu bạn muốn ở gần phố.\n"
                "Nha Trang · Dạo biển dọc đường Trần Phú, kết hợp đi đảo.\n"
                "Phú Quốc · Bãi Sao nếu bạn muốn nghỉ bên bờ cát trắng.\nBạn thích ở gần phố hay đi đảo hơn?")
        return selected,facts,"catalog","\n\n".join(p["name"]+" · "+p["days"]+" ngày\n"+p["description"] for p in selected)
    place = selected[0]
    if requested:
        text = normalize(TOOLS[requested])
    days = facts.get("days",2)
    people = facts.get("people",1)
    if re.search(r"\b(thoi tiet|nhiet do|mua khong|du bao)\b", text):
        return selected,facts,"weather","Dự báo tại "+place["name"]+" được tra cứu bên dưới."
    if re.search(r"\b(ban do|duong di|chi duong|tuyen duong)\b", text):
        return selected,facts,"map","Các điểm tham quan tại "+place["name"]+" trên bản đồ:"
    if re.search(r"\b(chi phi|bao tien|ngan sach|het bao nhieu|du tien|ton bao nhieu)\b",text):
        reply=local_reply(place,"chi phi",f"{days} ngay {people} nguoi")
        if facts.get("budget"):
            reply+=f"\nNgân sách bạn nêu: {facts['budget']} triệu đồng."
        return selected,facts,"cost",reply
    if re.search(r"\b(lich trinh|len lich|ke hoach|lich di|sap xep)\b",text):
        from app.routers.itineraries import catalog_plan
        if days>7:
            return selected,facts,"plan","Hãy chọn từ 1 đến 7 ngày để xem lịch gợi ý trong chat."
        plan=catalog_plan(place,days,facts.get("preferences",""))
        lines=[f"{place['name']} · {days} ngày · {people} người (giờ gợi ý)"]
        for i,day in enumerate(plan.days,1):
            lines.append(f"Ngày {i}: "+(" · ".join(f"{a.time} {a.place}" for a in day.activities) or "Tự do khám phá"))
        return selected,facts,"plan","\n".join(lines)
    return selected,facts,"catalog",local_reply(place,text,"")


def event(**data):
    return json.dumps(data,ensure_ascii=False)+"\n"


def events(q, places):
    selected = destinations_for(q, places)
    stay = lodging(q, selected, memory(q))
    if stay:
        reply, url = stay
        yield event(destinations=[p["id"] for p in selected],tool="stay",stayUrl=url)
        yield event(delta=reply,source="catalog")
        yield event(done=True)
        return
    cost = cost_answer(q,places,memory(q))
    if cost:
        targets,reply,sources = cost
        yield event(destinations=[p["id"] for p in targets],tool="cost",sources=sources)
        yield event(delta=reply,source="catalog")
        yield event(done=True)
        return
    ticket = ticket_reply(normalize(q.message), selected, memory(q).get("people", 1))
    if ticket:
        reply, url = ticket
        yield event(destinations=[p["id"] for p in selected],tool="ticket",ticketUrl=url)
        yield event(delta=reply,source="ticket")
        yield event(done=True)
        return
    selected,facts,tool,reply=dispatch(q,places)
    day=datetime.now(timezone(timedelta(hours=7))).date()+timedelta(days=int("ngay mai" in normalize(q.message)))
    yield event(destinations=[p["id"] for p in selected],tool=tool,date=day.isoformat())
    url=local_url()
    generated=False
    if url and selected and tool=="catalog" and _slots.acquire(blocking=False):
        try:
            context=[{"name":p["name"],"note":p["description"],"visits":p["highlights"],
                      "parks":[v["name"] for v in p["entertainment"]],
                      "food":[m.place for m in LOCAL_MEALS.get(p["id"],())]} for p in selected]
            messages=[{"role":"system","content":"Bạn tư vấn du lịch Việt Nam, trả lời tiếng Việt ngắn gọn dưới 100 từ. Chỉ dùng dữ liệu cẩm nang sau. Không bịa giá, thời tiết, giờ mở cửa, không đặt dịch vụ. Ưu tiên câu hỏi mới nhất. Hỏi lại nếu thiếu thông tin. /no_think\n"+json.dumps({"places":context,"facts":facts,"member":q.member},ensure_ascii=False)}]
            for turn in q.history[-4:]:
                messages.extend([{"role":"user","content":turn.question},{"role":"assistant","content":turn.message[:350]}])
            messages.append({"role":"user","content":q.message})
            tools = [{"type":"function","function":{"name":key,"description":"Tra cứu "+label+" tại điểm đang chọn",
                      "parameters":{"type":"object","properties":{}}}} for key,label in TOOLS.items()]
            with httpx.stream("POST",url.removesuffix("/v1")+"/api/chat",trust_env=False,
                              timeout=httpx.Timeout(75,connect=2),json={
                "model":os.getenv("ITINERARY_MODEL","qwen3:1.7b"),"messages":messages,"think":False,
                **({"tools":tools} if len(selected)==1 else {}),
                "stream":True,"options":{"num_ctx":4096,"num_predict":320,"temperature":0.25}
            }) as response:
                response.raise_for_status()
                for line in response.iter_lines():
                    if not line:
                        continue
                    data=json.loads(line)
                    calls=data.get("message",{}).get("tool_calls") or []
                    if calls and not generated and len(selected)==1:
                        requested=calls[0].get("function",{}).get("name")
                        if requested=="cost":
                            cost_q=q.model_copy(update={"message":"Tính chi phí "+q.message,"destination":selected[0]["id"]})
                            _,reply,sources=cost_answer(cost_q,places,facts)
                            yield event(tool="cost",sources=sources)
                            break
                        if requested in TOOLS:
                            _,_,tool,reply=dispatch(q,places,requested)
                            yield event(tool=tool)
                        break
                    chunk=data.get("message",{}).get("content","")
                    if chunk:
                        generated=True
                        yield event(delta=chunk,source="ollama")
                    if data.get("done"):
                        break
        except (httpx.HTTPError,ValueError,AttributeError,TypeError):
            if generated:
                yield event(delta="\n[Phản hồi bị ngắt.]")
        finally:
            _slots.release()
    if not generated:
        yield event(delta=reply,source="catalog")
    yield event(done=True)
