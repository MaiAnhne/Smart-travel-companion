import json
import re
import unicodedata
from hashlib import sha256

from fastapi import APIRouter, Query
from fastapi.responses import StreamingResponse

from app.services.mysql import mysql_cursor, mysql_enabled
from app.services.photos import landscape_photo
from app.services.itinerary_catalog import LOCAL_MEALS, itinerary_stops
from app.services.entertainment import entertainment
from app.services.budget_estimate import PROFILES, daily_costs
from app.services.search_cache import cached_search
from app.services.travel_chat import Question, Quiz, answer, recommend

router = APIRouter(prefix="/destinations", tags=["Destinations"])

# The planning notes are independent of the linked articles and their photos.
_GUIDES = "https://vietnam.travel/"
_PROVINCES = {
    "Đà Nẵng": ("da-nang", "hoi-an"),
    "Lâm Đồng": ("da-lat", "mui-ne"),
    "Quảng Ninh": ("ha-long", "co-to"),
    "Lào Cai": ("sapa", "mu-cang-chai"),
    "Tuyên Quang": ("ha-giang",),
    "Gia Lai": ("quy-nhon",),
    "Khánh Hòa": ("nha-trang",),
    "An Giang": ("an-giang", "phu-quoc"),
    "Sơn La": ("ta-xua", "moc-chau"),
    "Thái Nguyên": ("ba-be",),
    "Phú Thọ": ("mai-chau",),
    "Thanh Hóa": ("pu-luong",),
    "Quảng Trị": ("phong-nha",),
    "Đắk Lắk": ("phu-yen", "buon-ma-thuot"),
    "Hồ Chí Minh": ("ho-chi-minh", "con-dao"),
    "Hải Phòng": ("cat-ba",),
    "Quảng Ngãi": ("ly-son",),
}
_PROVINCE_BY_ID = {slug: province for province, ids in _PROVINCES.items() for slug in ids}
_PLACES = (
    ("hoi-an", "Hội An", "Biển", "2–3",
     "Ghé biển Cửa Đại, đi xe đạp và dành một buổi khám phá phố cổ.",
     "place-to-go/central-vietnam/hoi-an/"),
    ("da-lat", "Đà Lạt", "Cao nguyên", "3–4",
     "Dạo quanh hồ Tuyền Lâm và dành một buổi sáng tham quan đồi thông.",
     "place-to-go/south-central-coast-central-highlands/dalat/"),
    ("ha-long", "Hạ Long", "Vịnh biển", "2",
     "Dành một ngày khám phá vịnh và chọn chỗ nghỉ gần bờ biển.",
     "place-to-go/red-river-delta/ha-long/"),
    ("ha-noi", "Hà Nội", "Thủ đô", "2–3",
     "Ghé Lăng Chủ tịch Hồ Chí Minh, thăm Văn Miếu rồi dạo phố cổ bên hồ Hoàn Kiếm.",
     "place-to-go/red-river-delta/ha-noi/"),
    ("ninh-binh", "Ninh Bình", "Sông núi", "2–3",
     "Đi thuyền ở Tràng An và đạp xe qua các cánh đồng quanh Tam Cốc.",
     "place-to-go/red-river-delta/ninh-binh/"),
    ("sapa", "Sa Pa", "Miền núi", "3–4",
     "Lên lịch đi bộ qua các bản làng và ngắm ruộng bậc thang Mường Hoa.",
     "place-to-go/northern-midlands-mountains/sapa/"),
    ("hue", "Huế", "Di sản", "2–3",
     "Qua Ngọ Môn vào Đại Nội, ghé chùa Thiên Mụ rồi dạo bên sông Hương.",
     "place-to-go/north-central-coast/hue/"),
    ("da-nang", "Đà Nẵng", "Bán đảo", "3–4",
     "Kết hợp bãi Mỹ Khê với một buổi khám phá bán đảo Sơn Trà.",
     "place-to-go/south-central-coast-central-highlands/da-nang/"),
    ("nha-trang", "Nha Trang", "Vịnh biển", "3–4",
     "Dành một ngày khám phá vịnh và dành buổi tối thưởng thức hải sản.",
     "place-to-go/south-central-coast-central-highlands/nha-trang/"),
    ("phu-quoc", "Phú Quốc", "Biển đảo", "3–4",
     "Tắm biển, tìm một điểm ngắm hoàng hôn và ghé chợ đêm Dương Đông.",
     "place-to-go/mekong-delta/phu-quoc/"),
    ("ha-giang", "Hà Giang", "Miền núi", "3–4",
     "Lên lịch qua cao nguyên đá Đồng Văn, đèo Mã Pí Lèng và sông Nho Quế.",
     "place-to-go/northern-midlands-mountains/ha-giang/"),
    ("quy-nhon", "Quy Nhơn", "Biển đảo", "2–3",
     "Dành thời gian đi dọc Eo Gió và nghỉ bên bãi Kỳ Co.",
     "things-to-do/binh-dinh-where-surf-meets-soul/"),
    ("can-tho", "Cần Thơ", "Sông nước", "2–3",
     "Ra chợ nổi Cái Răng buổi sáng, sau đó ghé vườn trái cây.",
     "place-to-go/mekong-delta/can-tho/"),
    ("ta-xua", "Tà Xùa", "Miền núi", "2–3",
     "Đón bình minh trên Đỉnh Gió và ngắm các dãy núi từ Sống lưng Khủng Long.",
     "vi/place-to-go/northern-midlands-mountains/son-la/"),
    ("cao-bang", "Cao Bằng", "Sông núi", "3–4",
     "Dành một ngày cho thác Bản Giốc và động Ngườm Ngao, rồi lên lịch riêng để ghé Pác Bó.",
     "place-to-go/northern-midlands-mountains/cao-bang/"),
    ("mu-cang-chai", "Mù Cang Chải", "Miền núi", "2–3",
     "Ngắm ruộng bậc thang ở La Pán Tẩn và dừng chân trên đèo Khau Phạ.",
     "things-to-do/4-things-youll-love-about-mu-cang-chai/"),
    ("ba-be", "Hồ Ba Bể", "Sông núi", "2–3",
     "Đi thuyền qua mặt hồ giữa núi đá và dành một buổi dạo bản Pác Ngòi.",
     "place-to-go/northern-midlands-mountains/thai-nguyen/"),
    ("moc-chau", "Mộc Châu", "Cao nguyên", "2–3",
     "Ghé thác Dải Yếm, dạo đồi chè và dành một buổi đi bộ trong rừng thông Bản Áng.",
     "vi/place-to-go/northern-midlands-mountains/son-la/"),
    ("mai-chau", "Mai Châu", "Miền núi", "2–3",
     "Đạp xe qua những thửa ruộng quanh bản Lác và ghé bản Pom Coọng.",
     "place-to-go/northern-midlands-mountains/mai-chau/"),
    ("pu-luong", "Pù Luông", "Miền núi", "2–3",
     "Đi bộ qua ruộng bậc thang bản Đôn và ghé những guồng nước bên suối Chàm.",
     "vi/things-to-do/pu-luong-thanh-hoa-hidden-paradise/"),
    ("phong-nha", "Phong Nha", "Sông núi", "2–3",
     "Đi thuyền trên sông Son vào động Phong Nha và dành một buổi cho động Thiên Đường.",
     "vi/things-to-do/complete-guide-phong-nha/"),
    ("phu-yen", "Phú Yên", "Biển", "2–3",
     "Ngắm các cột đá bazan ở Gành Đá Đĩa, rồi men theo bờ biển tới Bãi Xép.",
     "vi/place-to-go/south-central-coast-central-highlands/phu-yen/"),
    ("con-dao", "Côn Đảo", "Biển đảo", "3–4",
     "Dạo biển Đầm Trầu, ghé Bảo tàng Côn Đảo và khám phá rừng trên đảo Côn Sơn.",
     "place-to-go/southeastern-vietnam/con-dao/"),
    ("mui-ne", "Mũi Né", "Biển", "2–3",
     "Ngắm đồi cát gần sáng, đi dọc Suối Tiên rồi ghé làng chài.",
     "things-to-do/wind-sand-and-sea-mui-nes-must-do-list/"),
    ("tay-ninh", "Tây Ninh", "Miền núi", "1–2",
     "Dành một buổi ở núi Bà Đen và ghé Tòa Thánh Tây Ninh.",
     "place-to-go/southeastern-vietnam/tay-ninh/"),
    ("ho-chi-minh", "TP. Hồ Chí Minh", "Đô thị", "2–3",
     "Dạo quanh Bưu điện Trung tâm, ghé Dinh Độc Lập và khám phá các hàng quán quanh chợ Bến Thành.",
     "place-to-go/southeastern-vietnam/ho-chi-minh-city/"),
    ("an-giang", "An Giang", "Sông nước", "2–3",
     "Đi xuồng qua rừng tràm Trà Sư và dành một buổi khám phá khu vực núi Sam.",
     "vi/place-to-go/mekong-delta/an-giang/"),
    ("cat-ba", "Cát Bà", "Biển đảo", "2–3",
     "Dành một ngày trên vịnh Lan Hạ và đi bộ trong Vườn quốc gia Cát Bà.",
     "things-to-do/lan-ha-bay-gliding-through-emerald-waters/"),
    ("co-to", "Cô Tô", "Biển đảo", "2–3",
     "Dạo bãi đá Cầu Mỵ, tắm biển ở Hồng Vàn và ngắm đảo từ hải đăng Cô Tô.",
     "vi/things-to-do/co-island-pristine-beauty-northeast-vietnam/"),
    ("ly-son", "Lý Sơn", "Biển đảo", "2–3",
     "Ngắm Cổng Tò Vò lúc chiều xuống, lên núi Thới Lới và dành một buổi ở đảo Bé.",
     "vi/things-to-do/visit-ly-son-island-for-pristine-beaches-and-more/"),
    ("buon-ma-thuot", "Buôn Ma Thuột", "Cao nguyên", "2–3",
     "Khám phá văn hóa cà phê trong thành phố và dành một buổi đi thác Dray Nur.",
     "vi/place-to-go/south-central-coast-central-highlands/dak-lak/"),
    ("lai-chau", "Lai Châu", "Miền núi", "2–3",
     "Qua đèo Ô Quy Hồ, ghé bản người Lự và khám phá hang động ở Tam Đường.",
     "vi/place-to-go/northern-midlands-mountains/lai-chau/"),
    ("dien-bien", "Điện Biên", "Di sản", "2–3",
     "Tìm hiểu chiến dịch Điện Biên Phủ ở đồi A1 và ngắm thung lũng Mường Thanh.",
     "vi/place-to-go/northern-midlands-mountains/dien-bien/"),
    ("lang-son", "Lạng Sơn", "Miền núi", "2–3",
     "Khám phá động Tam Thanh, đi chợ Đông Kinh và dành một buổi lên Mẫu Sơn.",
     "vi/place-to-go/northern-midlands-mountains/lang-son/"),
    ("bac-ninh", "Bắc Ninh", "Di sản", "2",
     "Ghé làng tranh Đông Hồ và tìm hiểu kiến trúc chùa cổ vùng Kinh Bắc.",
     "vi/place-to-go/red-river-delta/bac-ninh/"),
    ("hung-yen", "Hưng Yên", "Di sản", "2",
     "Đi bộ quanh Phố Hiến, ghé chùa Chuông và Văn miếu Xích Đằng.",
     "vi/place-to-go/red-river-delta/hung-yen/"),
    ("nghe-an", "Nghệ An", "Biển", "2–3",
     "Thăm quê Bác ở Kim Liên rồi về Cửa Lò đón bình minh trên biển.",
     "vi/place-to-go/north-central-coast/nghe-an/"),
    ("ha-tinh", "Hà Tĩnh", "Biển", "2–3",
     "Dạo biển Thiên Cầm và tìm hiểu văn hóa xứ Nghệ tại quê hương Nguyễn Du.",
     "vi/place-to-go/north-central-coast/ha-tinh/"),
    ("dong-thap", "Đồng Tháp", "Sông nước", "2–3",
     "Ngắm hoa Sa Đéc, ghé nhà cổ bên sông và dành riêng một buổi cho Tràm Chim.",
     "vi/place-to-go/mekong-delta/dong-thap/"),
    ("ca-mau", "Cà Mau", "Sông nước", "3–4",
     "Đến Đất Mũi, khám phá rừng ngập mặn và tìm hiểu đời sống vùng U Minh Hạ.",
     "vi/place-to-go/mekong-delta/ca-mau/"),
    ("vinh-long", "Vĩnh Long", "Sông nước", "2–3",
     "Ghé vườn trái cây trên cù lao An Bình và khám phá văn hóa Khmer quanh ao Bà Om.",
     "vi/place-to-go/mekong-delta/vinh-long/"),
    ("dong-nai", "Đồng Nai", "Thiên nhiên", "2–3",
     "Khám phá rừng Cát Tiên, ngắm hồ Trị An và dành một ngày cho núi Chứa Chan.",
     "vi/place-to-go/southeastern-vietnam/dong-nai/"),
)


