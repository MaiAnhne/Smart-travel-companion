"""Read only the standard admission row from approved operator pages."""
import html
import re
import time
from datetime import datetime, timedelta, timezone
from threading import Lock

import httpx

from app.services.itinerary_catalog import preference_text

# Operator snapshots, VND. Never substitute a discounted afternoon ticket.
PARKS = {
    "nha-trang": ("VinWonders Nha Trang", "Vé vào cửa tiêu chuẩn và Cáp treo 2 chiều", 1050000, 800000),
    "phu-quoc": ("VinWonders Phú Quốc", "VinWonders Phú Quốc", 1050000, 800000),
    "hoi-an": ("VinWonders Nam Hội An", "Vé vào cửa tiêu chuẩn", 650000, 450000),
}
_cache = {}
_locks = {key: Lock() for key in PARKS}


def parse_table(slug, body):
    def words(raw):
        return " ".join(html.unescape(re.sub(r"<[^>]+>", " ", raw)).split()).casefold()
    name, label, *_ = PARKS[slug]
    for table in re.findall(r"<table\b.*?</table>", body, re.I | re.S):
        rows = [words(row) for row in re.findall(r"<tr\b.*?</tr>", table, re.I | re.S)]
        if len(rows) < 3 or name.casefold() not in rows[0]:
            continue
        header = rows[1].replace(" ", "")
        if not re.search(r"(?:từ|≥)140cm.*100cm.*140cm.*60tuổi", header):
            continue
        prefix = "01 " + label.casefold() + (" miễn phí" if slug == "nha-trang" else "")
        match = re.fullmatch(re.escape(prefix) + 3 * r" (\d{1,3}(?:\.\d{3}){1,2}) vnd", rows[2])
        if match:
            adult, child, senior = (int(n.replace(".", "")) for n in match.groups())
            if 0 < child <= adult <= 5000000 and senior == child:
                return adult, child
    raise ValueError("Unrecognized ticket table")


def quote(slug):
    name, label, adult, child = PARKS[slug]
    path = "nam-hoi-an" if slug == "hoi-an" else slug
    url = f"https://vinwonders.com/vi/vinwonders-{path}-price-and-regulations/"
    with _locks[slug]:
        if slug in _cache and time.monotonic() < _cache[slug][0]:
            return _cache[slug][1]
        try:
            response = httpx.get(url, timeout=4, follow_redirects=False)
            response.raise_for_status()
            adult, child = parse_table(slug, response.content.decode("utf8"))
            stamp = "Tra trên web lúc " + datetime.now(timezone(timedelta(hours=7))).strftime("%H:%M %d/%m/%Y (giờ VN)")
            ttl = 21600
        except (ValueError, httpx.HTTPError):
            stamp = "Chưa cập nhật được web. Giá tham khảo lưu ngày 24/12/2026"
            ttl = 300
        note = (f"{label}. Từ 140 cm: {adult:,} ₫. Từ 100 đến dưới 140 cm: {child:,} ₫."
                .replace(",", ".") + " " + stamp + ".")
        result = adult, dict(label=name, note=note, source="Bảng giá VinWonders", url=url)
        _cache[slug] = time.monotonic()+ttl, result
        return result


def ticket_reply(text, selected, people):
    if not re.search(r"\b(gia ve|tien ve|ve vao|phi vao|phi tham quan|ve tham quan|ve vin\w*|ve ba na|ve cong|ve cua)\b", text) and not (
            re.search(r"\b(vinwonders|vinpearl|vin wonders)\b", text) and re.search(r"\b(gia|bao nhieu|bao tien)\b", text)):
        return None
    if len(selected) != 1:
        return "Bạn muốn tra vé khu nào? Ví dụ: Giá vé VinWonders Nha Trang.", None
    place = selected[0]
    slug = place["id"]
    from app.services.budget_estimate import HUE_TICKETS, HUE_TICKET_GUIDE
    if slug == "hue":
        for key, amount in HUE_TICKETS.items():
            if preference_text(key).removesuffix(" hue") in text and amount:
                return f"{key.title()} · Vé lẻ người lớn {amount:,} ₫/người.".replace(",", "."), HUE_TICKET_GUIDE
    others = [v for v in place["entertainment"] if not v["name"].startswith("VinWonders")]
    if (slug not in PARKS or not re.search(r"\b(vinwonders|vin wonders|vinpearl|vin pearl)\b", text)
            or (slug == "phu-quoc" and not re.search(r"\b(vinwonders|vin wonders|vinpearl land)\b",text))
            or re.search(r"\b(safari|harbour|cap treo rieng|combo|sau 16|sau 14)\b", text)
            or any(preference_text(v["name"]) in text for v in others)):
        return "Chưa có bảng giá xác minh cho loại vé này. Bạn nên kiểm tra trực tiếp với điểm tham quan.", None
    adult, info = quote(slug)
    reply = info["label"] + "\n" + info["note"]
    if people > 1 and not re.search(r"\b(tre|be|nho|cao tuoi|cm)\b", text):
        reply += f"\nNếu cả {people} người đều dùng vé từ 140 cm: {adult*people:,} ₫.".replace(",", ".")
    return reply, info["url"]
