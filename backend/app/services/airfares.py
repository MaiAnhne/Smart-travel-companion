"""Public economy fares, not seat availability. Only fetch known airline routes."""
import html
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from time import monotonic

import httpx

AIRPORTS = {
    "ha-noi": ("HAN","hanoi","Hà Nội"),
    "ho-chi-minh": ("SGN","ho-chi-minh-city","TP. Hồ Chí Minh"),
    "nha-trang": ("CXR","nha-trang","Nha Trang"),
    "da-nang": ("DAD","da-nang","Đà Nẵng"),
    "hue": ("HUI","hue","Huế"),
    "phu-quoc": ("PQC","phu-quoc","Phú Quốc"),
    "da-lat": ("DLI","da-lat","Đà Lạt"),
}
ALIASES = {**{key.replace("-", " "):key for key in AIRPORTS},
           **{v[0].lower():k for k,v in AIRPORTS.items()},
           "tp ho chi minh":"ho-chi-minh","sai gon":"ho-chi-minh","tphcm":"ho-chi-minh",
           "hcm":"ho-chi-minh","tp hcm":"ho-chi-minh","hanoi":"ha-noi"}
_cache = {}
_pool = ThreadPoolExecutor(max_workers=4)


def parse_fares(page, origin, dest):
    prices = {}
    for row in re.findall(r"<tr\b[^>]*>(.*?)</tr>",page,re.S|re.I):
        text = " ".join(html.unescape(re.sub("<[^>]+>", " ", row)).split())
        if re.findall(r"\(([A-Z]{3})\)",text) != [origin,dest]:
            continue
        match = re.search(r"One-way\s*/\s*Economy Depart: (\d{2}/\d{2}/\d{4}) From (\d{1,3}(?:[.,]\d{3})+) VND\b",text)
        if match:
            day = datetime.strptime(match[1],"%d/%m/%Y").date()
            amount = int(re.sub(r"\D","",match[2]))
            if 0 < amount < 100_000_000:
                prices[day] = min(prices.get(day,amount),amount)
    return prices


def fetch(start,end):
    code,a,_ = AIRPORTS[start]
    target,b,_ = AIRPORTS[end]
    url = f"https://www.vietnamairlines.com/en-vn/flights-from-{a}-to-{b}"
    if url in _cache and monotonic() < _cache[url][0]:
        return _cache[url][1]
    try:
        response = httpx.get(url,timeout=5,follow_redirects=False)
        response.raise_for_status()
        prices = parse_fares(response.text,code,target)
    except (httpx.HTTPError,ValueError):
        prices = {}
    stamp = datetime.now(timezone(timedelta(hours=7))).strftime("%H:%M %d/%m/%Y")
    result = prices,url,stamp
    _cache[url] = monotonic() + (1800 if prices else 120),result
    return result


def lookup(origin,destination,departure,days):
    if isinstance(departure,str):
        departure = date.fromisoformat(departure)
    back = departure + timedelta(days=days-1) if departure else None
    legs = [(origin,destination,departure),(destination,origin,back)]
    jobs = [_pool.submit(fetch,a,b) for a,b,_ in legs]
    sources, amounts = [], []
    for (a,b,day),job in zip(legs,jobs):
        prices,url,stamp = job.result()
        label = f"{AIRPORTS[a][0]} → {AIRPORTS[b][0]}"
        if day:
            label += day.strftime(" · %d/%m/%Y")
        if day in prices:
            amounts.append(prices[day])
            note = f"Từ {prices[day]:,} ₫/người".replace(",",".")
        elif not prices:
            note = "Chưa đọc được bảng giá"
        elif day:
            note = "Chưa có giá công khai đúng ngày"
        else:
            sample = min(prices,key=prices.get)
            note = f"Ví dụ {sample:%d/%m/%Y} từ {prices[sample]:,} ₫/người".replace(",",".")
        sources.append(dict(label=label,note=f"{note} · tra lúc {stamp} (giờ VN).",
                            source="Vietnam Airlines",url=url))
    return (sum(amounts) if len(amounts)==2 else None),sources
