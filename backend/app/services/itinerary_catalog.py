import re
import unicodedata
from app.services.entertainment import entertainment
from dataclasses import dataclass


@dataclass(frozen=True)
class Stop:
    place: str
    suggestion: str
    tags: tuple[str, ...] = ()


# Đà Nẵng: https://vietnam.travel/vi/node/1844
DA_NANG_VISITS = (
    Stop("Bãi biển Mỹ Khê", "Dạo bãi biển và tắm ở khu vực được phép nếu điều kiện phù hợp.", ("beach",)),
    Stop("Bán đảo Sơn Trà", "Ngắm biển từ bán đảo và ghé khu vực chùa Linh Ứng.", ("nature",)),
    Stop("Sông Hàn", "Dạo ven sông và chụp ảnh các cây cầu.", ("relax",)),
    Stop("Bãi biển Phạm Văn Đồng", "Nghỉ bên bờ biển hoặc dạo dọc bãi cát.", ("beach",)),
    Stop("Ngũ Hành Sơn", "Tham quan cảnh quan và các điểm di tích trong khu danh thắng.", ("nature", "culture", "hike")),
    Stop("Cầu Rồng", "Ghé khu vực đầu cầu để ngắm kiến trúc và cảnh sông Hàn.", ("culture", "relax")),
)
DA_NANG_MEALS = (
    Stop("Mì Quảng gà", "Thử mì Quảng gà với rau sống và bánh tráng nướng.", ("daytime",)),
    Stop("Bánh tráng cuốn thịt heo", "Cuốn thịt heo với rau sống. Mắm nêm truyền thống làm từ cá.", ("fish-sauce",)),
    Stop("Bánh xèo tôm", "Thử bánh xèo nhân tôm cuốn rau sống.", ("seafood",)),
    Stop("Hải sản nướng", "Chọn hải sản theo mùa và hỏi giá theo phần trước khi gọi.", ("seafood",)),
)

# https://vietnam.travel/vi/things-to-do/11-must-see-attractions-ha-noi/
# https://vietnam.travel/things-to-do/hanoi-six-heritage-sites/
HA_NOI_VISITS = (
    Stop("Lăng Chủ tịch Hồ Chí Minh", "Ghé Quảng trường Ba Đình và kiểm tra lịch viếng Lăng chính thức trước khi đi.", ("culture", "morning")),
    Stop("Văn Miếu – Quốc Tử Giám", "Đi qua các sân và ghé khu bia tiến sĩ.", ("culture",)),
    Stop("Hoàng thành Thăng Long", "Ghé Đoan Môn và xem phần trưng bày khảo cổ.", ("culture",)),
    Stop("Bảo tàng Dân tộc học Việt Nam", "Xem trưng bày và dạo khu nhà truyền thống ngoài trời.", ("culture", "relax")),
    Stop("Di tích Nhà tù Hỏa Lò", "Dành thời gian đọc các câu chuyện và tư liệu lịch sử.", ("culture",)),
    Stop("Bảo tàng Phụ nữ Việt Nam", "Khám phá các trưng bày về đời sống, trang phục và lịch sử.", ("culture",)),
    Stop("Nhà hát Lớn Hà Nội", "Dạo quanh quảng trường và ngắm mặt tiền nhà hát.", ("culture", "relax")),
    Stop("Chùa Một Cột", "Ghé khu chùa để xem kiến trúc trên hồ sen.", ("culture",)),
    Stop("Nhà thờ Lớn Hà Nội", "Ngắm kiến trúc từ quảng trường phía trước nhà thờ.", ("culture", "relax")),
    Stop("Bảo tàng Mỹ thuật Việt Nam", "Xem trưng bày tranh, tượng và mỹ thuật truyền thống.", ("culture",)),
    Stop("Nhà hát Múa rối nước Thăng Long", "Xem múa rối nước nếu có suất biểu diễn phù hợp với lịch.", ("culture",)),
    Stop("Đền Voi Phục", "Ghé di tích và tìm hiểu câu chuyện về một trong Thăng Long tứ trấn.", ("culture",)),
)