_HIGHLIGHTS = {
    "lai-chau": ["Đèo Ô Quy Hồ", "Bản Hon", "Động Tiên Sơn Lai Châu"],
    "dien-bien": ["Đồi A1", "Hầm Đờ Cát", "Tượng đài Chiến thắng Điện Biên Phủ"],
    "lang-son": ["Động Tam Thanh", "Chợ Đông Kinh", "Núi Mẫu Sơn"],
    "bac-ninh": ["Chùa Dâu", "Làng tranh Đông Hồ", "Chùa Bổ Đà"],
    "hung-yen": ["Phố Hiến", "Chùa Chuông Hưng Yên", "Văn miếu Xích Đằng"],
    "nghe-an": ["Biển Cửa Lò", "Khu di tích Kim Liên", "Quảng trường Hồ Chí Minh ở Vinh"],
    "ha-tinh": ["Biển Thiên Cầm", "Ngã ba Đồng Lộc", "Khu lưu niệm Nguyễn Du"],
    "dong-thap": ["Làng hoa Sa Đéc", "Nhà cổ Huỳnh Thủy Lê", "Vườn quốc gia Tràm Chim"],
    "ca-mau": ["Mũi Cà Mau", "Vườn quốc gia U Minh Hạ", "Đầm Thị Tường", "Khu du lịch Khai Long"],
    "vinh-long": ["Cù lao An Bình", "Văn Thánh Miếu Vĩnh Long", "Ao Bà Om"],
    "dong-nai": ["Vườn quốc gia Cát Tiên", "Hồ Trị An", "Núi Chứa Chan"],
    "hoi-an": ["Bãi biển Cửa Đại", "Phố cổ Hội An", "Chùa Cầu", "Làng rau Trà Quế"],
    "da-lat": ["Hồ Tuyền Lâm", "Hồ Xuân Hương", "Đồi Thiên Phúc Đức"],
    "ha-long": ["Vịnh Hạ Long", "Hang Sửng Sốt", "Đảo Ti Tốp"],
    "ha-noi": [
        "Lăng Chủ tịch Hồ Chí Minh", "Văn Miếu – Quốc Tử Giám", "Hồ Hoàn Kiếm",
        "Phố cổ Hà Nội", "Hồ Tây", "Hoàng thành Thăng Long", "Chùa Một Cột", "Di tích Nhà tù Hỏa Lò",
    ],
    "ninh-binh": ["Tràng An", "Tam Cốc", "Hang Múa"],
    "sapa": ["Thung lũng Mường Hoa", "Tả Van", "Fansipan"],
    "hue": ["Đại Nội Huế", "Chùa Thiên Mụ", "Sông Hương", "Đầm Lập An"],
    "da-nang": ["Bãi biển Mỹ Khê", "Bán đảo Sơn Trà", "Cầu Rồng", "Sông Hàn"],
    "nha-trang": ["Vịnh Nha Trang", "Hòn Mun", "Tháp Bà Ponagar"],
    "phu-quoc": ["Bãi Sao", "Quần đảo An Thới", "Chợ đêm Dương Đông"],
    "ha-giang": ["Cao nguyên đá Đồng Văn", "Đèo Mã Pí Lèng", "Sông Nho Quế"],
    "quy-nhon": ["Eo Gió", "Kỳ Co", "Cù Lao Xanh"],
    "can-tho": ["Chợ nổi Cái Răng", "Cồn Sơn", "Bến Ninh Kiều"],
    "ta-xua": ["Sống lưng Khủng Long Tà Xùa", "Đỉnh Gió", "Háng Đồng"],
    "cao-bang": ["Thác Bản Giốc", "Động Ngườm Ngao", "Khu di tích Pác Bó"],
    "mu-cang-chai": ["Ruộng bậc thang La Pán Tẩn", "Đèo Khau Phạ", "Bản Lìm Mông"],
    "ba-be": ["Hồ Ba Bể", "Bản Pác Ngòi", "Động Puông"],
    "moc-chau": ["Thác Dải Yếm", "Đồi chè Mộc Châu", "Rừng thông Bản Áng"],
    "mai-chau": ["Bản Lác", "Bản Pom Coọng", "Hang Chiều"],
    "pu-luong": ["Bản Đôn", "Bản Kho Mường", "Suối Chàm"],
    "phong-nha": ["Động Phong Nha", "Sông Son", "Động Thiên Đường"],
    "phu-yen": ["Gành Đá Đĩa", "Bãi Xép", "Hải đăng Đại Lãnh"],
    "con-dao": ["Bãi Đầm Trầu", "Vườn quốc gia Côn Đảo", "Bảo tàng Côn Đảo"],
    "mui-ne": ["Đồi Cát Bay", "Suối Tiên", "Làng chài Mũi Né"],
    "tay-ninh": ["Núi Bà Đen", "Chùa Bà", "Tòa Thánh Tây Ninh"],
    "ho-chi-minh": ["Bưu điện Trung tâm Sài Gòn", "Dinh Độc Lập", "Chợ Bến Thành"],
    "an-giang": ["Rừng tràm Trà Sư", "Miếu Bà Chúa Xứ Núi Sam", "Chợ Châu Đốc"],
    "cat-ba": ["Vịnh Lan Hạ", "Vườn quốc gia Cát Bà", "Làng Việt Hải"],
    "co-to": ["Bãi đá Cầu Mỵ", "Bãi Hồng Vàn", "Hải đăng Cô Tô", "Âu cảng Cô Tô"],
    "ly-son": ["Cổng Tò Vò", "Núi Thới Lới", "Đảo Bé"],
    "buon-ma-thuot": ["Thác Dray Nur", "Bảo tàng Thế giới Cà phê", "Buôn Ako Dhông"],
}


