"""Search areas for accommodation, not hotel inventory or live quotes."""
import re
from urllib.parse import urlencode

from app.services.budget_estimate import daily_costs, PROFILES
from app.services.travel_chat import normalize


AREAS = {
    "nha-trang": ("đường Trần Phú, gần Quảng trường 2/4", "đi bộ ra biển và dạo trung tâm buổi tối"),
    "ha-noi": ("phố cổ, gần hồ Hoàn Kiếm", "đi bộ khám phá phố cổ"),
    "da-nang": ("khu An Thượng, gần biển Mỹ Khê", "tắm biển và tìm quán ăn"),
    "hoi-an": ("Cẩm Phô", "đi bộ vào phố cổ"),
    "da-lat": ("gần chợ Đà Lạt", "dạo chợ đêm và hồ Xuân Hương"),
    "hue": ("đường Lê Lợi, bờ nam sông Hương", "đi dạo ven sông"),
    "phu-quoc": ("Dương Đông", "đi chợ đêm và ăn uống"),
    "ha-long": ("Bãi Cháy", "đi biển và đến khu vui chơi"),
    "ninh-binh": ("Tam Cốc", "đi thuyền và đạp xe"),
    "sapa": ("gần nhà thờ đá Sa Pa", "dạo trung tâm"),
    "ho-chi-minh": ("gần chợ Bến Thành", "khám phá trung tâm"),
    "can-tho": ("gần bến Ninh Kiều", "dạo bờ sông và tìm chuyến tàu đi chợ nổi"),
}

CENTERS = {
    "ha-giang":"thị trấn Đồng Văn", "quy-nhon":"đường Xuân Diệu", "ta-xua":"trung tâm xã Tà Xùa",
    "cao-bang":"phố đi bộ Kim Đồng", "mu-cang-chai":"trung tâm Mù Cang Chải", "ba-be":"bản Pác Ngòi",
    "moc-chau":"trung tâm Mộc Châu", "mai-chau":"bản Lác", "pu-luong":"bản Đôn",
    "phong-nha":"gần bến thuyền Phong Nha", "phu-yen":"ven biển Tuy Hòa", "con-dao":"Côn Sơn",
    "mui-ne":"đường Nguyễn Đình Chiểu", "tay-ninh":"gần Tòa Thánh Tây Ninh", "an-giang":"Châu Đốc",
    "cat-ba":"đường 1/4 Cát Bà", "co-to":"trung tâm Cô Tô", "ly-son":"gần cảng Lý Sơn",
    "buon-ma-thuot":"gần Ngã Sáu", "lai-chau":"trung tâm Lai Châu", "dien-bien":"Điện Biên Phủ",
    "lang-son":"gần chợ Đông Kinh", "bac-ninh":"trung tâm Bắc Ninh", "hung-yen":"Phố Hiến",
    "nghe-an":"Cửa Lò", "ha-tinh":"biển Thiên Cầm", "dong-thap":"Sa Đéc",
    "ca-mau":"trung tâm Cà Mau", "vinh-long":"gần bến phà An Bình", "dong-nai":"Nam Cát Tiên",
}

STAY = re.compile(r"\b(dat phong|thue phong|gia phong|phong doi|phong don|khach san|homestay|resort|luu tru|cho o|ngu o dau|nen o dau|nha nghi|hotel)\b")
RATE = re.compile(r"\b(\d{1,4})\s*(k|nghin|ngan|trieu|tr)\b")


def lodging(q, selected, facts):
    text = normalize(q.message)
    previous = normalize(q.history[-1].question) if q.history else ""
    followup = re.search(r"\b(re hon|yen tinh|gan bien|gia bao nhieu|\d+ dem|\d+ nguoi|tiet kiem)\b",text) or RATE.search(text)
    if not STAY.search(text) and not (STAY.search(previous) and followup and not re.search(r"\b(lich trinh|chi phi|thoi tiet|an gi)\b",text)):
        return None
    if len(selected) != 1:
        return "Bạn muốn tìm phòng ở điểm đến nào và dự chi bao nhiêu mỗi đêm?", None
    place = selected[0]
    slug, city = place["id"], place["name"]
    area, reason = AREAS.get(slug,(CENTERS.get(slug,city), "lấy làm điểm xuất phát cho chuyến đi"))
    other = ""
    if slug == "nha-trang":
        north = ("đường Phạm Văn Đồng, gần Hòn Chồng", "ở gần biển phía bắc và ghé Tháp Bà Ponagar")
        if re.search(r"\b(yen tinh|hon chong|thap ba|xa trung tam)\b", text):
            (area,reason),north = north,(area,reason)
        other = f"\nNếu muốn {north[1]}, bạn có thể chọn {north[0]}."
    people = facts.get("people",1)
    rooms = (people+1)//2
    price = daily_costs(slug,people)["lodging"]
    dates = re.findall(r"\b(\d{1,2}) dem\b",previous+" "+text)
    nights = int(dates[-1]) if dates else max(0,facts.get("days",1)-1)
    def money(n):
        return f"{n:,}".replace(",", ".")+" ₫"
    reply = f"Ở {city}, mình gợi ý tìm phòng tại {area} để tiện {reason}.{other}"
    if "people" in facts:
        reply += f"\nVới {people} người, thử tìm {rooms} phòng"+(" cho 2 khách (một giường đôi hoặc hai giường đơn)" if people==2 else " (tối đa 2 khách/phòng)")
    else:
        reply += "\nVới một phòng cho 1–2 khách"
    reply += f", dự trù {money(price)}/đêm"
    if nights:
        reply += f", khoảng {money(price*nights)} cho {nights} đêm"
    reply += ". Đây là mức dự toán"+(" chung" if slug not in PROFILES else "")+", chưa kiểm tra giá hay phòng trống theo ngày."
    rate = RATE.search(text)
    if rate and ("dem" in text or "phong" in text or not STAY.search(text)):
        cap = int(rate[1])*(1000000 if rate[2].startswith("tr") else 1000)
        if cap < price // rooms:
            reply += "\nĐể giảm chi phí, thử lọc nhà nghỉ hoặc homestay ở các đường phía trong, bỏ tùy chọn phòng hướng biển."
        reply += f"\nBạn muốn giữ mức {money(cap)} cho mỗi phòng hay cả nhóm mỗi đêm?"
    elif not nights:
        reply += "\nBạn ở mấy đêm và muốn chi tối đa bao nhiêu mỗi đêm?"
    url = "https://www.google.com/maps/search/?"+urlencode({"api":1,"query":f"Khách sạn {area}, {city}, Việt Nam"})
    return reply,url