# https://vietnam.travel/vi/things-to-do/10-must-try-hanoi-dishes/
# https://vietnam.travel/things-to-do/ha-noi-food-guide-best-street-food-dishes-sample/
HA_NOI_MEALS = (
    Stop("Phở bò Hà Nội", "Thử phở bò nước dùng trong, ăn với hành thơm và quẩy nếu thích."),
    Stop("Bún chả Hà Nội", "Dùng bún với chả nướng, rau thơm và nước chấm. Hỏi về nước mắm nếu cần tránh cá.", ("seafood",)),
    Stop("Bánh cuốn Thanh Trì", "Thử bánh cuốn mỏng, ăn kèm hành phi và nước chấm.", ("seafood",)),
    Stop("Chả cá Hà Nội", "Thử cá áp chảo với thì là, hành và bún.", ("seafood",)),
    Stop("Bún thang", "Thử bún với gà xé, trứng thái sợi và giò lụa.", ("seafood",)),
    Stop("Bún đậu mắm tôm", "Thử bún ép với đậu rán, rau thơm và mắm tôm.", ("seafood",)),
    Stop("Mì vằn thắn Hà Nội", "Thử mì với hoành thánh và rau hẹ.", ("seafood",)),
    Stop("Bún cá Hà Nội", "Thử bún với cá rán và nước dùng chua nhẹ.", ("seafood",)),
    Stop("Nộm bò khô", "Thử nộm đu đủ xanh trộn bò khô, rau thơm và lạc.", ("seafood",)),
    Stop("Phở gà Hà Nội", "Chọn phở gà với thịt gà thái miếng và lá chanh."),
    Stop("Bánh mì Hà Nội", "Thử bánh mì kẹp pa-tê, dưa góp và rau thơm."),
)

HOI_AN_VISITS = (
    Stop("Bãi biển An Bàng", "Đi bộ ven biển và nghỉ bên bờ cát.", ("beach", "relax")),
    Stop("Làng gốm Thanh Hà", "Xem các sản phẩm gốm và tìm hiểu cách tạo hình.", ("culture",)),
    Stop("Rừng dừa Bảy Mẫu", "Dành thời gian ngắm cảnh trong khu rừng dừa Cẩm Thanh.", ("nature",)),
    Stop("Bảo tàng Văn hóa Dân gian Hội An", "Xem trưng bày về nghề thủ công và đời sống địa phương.", ("culture",)),
)
HOI_AN_MEALS = (
    Stop("Cao lầu Hội An", "Thử cao lầu với thịt xá xíu, rau sống và tóp giòn."),
    Stop("Cơm gà Hội An", "Thử cơm gà xé trộn hành, rau răm và gia vị."),
    Stop("Mì Quảng", "Chọn mì Quảng gà hoặc nhân hợp khẩu vị.", ("seafood",)),
    Stop("Bánh bao bánh vạc", "Thử bánh hấp nhân tôm và chấm nước mắm.", ("seafood",)),
    Stop("Bánh ướt thịt nướng", "Cuốn bánh ướt với thịt nướng và rau thơm.", ("seafood",)),
    Stop("Bánh mì Hội An", "Chọn bánh mì kẹp và hỏi quán về phần nhân."),
    Stop("Bún thịt nướng Hội An", "Thử bún thịt nướng với rau thơm và nước chấm.", ("seafood",)),
    Stop("Bánh xèo Hội An", "Thử bánh xèo giòn cuốn rau sống.", ("seafood",)),
)

MORE_VISITS = {
    "ta-xua": (
        Stop("Đồi chè Shan Tuyết Tà Xùa", "Hỏi người trồng chè về cách hái búp và thử trà tại chỗ.", ("nature", "culture")),
    ),
    "ha-noi": HA_NOI_VISITS,
    "hoi-an": HOI_AN_VISITS,
    "hue": (
        Stop("Lăng Minh Mạng", "Đi bộ qua các sân, hồ và công trình của lăng.", ("culture", "relax")),
        Stop("Lăng Tự Đức", "Dạo quanh hồ và các nhà thủy tạ.", ("culture", "relax")),
        Stop("Lăng Khải Định", "Xem kiến trúc và các mảng trang trí khảm.", ("culture",)),
        Stop("Cung An Định", "Tham quan kiến trúc của cung điện thời Nguyễn.", ("culture",)),
        Stop("Chùa Từ Hiếu", "Dạo nhẹ trong khuôn viên và tìm hiểu lịch sử ngôi chùa.", ("culture", "relax")),
    ),
    "ninh-binh": (
        Stop("Cố đô Hoa Lư", "Ghé các đền thờ vua Đinh và vua Lê.", ("culture",)),
        Stop("Chùa Bái Đính", "Chọn một phần của quần thể chùa để đi bộ tham quan.", ("culture",)),
        Stop("Chùa Bích Động", "Ghé cụm chùa bên núi đá và chọn đoạn đường phù hợp.", ("culture", "nature")),
        Stop("Đầm Vân Long", "Ngắm đầm nước và núi đá từ bờ hoặc theo tuyến thuyền.", ("nature", "relax")),
        Stop("Vườn chim Thung Nham", "Đi bộ trong khu vườn và tìm điểm quan sát chim.", ("nature",)),
    ),
    "cao-bang": (
        Stop("Làng đá Khuổi Ky", "Dạo quanh làng và tìm hiểu kiến trúc nhà sàn đá của người Tày.", ("culture",)),
        Stop("Vườn quốc gia Phia Oắc – Phia Đén", "Chọn tuyến tham quan phù hợp để ngắm núi rừng.", ("nature",)),
    ),
}