def seed_destinations():
    return [
        {
            "id": slug,
            "name": name,
            "province": _PROVINCE_BY_ID.get(slug, name),
            "entertainment": entertainment(slug),
            "category": category,
            "days": days,
            "description": note,
            "guide_url": f"{_GUIDES}{path}",
            "highlights": _HIGHLIGHTS[slug],
            "photo": landscape_photo(slug),
        }
        for slug, name, category, days, note, path in _PLACES
    ]


def get_destination(slug):
    if mysql_enabled():
        with mysql_cursor() as cursor:
            cursor.execute("SELECT document FROM destinations WHERE id = %s", (slug,))
            row = cursor.fetchone()
        return json.loads(row["document"]) if row else None
    return next((place for place in seed_destinations() if place["id"] == slug), None)


def _fold(value):
    decomposed = unicodedata.normalize("NFD", value.casefold()).replace("đ", "d")
    return "".join(character for character in decomposed if not unicodedata.combining(character))


def _terms(value):
    return re.findall(r"[^\W_]+", _fold(value))


def _matches_prefix(value, words):
    terms = _terms(value)
    width = len(words)
    return any(
        terms[start:start + width - 1] == words[:-1]
        and terms[start + width - 1].startswith(words[-1])
        for start in range(len(terms) - width + 1)
    )


