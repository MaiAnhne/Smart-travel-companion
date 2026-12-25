# Hướng dẫn API

Sau khi [khởi động dự án](../README.md#khởi-động-dự-án), mở [Swagger UI](http://127.0.0.1:8000/docs). Nếu chạy bằng Python và cổng 8000 đang bận, dùng địa chỉ API mà `run.py` in ra, thêm `/docs` vào cuối.

## Các nhóm API

| Phương thức | Đường dẫn | Chức năng |
| --- | --- | --- |
| GET | `/health` | Kiểm tra backend |
| POST | `/auth/signup`, `/auth/login` | Tạo tài khoản và đăng nhập |
| GET | `/auth/me` | Xem tài khoản hiện tại |
| GET | `/destinations?q=hue` | Tìm điểm đến |
| POST | `/destinations/chat`, `/destinations/quiz` | Hỏi trợ lý và nhận gợi ý |
| GET, POST | `/trips` | Xem danh sách hoặc tạo chuyến đi thủ công |
| GET, PUT, PATCH, DELETE | `/trips/{trip_id}` | Xem, cập nhật hoặc xóa chuyến đi |
| GET, POST, PATCH | `/itineraries` | Xem lịch sử, lập lịch hoặc cập nhật ngày và ngân sách |
| POST | `/trips/boards/from/{trip_id}` | Mở hoặc tạo bảng từ UUID của lịch trình |
| GET, POST, DELETE | `/trips/boards/{code}` | Xem bảng, gửi đề xuất hoặc thu hồi liên kết |

## Thử tạo lịch trình trong Swagger UI

1. Tạo tài khoản bằng `POST /auth/signup` nếu chưa có tài khoản.
2. Gọi `POST /auth/login`. Sao chép giá trị `access_token` và nhập vào **Authorize**. Không đưa token vào commit, ảnh chụp hoặc PR.
3. Chọn `POST /itineraries` → **Try it out** và gửi yêu cầu sau.

```json
{
  "destination": "hoi-an",
  "days": 2,
  "preferences": "Đi bộ phố cổ, thử món địa phương",
  "use_ai": false
}
```

Kết quả mong đợi là HTTP 201, `engine` bằng `catalog` và hai ngày trong `plan.days`. Gọi `GET /itineraries` để tìm lại lịch trình vừa tạo.

Đổi `use_ai` thành `true` để thử Ollama. Kiểm tra `engine` trong phản hồi để biết ứng dụng đã dùng AI hay danh mục dự phòng. API nhận lịch trình từ 1 đến 7 ngày.