VISIT_DETAILS = {
    "Sống lưng Khủng Long Tà Xùa": ("Đi bộ dọc sống núi ngắm thung lũng nếu thời tiết thuận lợi.", ("nature", "hike")),
    "Đỉnh Gió": ("Ngắm các dãy núi và chụp ảnh mây buổi sáng.", ("nature", "relax")),
    "Háng Đồng": ("Dạo quanh bản, ngắm sườn núi và tìm hiểu đời sống người Mông.", ("nature", "culture")),
    "Bãi biển Cửa Đại": ("Dạo bãi cát, ngắm biển và nghỉ bên bờ.", ("beach", "relax")),
    "Phố cổ Hội An": ("Đi bộ qua các tuyến phố cổ, ghé xem nhà cổ hoặc các cửa hàng thủ công.", ("culture",)),
    "Làng rau Trà Quế": ("Dạo quanh các luống rau và hỏi về hoạt động trải nghiệm của người dân.", ("nature",)),
    "Hồ Tuyền Lâm": ("Dạo ven hồ và chọn một điểm nhìn mặt nước giữa rừng thông.", ("nature", "relax")),
    "Hồ Xuân Hương": ("Đi bộ một đoạn ven hồ, nghỉ ngơi và chụp ảnh.", ("relax",)),
    "Đồi Thiên Phúc Đức": ("Chọn góc ngắm đồi thông và cảnh cao nguyên.", ("nature",)),
    "Vịnh Hạ Long": ("Dành một buổi ngắm các đảo đá vôi theo tuyến thuyền đã chọn.", ("nature",)),
    "Hang Sửng Sốt": ("Tham quan các khoang hang nếu tuyến thuyền có điểm dừng tại đây.", ("nature",)),
    "Đảo Ti Tốp": ("Nghỉ bên bãi biển hoặc đi tới điểm ngắm vịnh nếu phù hợp.", ("beach",)),
    "Hồ Hoàn Kiếm": ("Dạo ven hồ và ngắm Tháp Rùa từ bờ.", ("relax",)),
    "Phố cổ Hà Nội": ("Đi bộ qua các phố nghề và ghé những cửa hàng nhỏ ven đường.", ("culture",)),
    "Hồ Tây": ("Chọn một đoạn ven hồ để đi bộ và nghỉ ngơi.", ("relax",)),
    "Tràng An": ("Chọn tuyến thuyền phù hợp để ngắm sông, núi đá vôi và hang động.", ("nature",)),
    "Tam Cốc": ("Dạo quanh các cánh đồng hoặc chọn tuyến thuyền theo sở thích.", ("nature",)),
    "Hang Múa": ("Ghé khu danh thắng và chọn điểm ngắm toàn cảnh theo sức đi bộ.", ("nature", "hike")),
    "Thung lũng Mường Hoa": ("Đi bộ một đoạn ngắn để ngắm thung lũng và ruộng bậc thang.", ("nature",)),
    "Tả Van": ("Dạo trong bản và dành thời gian tìm hiểu sinh hoạt địa phương.", ("culture",)),
    "Fansipan": ("Dành một buổi cho khu vực Fansipan, điều chỉnh theo thời tiết.", ("nature",)),
    "Đầm Lập An": ("Dạo ven đầm và chọn góc ngắm núi phản chiếu trên mặt nước.", ("nature", "relax")),
    "Sông Hương": ("Đi bộ ven sông và dừng lại ngắm cảnh cầu Trường Tiền.", ("relax",)),
    "Đại Nội Huế": ("Dành thời gian xem kiến trúc và các khu trưng bày của Đại Nội.", ("culture",)),
    "Vịnh Nha Trang": ("Ngắm vịnh từ bờ biển hoặc chọn tuyến tham quan phù hợp.", ("nature", "relax")),
    "Hòn Mun": ("Tìm hiểu cảnh quan đảo và lựa chọn hoạt động theo tuyến đã đặt.", ("nature",)),
    "Tháp Bà Ponagar": ("Tham quan các tháp và tìm hiểu kiến trúc Chăm.", ("culture",)),
    "Bãi Sao": ("Dạo trên cát và nghỉ bên bờ biển.", ("beach", "relax")),
    "Quần đảo An Thới": ("Chọn tuyến tham quan đảo và dành thời gian ngắm cảnh biển.", ("nature",)),
    "Chợ đêm Dương Đông": ("Ghé các gian hàng địa phương khi đi dạo buổi tối.", ("culture", "evening")),
    "Cao nguyên đá Đồng Văn": ("Dừng ngắm cảnh quan đá vôi và tham quan khu phố cổ.", ("nature", "culture")),
    "Đèo Mã Pí Lèng": ("Chọn điểm dừng phù hợp để ngắm đèo và thung lũng.", ("nature",)),
    "Sông Nho Quế": ("Ngắm cảnh ven sông hoặc chọn tuyến tham quan bằng thuyền.", ("nature",)),
    "Eo Gió": ("Đi bộ theo lối tham quan ven biển và ngắm các vách đá.", ("nature",)),
    "Kỳ Co": ("Dành thời gian dạo bãi cát và nghỉ bên biển.", ("beach",)),
    "Cù Lao Xanh": ("Khám phá cảnh quan ven đảo theo tuyến phù hợp.", ("nature",)),
    "Chợ nổi Cái Răng": ("Ghé chợ bằng thuyền vào buổi sáng để quan sát hoạt động mua bán.", ("culture", "morning")),
    "Cồn Sơn": ("Dạo quanh vườn và tìm hiểu các hoạt động trải nghiệm địa phương.", ("nature",)),
    "Bến Ninh Kiều": ("Đi dạo ven sông và ngắm cảnh ở khu vực bến.", ("relax",)),
}

