from pathlib import Path
from urllib.parse import quote

_PHOTO_FILES = {
    "lai-chau": ("1/19/O_Quy_Ho_pass.jpg", "Kiếm Anh", "by-sa/4.0", "Đèo Ô Quy Hồ"),
    "dien-bien": ("8/86/Dien_Bien_Phu,_statue.jpg", "Pilip", "by-sa/2.0", "Tượng đài Chiến thắng Điện Biên Phủ"),
    "lang-son": ("5/57/Mẫu_Sơn.jpg", "Minh Chu", "by-sa/2.0", "Núi Mẫu Sơn"),
    "bac-ninh": ("b/b4/Chùa_Bổ_Đà.jpg", "BFDI21O", "zero/1.0", "Chùa Bổ Đà"),
    "hung-yen": ("2/2e/Chùa_Chuông_Hưng_Yên.jpg", "Thu Mơ", "by/3.0", "Chùa Chuông Hưng Yên"),
    "nghe-an": ("a/a4/Bãi_biển_Cửa_Lò..jpg", "Bùi Thụy Đào Nguyên", "by-sa/3.0", "Bãi biển Cửa Lò"),
    "ha-tinh": ("3/3d/Thiencambeach.jpg", "Khoitran1957", "by-sa/4.0", "Biển Thiên Cầm"),
    "dong-thap": ("b/b3/Nhà_cổ_Huỳnh_Thủy_Lê.jpg", "Bùi Thụy Đào Nguyên", "by-sa/3.0", "Nhà cổ Huỳnh Thủy Lê"),
    "ca-mau": ("1/1a/Muicamau.jpg", "Colalumbu", "by-sa/4.0", "Mũi Cà Mau"),
    "vinh-long": ("1/1d/Ao_Bà_Om.jpg", "Bùi Thụy Đào Nguyên", "by-sa/3.0", "Ao Bà Om"),
    "dong-nai": ("0/0f/Chua_Chan_mount..JPG", "Cheers!", "by-sa/3.0", "Núi Chứa Chan"),
    "hoi-an": ("e/e3/2024-12-20_Japanese_Bridge_in_Hoi_An.jpg", "Alexkom000", "by/4.0", "Chùa Cầu ở phố cổ Hội An về đêm"),
    "da-lat": ("1/1f/Da_Lat,_view_to_Xuan_Huong_lake.jpg", "lionlyonne", "by-sa/2.0", "Hồ Xuân Hương nhìn từ sườn đồi Đà Lạt"),
    "ha-long": ("2/20/Ha_Long_Bay,_Vietnam,_Rock_formations.jpg", "Vyacheslav Argenberg", "by/4.0", "Các đảo đá vôi trong vịnh Hạ Long"),
    "ha-noi": ("d/d8/Turtle_Tower,_Hoan_Kiem_Lake,_Hanoi_4G4A7301.jpg", "Khoitran1957", "by-sa/4.0", "Tháp Rùa giữa hồ Hoàn Kiếm, Hà Nội"),
    "ninh-binh": ("c/cd/View_from_Hang_Mua_2.jpg", "Shyamal", "by-sa/4.0", "Cánh đồng và núi đá vôi nhìn từ Hang Múa"),
    "sapa": ("f/fd/Terraced_fields_Sa_Pa_Vietnam.JPG", "Konstantin Krismer", "by/3.0", "Ruộng bậc thang ở thung lũng Sa Pa"),
    "hue": ("0/0e/Ngo_Mon.jpg", "Lưu Ly", "by-sa/3.0", "Ngọ Môn, cổng chính của Hoàng thành Huế"),
    "da-nang": ("d/d9/Dragon_Bridge_at_night_(Danang)_-_DSC02093.JPG", "Daderot", "zero/1.0", "Cầu Rồng bắc qua sông Hàn về đêm"),
    "nha-trang": ("0/0b/Bãi_biển_Nha_Trang.jpg", "J Y White", "by/2.0", "Bãi biển Nha Trang nhìn từ trên cao"),
    "phu-quoc": ("d/d5/Phu_quoc_plage_sao.jpg", "ntt", "by-sa/3.0", "Bờ cát trắng ở Bãi Sao, Phú Quốc"),
    "ha-giang": ("b/b7/SongNhoQue.JPG", "Mai Chí Trung", "by-sa/3.0", "Sông Nho Quế chảy giữa những sườn núi"),
    "quy-nhon": ("e/e1/Cu_Lao_Xanh_(Green_Island)_in_Quy_Nhon_city_(30527170483).jpg", "Lê Hồ Bắc", "by/2.0", "Cù Lao Xanh ngoài khơi Quy Nhơn"),
    "can-tho": ("c/cb/Chiều_ở_chợ_nổi_Cái_Răng.jpg", "Bùi Thụy Đào Nguyên", "by-sa/4.0", "Thuyền trên sông tại chợ nổi Cái Răng, Cần Thơ"),
    "ta-xua": ("a/a3/Tà_Xùa_in_morning_mist.png", "NKSTTSSHNVN", "by-sa/4.0", "Sương sớm phủ sườn núi Tà Xùa"),
    "cao-bang": ("3/33/Ban_Gioc_waterfalls_1.jpg", "Applejuice", "by-sa/4.0", "Các tầng nước của thác Bản Giốc, Cao Bằng"),
    "mu-cang-chai": ("b/bf/Rice_terrace.png", "Hoang Giang Hai", "by/2.0", "Ruộng bậc thang Mù Cang Chải"),
    "ba-be": ("f/f4/Ba_Be_Lake_-_01.jpg", "Benjamin Smith", "by-sa/4.0", "Dòng nước giữa núi và rừng trong khu vực hồ Ba Bể"),
    "moc-chau": ("e/e9/Thacdaiyem.jpg", "ePi.Longo", "by-sa/2.0", "Thác Dải Yếm ở Mộc Châu"),
    "mai-chau": ("f/f7/Cánh_đồng_bản_Lác.jpg", "Motbit", "by-sa/4.0", "Cánh đồng bản Lác giữa thung lũng Mai Châu"),
    "pu-luong": ("a/ad/Ruộng_bậc_thang_Pù_Luông_1_-_NKS.jpg", "NKSTTSSHNVN", "by-sa/4.0", "Ruộng bậc thang Pù Luông dưới chân núi"),
    "phong-nha": ("f/f1/Son_River-Quang_Binh_province.jpg", "BacLuong", "by-sa/4.0", "Sông Son và núi đá trên đường vào Phong Nha"),
    "phu-yen": ("0/00/Gành_Đá_Đĩa_-_Phú_Yên.jpg", "Đông Hồ", "by-sa/2.0", "Các cột đá bazan ở Gành Đá Đĩa, Phú Yên"),
    "con-dao": ("a/af/Bãi_biển_Đất_Dốc_Côn_Đảo_-_panoramio_(1).jpg", "Tuderna", "by/3.0", "Bãi cát và núi ven biển Đất Dốc, Côn Đảo"),
    "mui-ne": ("7/74/Mui_Ne_sand_dunes_1.jpg", "ruben i", "by/2.0", "Vân cát trên đồi cát Mũi Né"),
    "tay-ninh": ("0/0d/Chùa_Bà_và_cảnh_chân_trời,_KDL_Núi_Bà_Đen_(2).jpg", "Prenn", "by-sa/3.0", "Chùa Bà và đồng bằng nhìn từ núi Bà Đen, Tây Ninh"),
    "ho-chi-minh": ("d/df/2023-12-10_Saigon_Central_Post_Office_(Bưu_điện_trung_tâm_Sài_Gòn)_01.jpg", "源義信", "by-sa/4.0", "Mặt tiền Bưu điện Trung tâm Sài Gòn"),
    "an-giang": ("f/f3/Rừng_tràm_Trà_Sư.jpg", "Bùi Thụy Đào Nguyên", "by-sa/3.0", "Thảm bèo xanh trong rừng tràm Trà Sư, An Giang"),
    "cat-ba": ("d/d5/Panoramic_of_Lan_Ha_Bay.jpg", "Christophe95", "by-sa/4.0", "Toàn cảnh vịnh Lan Hạ nhìn từ đảo Cát Bà"),
    "co-to": ("1/16/Âu_cảng.jpg", "Phuotcafe", "by-sa/4.0", "Âu cảng và mặt biển xanh ở Cô Tô"),
    "ly-son": ("7/75/Ly_Son_Islands_(15006161705).jpg", "minhphuc_99kdd", "mark/1.0", "Cổng Tò Vò bằng đá núi lửa ở Lý Sơn"),
    "buon-ma-thuot": ("9/9b/Draynur_falls.jpg", "Y Kpia Mlo", "by-sa/3.0", "Thác Dray Nur ở khu vực Buôn Ma Thuột"),
}
_LOCAL_PHOTOS = Path(__file__).resolve().parents[1] / "web" / "assets" / "photos"
_LOCAL_FILENAMES = {
    "nha-trang": "nha-trang-beach.webp",
    "con-dao": "con-dao-dat-doc.webp",
}
_PUBLIC_DOMAIN = {
    "zero/1.0": "CC0 1.0",
    "mark/1.0": "Public Domain Mark 1.0",
}


def landscape_photo(slug: str) -> dict[str, str]:
    path, author, license_id, alt = _PHOTO_FILES[slug]
    filename = path.rsplit("/", 1)[-1]
    file_url = f"https://upload.wikimedia.org/wikipedia/commons/{quote(path)}"
    local_file = _LOCAL_FILENAMES.get(slug, f"{slug}.webp")
    is_local = (_LOCAL_PHOTOS / local_file).is_file()
    license_path = "publicdomain" if license_id in _PUBLIC_DOMAIN else "licenses"
    return {
        "url": f"/dashboard/assets/photos/{local_file}" if is_local else file_url,
        "original": f"https://commons.wikimedia.org/wiki/File:{quote(filename)}",
        "author": author,
        "license": _PUBLIC_DOMAIN.get(license_id, f"CC {license_id.replace('/', ' ').upper()}"),
        "license_url": f"https://creativecommons.org/{license_path}/{license_id}/",
        "changes": "Đã đổi định dạng" if is_local else "",
        "alt": alt,
    }
