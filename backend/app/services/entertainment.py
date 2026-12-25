"""Optional leisure stops. Coordinates indicate the venue area, not the entrance."""

# slug -> (name, nearby coordinates, search aliases, visit suggestion)
VENUES = {
    "nha-trang": [
        ("VinWonders Nha Trang", (12.219, 109.243), ["Vinpearl Nha Trang", "Vin Pearl Nha Trang", "Vinpearl Land Nha Trang", "Vin Wonders Nha Trang"],
         "Dành phần lớn ngày trên đảo Hòn Tre cho công viên nước và trò chơi. Kiểm tra giờ cáp treo và vé trước khi đi."),
        ("Vinpearl Harbour Nha Trang", (12.22, 109.239), ["Vin Pearl Harbour"],
         "Đi dạo khu phố thương mại bên bến cảng Hòn Tre, xem lịch biểu diễn trước khi đi."),
    ],
    "phu-quoc": [
        ("VinWonders Phú Quốc", (10.342, 103.856), ["Vinpearl Land Phú Quốc", "Vin Wonders Phú Quốc"],
         "Chọn khu trò chơi và thủy cung, dành thời gian di chuyển tới bắc đảo."),
        ("Vinpearl Safari Phú Quốc", (10.337, 103.891), ["Safari Phú Quốc"],
         "Khám phá vườn thú và kiểm tra lịch xe tham quan khu bán hoang dã."),
        ("Sun World Hòn Thơm", (9.955, 104.017), ["Aquatopia"],
         "Kiểm tra lịch cáp treo và thời tiết trước khi ghé công viên nước trên đảo."),
    ],
    "ha-long": [
        ("Dragon Park Hạ Long", (20.952, 107.047), ["Sun World Hạ Long", "Công viên Rồng"],
         "Thử trò chơi tại Bãi Cháy, xem giới hạn chiều cao của từng trò."),
        ("Typhoon Water Park Hạ Long", (20.951, 107.043), ["Công viên nước Hạ Long"],
         "Kiểm tra lịch mở cửa theo mùa và chuẩn bị đồ bơi."),
    ],
    "hoi-an": [
        ("VinWonders Nam Hội An", (15.79, 108.413), ["Vinpearl Nam Hội An", "Vin Wonders Nam Hội An"],
         "Kết hợp River Safari, trải nghiệm làng nghề và khu trò chơi."),
    ],
    "da-nang": [
        ("Sun World Bà Nà Hills", (15.996, 107.989), ["Bà Nà", "Cầu Vàng", "Fantasy Park"],
         "Đi cáp treo lên Bà Nà, ghé Cầu Vàng và khu vui chơi Fantasy Park."),
    ],
    "ha-noi": [
        ("Thủy cung Vinpearl Aquarium Times City", (20.995, 105.868), ["Thủy cung Times City"],
         "Dạo đường hầm thủy cung, xem lịch cho cá ăn trước khi tới."),
        ("VinKE Times City", (20.995, 105.869), ["Vin KE"],
         "Chọn trò chơi vận động và hoạt động hướng nghiệp cho trẻ em."),
    ],
    "ho-chi-minh": [
        ("Công viên nước Đầm Sen", (10.769, 106.636), ["Đầm Sen Nước"],
         "Chọn hồ tạo sóng hoặc đường trượt theo độ tuổi và chiều cao."),
        ("Khu du lịch văn hóa Suối Tiên", (10.866, 106.802), ["Suối Tiên"],
         "Chọn trò chơi và khu trải nghiệm phù hợp với gia đình."),
    ],
    "nghe-an": [
        ("VinWonders Cửa Hội", (18.776, 105.749), ["Vin Wonders Cửa Hội"],
         "Xem lịch hoạt động của khu trò chơi và cáp treo ra đảo Hòn Ngư."),
    ],
}


def entertainment(slug):
    return [
        {"name": name, "point": point, "aliases": aliases, "suggestion": suggestion}
        for name, point, aliases, suggestion in VENUES.get(slug, ())
    ]