LOCAL_MEALS = {
    "lai-chau": (
        Stop("Xôi tím Lai Châu", "Dùng xôi nếp tím cùng thịt nướng."),
        Stop("Cá bống vùi tro", "Thử cá bống gói lá dong nướng trong tro nóng.", ("seafood",)),
    ),
    "dien-bien": (
        Stop("Xôi nếp nương Điện Biên", "Ăn xôi nóng cùng gà nướng và chẩm chéo."),
        Stop("Pa pỉnh tộp", "Thử cá nướng gập ướp gia vị của người Thái.", ("seafood",)),
        Stop("Thịt trâu gác bếp", "Gọi trâu gác bếp cùng cơm và rau bản."),
    ),
    "lang-son": (
        Stop("Phở chua Lạng Sơn", "Trộn phở với nước sốt chua ngọt và thịt xá xíu."),
        Stop("Vịt quay mắc mật", "Thử vịt quay lá mắc mật với bánh mì."),
        Stop("Khâu nhục", "Dùng thịt heo hấp mềm cùng cơm nóng."),
    ),
    "bac-ninh": (
        Stop("Bánh cuốn Mão Điền", "Thử bánh cuốn nóng với hành phi và nước chấm.", ("fish-sauce",)),
        Stop("Gà Hồ", "Hỏi quán về gà Hồ luộc ăn cùng xôi."),
    ),
    "hung-yen": (
        Stop("Bún thang lươn Phố Hiến", "Thử bún nước với lươn và trứng thái sợi.", ("seafood",)),
        Stop("Gà Đông Tảo", "Hỏi giá theo phần trước khi gọi gà hấp."),
    ),
    "nghe-an": (
        Stop("Cháo lươn Nghệ An", "Thử cháo lươn với hành tăm, dặn mức cay.", ("seafood",)),
        Stop("Bánh mướt", "Ăn bánh mướt cùng giò và nước mắm.", ("fish-sauce",)),
        Stop("Mực nháy Cửa Lò", "Hỏi giá mực theo cân trước khi gọi.", ("seafood",)),
    ),
    "ha-tinh": (
        Stop("Ram bánh mướt", "Cuốn ram giòn với bánh mướt và rau thơm.", ("fish-sauce",)),
        Stop("Bánh canh Hà Tĩnh", "Thử bánh canh với giò heo."),
        Stop("Mực Thiên Cầm", "Chọn mực hấp hoặc nướng tại quán ven biển.", ("seafood",)),
    ),
    "dong-thap": (
        Stop("Hủ tiếu Sa Đéc", "Chọn hủ tiếu khô hoặc nước với tôm thịt.", ("seafood",)),
        Stop("Cơm hạt sen", "Thử cơm hạt sen gói lá sen."),
        Stop("Cá lóc nướng trui", "Cuốn cá với bánh tráng và rau vườn.", ("seafood",)),
    ),
    "ca-mau": (
        Stop("Cua Cà Mau", "Hỏi giá theo cân và thử cua hấp.", ("seafood",)),
        Stop("Bánh tằm cay", "Thử bánh tằm cà ri gà, dặn mức cay."),
        Stop("Lẩu mắm U Minh", "Ăn lẩu mắm cùng rau đồng theo mùa.", ("seafood",)),
        Stop("Ba khía Rạch Gốc", "Thử ba khía trộn cùng cơm.", ("seafood",)),
    ),
    "vinh-long": (
        Stop("Cá tai tượng chiên xù", "Cuốn cá với bánh tráng và rau vườn.", ("seafood",)),
        Stop("Bún nước lèo Trà Vinh", "Thử bún với nước dùng mắm và rau ghém.", ("seafood",)),
        Stop("Cơm dừa Bến Tre", "Thử cơm nấu trong trái dừa."),
    ),
    "dong-nai": (
        Stop("Gỏi cá Biên Hòa", "Hỏi quán về các món cá ăn kèm rau thơm.", ("seafood",)),
        Stop("Gà hấp bưởi Tân Triều", "Thử gà hấp trong vỏ bưởi cùng cơm."),
        Stop("Lẩu cá lăng", "Dùng lẩu với bún và rau theo mùa.", ("seafood",)),
    ),
    # https://suntourjsc.com.vn/blogs/news/ta-xua-an-gi
    "ta-xua": (
        Stop("Gà đen nướng", "Thử gà đen nướng ăn cùng cơm lam và chẩm chéo."),
        Stop("Lẩu gà đen", "Hỏi homestay đặt trước nồi lẩu với rau theo mùa.", ("evening",)),
        Stop("Pa pỉnh tộp", "Thử cá nướng gập ướp mắc khén và rau thơm.", ("seafood",)),
        Stop("Lợn bản nướng", "Ăn thịt nướng cùng xôi nếp và rau rừng."),
        Stop("Cơm lam và trâu gác bếp", "Xé nhỏ thịt trâu, ăn cùng cơm lam và thử trà Shan Tuyết."),
        Stop("Bánh dày người Mông", "Thử bánh dày nếp nướng nóng sau bữa tối.", ("dessert",)),
    ),
    "sapa": (
        Stop("Lẩu cá hồi Sa Pa", "Thử lẩu cá hồi với rau su su.", ("seafood",)),
        Stop("Lợn cắp nách nướng", "Gọi thịt nướng cùng rau cải mèo."),
    ),
    "mu-cang-chai": (
        Stop("Xôi nếp Tú Lệ", "Ăn xôi nóng cùng gà nướng."),
        Stop("Cá suối nướng", "Thử cá nướng với gia vị Tây Bắc.", ("seafood",)),
    ),
    "ba-be": (
        Stop("Cá nướng hồ Ba Bể", "Thử cá xiên nướng cùng cơm trắng.", ("seafood",)),
        Stop("Lạp sườn hun khói", "Gọi lạp sườn ăn kèm rau và xôi."),
    ),
    "mai-chau": (
        Stop("Cơm lam Mai Châu", "Ăn cơm lam cùng thịt xiên nướng."),
        Stop("Gà đồi nướng", "Thử gà đồi cùng xôi nếp nương."),
    ),
    "pu-luong": (
        Stop("Vịt Cổ Lũng", "Hỏi quán về vịt quay ăn cùng cơm nóng."),
        Stop("Cơm lam Pù Luông", "Thử cơm lam với thịt lợn bản nướng."),
    ),
    "phong-nha": (
        Stop("Gà nướng chấm muối cheo", "Thử gà nướng kèm xôi và muối cheo."),
        Stop("Cháo canh Quảng Bình", "Gọi cháo canh cá lóc ăn cùng ram.", ("seafood",)),
    ),
    "phu-yen": (
        Stop("Cơm gà Phú Yên", "Thử cơm gà xé với hành chua.", ("fish-sauce",)),
        Stop("Bún cá ngừ", "Ăn bún cá cùng rau sống và ớt.", ("seafood",)),
    ),
    "mui-ne": (
        Stop("Bánh căn Phan Thiết", "Thử bánh căn chấm nước cá kho.", ("seafood",)),
        Stop("Lẩu thả Mũi Né", "Dùng cá, bún và rau với nước lẩu nóng.", ("seafood",)),
    ),
    "tay-ninh": (
        Stop("Bánh canh Trảng Bàng", "Gọi bánh canh giò heo với rau thơm."),
        Stop("Bánh tráng phơi sương", "Cuốn thịt luộc với rau rừng và bánh tráng.", ("fish-sauce",)),
    ),
    "ho-chi-minh": (
        Stop("Cơm tấm Sài Gòn", "Thử cơm sườn nướng kèm bì và chả.", ("fish-sauce",)),
        Stop("Hủ tiếu Nam Vang", "Chọn hủ tiếu khô hoặc nước với tôm thịt.", ("seafood",)),
    ),
    "cat-ba": (
        Stop("Bún tôm Cát Bà", "Thử bún tôm với rau cần.", ("seafood",)),
        Stop("Cá song hấp", "Hỏi giá theo cân trước khi gọi cá hấp.", ("seafood",)),
    ),
    "co-to": (
        Stop("Mực một nắng Cô Tô", "Gọi mực nướng ăn cùng cơm.", ("seafood",)),
        Stop("Bề bề hấp", "Hỏi quán về bề bề trong ngày.", ("seafood",)),
    ),
    "ly-son": (
        Stop("Gỏi tỏi Lý Sơn", "Gọi gỏi thân tỏi ăn kèm bánh tráng nướng.", ("fish-sauce",)),
        Stop("Cua huỳnh đế", "Hỏi giá và chọn cua hấp nếu có theo mùa.", ("seafood",)),
    ),
    "buon-ma-thuot": (
        Stop("Bún đỏ Buôn Ma Thuột", "Thử bún với riêu cua và trứng cút.", ("seafood",)),
        Stop("Bánh ướt thịt nướng", "Cuốn từng lớp bánh với thịt nướng và rau.", ("fish-sauce",)),
    ),
    "ha-noi": HA_NOI_MEALS,
    "hoi-an": HOI_AN_MEALS,
    "da-nang": DA_NANG_MEALS,
    "nha-trang": (
        Stop("Bún cá sứa Nha Trang", "Thử bún với sứa và nước dùng cá.", ("seafood",)),
        Stop("Nem nướng Nha Trang", "Cuốn nem nướng cùng rau và bánh tráng.", ("seafood",)),
        Stop("Bánh căn Nha Trang", "Thử bánh căn nóng với nhân trứng hoặc hải sản.", ("seafood",)),
    ),
    "ninh-binh": (
        Stop("Dê núi Ninh Bình", "Thử dê hấp hoặc dê nướng tùy khẩu vị."),
        Stop("Cơm cháy Ninh Bình", "Thử cơm cháy giòn với sốt dê."),
        Stop("Miến lươn Ninh Bình", "Thử miến lươn với hoa chuối thái sợi và rau thơm.", ("seafood",)),
    ),
    # Huế: https://vietnam.travel/things-to-do/hue-best-to-eat-palace-street/
    "hue": (
        Stop("Bún bò Huế", "Thử bún bò với nước dùng thơm sả và rau ăn kèm.", ("seafood",)),
        Stop("Cơm hến", "Thử cơm hến trộn rau thơm và gia vị theo khẩu vị.", ("seafood",)),
        Stop("Bánh bèo Huế", "Thử bánh bèo chén với tôm chấy.", ("seafood",)),
        Stop("Nem lụi Huế", "Cuốn nem nướng với bánh tráng và rau thơm.", ("fish-sauce",)),
        Stop("Bún thịt nướng Huế", "Thử bún tươi với thịt nướng, rau thơm và đồ chua.", ("fish-sauce",)),
        Stop("Bánh khoái Huế", "Thử bánh giòn nhân tôm thịt với rau sống và nước chấm.", ("seafood",)),
        Stop("Chè hạt sen Huế", "Thưởng thức chè hạt sen thanh nhẹ sau bữa tối.", ("dessert",)),
        Stop("Chè bắp Huế", "Thử một chén chè bắp sau bữa tối.", ("dessert",)),
        Stop("Chè khoai môn Huế", "Thử chè khoai môn nếu vẫn còn muốn ăn ngọt.", ("dessert",)),
    ),
    "da-lat": (
        Stop("Bánh tráng nướng Đà Lạt", "Thử bánh tráng nướng tại quầy, chọn nhân theo khẩu vị."),
        Stop("Bánh bèo chén Đà Lạt", "Thử bánh bèo chén với phần sốt và đồ ăn kèm."),
        Stop("Phở rau Đà Lạt", "Thử phở ăn với các loại rau tươi địa phương."),
    ),
    "phu-quoc": (
        Stop("Bún quậy Phú Quốc", "Thử bún tươi với chả tôm hoặc cá, pha chén chấm theo khẩu vị.", ("seafood",)),
        Stop("Bún kèn Phú Quốc", "Thử bún với nước sốt cá và nước cốt dừa.", ("seafood",)),
        Stop("Gỏi cá trích", "Tìm quán phục vụ gỏi cá trích cuốn rau và bánh tráng.", ("seafood",)),
    ),
    "quy-nhon": (
        Stop("Bánh xèo tôm nhảy", "Thử bánh xèo nhân tôm cuốn rau sống.", ("seafood",)),
        Stop("Bún chả cá Quy Nhơn", "Thử bún chả cá với nước dùng nóng.", ("seafood",)),
    ),
    "can-tho": (
        Stop("Hủ tiếu Cần Thơ", "Thử hủ tiếu tại quầy ăn gần chợ hoặc trên tuyến đi chợ nổi."),
        Stop("Lẩu mắm Cần Thơ", "Thử lẩu mắm với rau miền Tây nếu hợp khẩu vị.", ("seafood",)),
    ),
    "ha-giang": (
        Stop("Bánh cuốn Đồng Văn", "Thử bánh cuốn nóng dùng với nước dùng."),
        Stop("Cháo ấu tẩu", "Thử món cháo đã được chế biến tại quán địa phương.", ("evening",)),
    ),
    "ha-long": (
        Stop("Chả mực Hạ Long", "Thử chả mực chiên vàng, có thể gọi cùng xôi trắng.", ("seafood",)),
        Stop("Cháo ngán Quảng Ninh", "Hỏi quán địa phương về món cháo ngán theo mùa.", ("seafood",)),
    ),
    "moc-chau": (
        Stop("Bê chao Mộc Châu", "Thử thịt bê chao ăn cùng rau và nước chấm."),
        Stop("Cá suối nướng", "Thử cá suối nướng với rau thơm.", ("seafood",)),
        Stop("Sữa chua Mộc Châu", "Thử sữa chua làm từ sữa bò vùng cao nguyên.", ("dessert",)),
    ),
    "an-giang": (
        Stop("Bún cá Châu Đốc", "Thử bún cá lóc với rau thơm và nước dùng nghệ.", ("seafood",)),
        Stop("Lẩu mắm Châu Đốc", "Thử lẩu mắm cùng các loại rau miền Tây.", ("seafood",)),
        Stop("Tung lò mò", "Thử lạp xưởng bò của người Chăm ăn với bánh tráng và rau thơm."),
    ),
    "cao-bang": (
        Stop("Bánh cuốn Cao Bằng", "Thử bánh cuốn nóng dùng cùng nước dùng."),
        Stop("Phở chua Cao Bằng", "Thử phở trộn vị chua nhẹ với thịt quay và rau thơm."),
        Stop("Vịt quay bảy vị", "Thử vịt quay tẩm gia vị địa phương."),
    ),
    "con-dao": (
        Stop("Cá mú đỏ", "Chọn cá mú hấp hoặc nướng nếu quán có cá trong ngày.", ("seafood",)),
        Stop("Tôm hùm Côn Đảo", "Hỏi quán về cách chế biến và giá theo trọng lượng trước khi gọi.", ("seafood",)),
        Stop("Mứt hạt bàng", "Thử hạt bàng rang đường hoặc rang muối như món ăn nhẹ.", ("dessert",)),
    ),
}