def _search_destinations(words):
    if mysql_enabled():
        with mysql_cursor() as cursor:
            cursor.execute("SELECT document FROM destinations ORDER BY position, id")
            places = [json.loads(row["document"]) for row in cursor.fetchall()]
    else:
        places = seed_destinations()
    if not words:
        return places
    province = [place for place in places if _terms(place["province"]) == words]
    if province:
        return sorted(province, key=lambda place: _terms(place["name"]) != words)
    exact = [place for place in places if _terms(place["name"]) == words]
    if exact:
        return exact
    names = [place for place in places if _matches_prefix(place["name"], words)]
    if names or (len(words) == 1 and len(words[0]) == 1):
        return names
    return [
        place for place in places
        if any(_matches_prefix(label, words) for label in [place["province"], place["category"], *place["highlights"]])
        or any(_matches_prefix(label, words) for venue in place.get("entertainment", [])
               for label in [venue["name"], *venue["aliases"]])
    ]


@router.post("/quiz")
def destination_quiz(quiz: Quiz):
    return recommend(quiz, seed_destinations())


@router.post("/chat")
def travel_chat(question: Question):
    if question.stream:
        from app.services.chat_stream import events
        return StreamingResponse(events(question, seed_destinations()), media_type="application/x-ndjson",
                                 headers={"Cache-Control":"no-store", "X-Accel-Buffering":"no"})
    return answer(question, seed_destinations())


@router.get("")
def list_destinations(q: str = Query(default="", max_length=100)):
    words = _terms(q)
    aliases = {
        ("hanoi",): ["ha", "noi"],
        ("sapa",): ["sa", "pa"],
        ("sai", "gon"): ["tp", "ho", "chi", "minh"],
    }
    words = aliases.get(tuple(words), words)
    revision = json.dumps(seed_destinations(), sort_keys=True)
    digest = sha256(f"{revision}\n{' '.join(words)}".encode()).hexdigest()
    places = cached_search(f"destinations:v5:{digest}", lambda: _search_destinations(words))
    return {"places": [
        {
            **place,
            "visit_notes": {
                stop.place: stop.suggestion for stop in itinerary_stops(place, "")[0]
                if stop.place in place["highlights"]
            },
            "specialties": [stop.place for stop in LOCAL_MEALS.get(place["id"], ())],
            "specialty_notes": {stop.place: stop.suggestion for stop in LOCAL_MEALS.get(place["id"], ())},
            "daily_rates": {
                **daily_costs(place["id"], 1),
                "general": place["id"] not in PROFILES,
            },
        }
        for place in places
    ]}