VEGETARIAN_MEALS = (
    Stop("Cơm chay với đậu hũ", "Chọn cơm đậu hũ và rau, hỏi về nước chấm chay."),
    Stop("Bún rau củ chay", "Chọn bún rau củ và xác nhận nước dùng chay."),
    Stop("Bánh mì nấm chay", "Chọn nhân nấm, hỏi về sốt và đồ ăn kèm."),
)


def place_key(place):
    return " ".join(unicodedata.normalize("NFC", place).casefold().split())


def preference_text(preferences):
    normalized = unicodedata.normalize("NFD", preferences.casefold()).replace("đ", "d")
    return "".join(char for char in normalized if not unicodedata.combining(char))


def preferred_start(preferences):
    text = preference_text(preferences)
    match = re.search(
        r"\b(?:khoi hanh|bat dau|xuat phat)\s+(?:(?:luc|tu|sau)\s+)?"
        r"(\d{1,2})(?:(?:\s*(?:h|gio|:))\s*(\d{1,2})?)?\s*(sang|chieu|toi)?\b",
        text,
    )
    if not match:
        return None
    hour, minute = int(match[1]), int(match[2] or 0)
    if match[3] in ("chieu", "toi") and hour < 12:
        hour += 12
    if hour < 24 and minute < 60:
        return f"{hour:02}:{minute:02}"
    return None


def preference_tags(preferences):
    text = re.sub(r"\b(?:nhung|tuy nhien|va (?=thich|muon|uu tien|can|di bo|ngam canh))\b", ",", preference_text(preferences))
    wants = set()
    avoids = set()
    keywords = {
        "entertainment": r"vui choi|giai tri|cong vien|tro choi|vin ?pearl|vin ?wonders|sun world|safari|thuy cung",
        "beach": r"tam bien|bo bien|bai bien|dao bien",
        "seafood": r"hai san|tom cua|do bien|ca bien",
        "nature": r"thien nhien|(?<!leo )nui|rung|ngoai tro",
        "culture": r"van hoa|lich su|di tich|bao tang|kien truc|pho co",
        "relax": r"thu gian|di bo(?! nhieu)|di dao|ngam canh|chup anh|di cham|nghi ngoi",
        "hike": r"leo nui|leo cao|trekking|leo bac thang",
        "vegetarian": r"an chay|mon chay|thuan chay|vegetarian|vegan",
        "dessert": r"trang mieng|an ngot|do ngot|mon ngot",
    }
    for tag, pattern in keywords.items():
        if re.search(rf"\b(?:khong|tranh|di ung)\b[^,.;\n]{{0,28}}\b(?:{pattern})\b", text):
            avoids.add(tag)
        elif re.search(rf"\b(?:{pattern})\b", text):
            wants.add(tag)
    if re.search(r"\b(?:di bo nhe|it di bo|khong di bo nhieu|han che di bo)\b", text):
        wants.add("relax")
        avoids.add("hike")
    wants.difference_update(avoids)
    return wants, avoids


def itinerary_stops(destination, preferences):
    wants, avoids = preference_tags(preferences)
    extra = {stop.place: stop for stop in MORE_VISITS.get(destination.get("id"), ())}
    visits = DA_NANG_VISITS if destination.get("id") == "da-nang" else tuple(
        extra.pop(place, None) or Stop(place, *VISIT_DETAILS.get(place, (f"Dành thời gian khám phá {place} và nghỉ giữa các điểm.", ())))
        for place in destination["highlights"]
    )
    visits += tuple(extra.values())
    text = preference_text(preferences)
    for venue in entertainment(destination.get("id")):
        labels = [venue["name"], *venue["aliases"]]
        matches = [preference_text(label) for label in labels if preference_text(label) in text]
        if any(re.search(r"\b(?:khong|tranh)\b[^,.;\n]{0,28}" + re.escape(label), text) for label in matches):
            continue
        tags = ("entertainment", "morning")
        if venue["name"].startswith(("VinWonders", "Sun World", "Khu du lịch văn hóa Suối Tiên")):
            tags += ("full-day",)
        if matches:
            tags += ("requested",)
        stop = Stop(venue["name"], venue["suggestion"], tags)
        if stop.place == "VinWonders Nha Trang":
            visits = visits[:1] + (stop,) + visits[1:]
        else:
            visits += (stop,)
    visits = tuple(stop for stop in visits if not avoids.intersection(stop.tags))
    visits = sorted(visits, key=lambda stop: ("requested" not in stop.tags, -len(wants.intersection(stop.tags))))
    meals = LOCAL_MEALS.get(destination.get("id"), ())
    if "vegetarian" in wants:
        meals = VEGETARIAN_MEALS
    elif "seafood" in avoids:
        meals = tuple(
            Stop(stop.place, f"{stop.suggestion} Hỏi quán để xác nhận món không có hải sản.", stop.tags)
            for stop in meals if not {"seafood", "fish-sauce"}.intersection(stop.tags)
        )
    if "dessert" in avoids:
        meals = [stop for stop in meals if "dessert" not in stop.tags]
    return visits, meals, wants
