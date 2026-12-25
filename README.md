# Smart Travel Companion

Ứng dụng web tiếng Việt giúp bạn khám phá điểm đến và ẩm thực, lập lịch trình bằng AI, xem bản đồ, theo dõi chi phí và chia sẻ kế hoạch với bạn bè.

[Kiến trúc và luồng dữ liệu](docs/architecture.md) · [Hướng dẫn API](docs/api.md)

## Khởi động dự án

Chạy các lệnh trong PowerShell tại thư mục gốc của dự án. **Chọn một trong hai cách** vì cả hai đều dùng cổng `3000` cho giao diện.

| Cách chạy | Phù hợp khi |
| --- | --- |
| Docker Compose | Cần đầy đủ dịch vụ và muốn giữ tài khoản, lịch trình sau khi khởi động lại |
| Python với `run.py` | Muốn chạy thử giao diện và API trên Windows mà không cần Docker |

### Cách 1. Docker Compose

Mở Docker Desktop. Lần đầu, sao chép `.env.example` thành `.env` nếu chưa có tệp này. Đặt giá trị riêng cho `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD`, `MONGODB_PASSWORD` và `JWT_SECRET_KEY`.

```powershell
docker compose -f compose.yaml -f compose.dev.yaml up -d
```

Mở [giao diện](http://127.0.0.1:3000/), [tài liệu API](http://127.0.0.1:8000/docs) hoặc [trạng thái backend](http://127.0.0.1:8000/health).

### Cách 2. Python trên Windows

Cài Python 3.13 và Node.js 24 kèm npm. Nếu đang chạy Compose, dừng dự án trong Docker Desktop để giải phóng cổng `3000`.

**Cài đặt lần đầu**

```powershell
py -3.13 -m venv backend\venv
.\backend\venv\Scripts\python.exe -m pip install -r backend\requirements.txt
npm install --prefix frontend
```

**Khởi động ứng dụng**

```powershell
python run.py
```

`run.py` khởi động FastAPI bằng Uvicorn và chạy Next.js bằng Node.js. Mở [giao diện](http://127.0.0.1:3000/). Backend dùng cổng trống đầu tiên từ `8000` đến `8099`. Địa chỉ API thực tế xuất hiện trong cửa sổ PowerShell. Nhấn `Ctrl+C` để dừng.

**AI cục bộ (tùy chọn)**

Nếu muốn dùng AI, mở Ollama và tải mô hình một lần trước khi chạy `python run.py`.

```powershell
ollama pull qwen3:1.7b
```

Trình khởi động ưu tiên `qwen3:1.7b`, sau đó đến `qwen3:4b`. Khi mô hình không khả dụng, ứng dụng vẫn có thể gợi ý từ danh mục điểm đến.

## Cấu trúc thư mục

```text
Smart_travel_companion/
├── docs/
│   ├── architecture.md             # Luồng xác thực và quyền chia sẻ
│   └── api.md                      # Các nhóm API và ví dụ kiểm thử
├── backend/
│   ├── app/
│   │   ├── main.py                 # Khởi tạo FastAPI và đăng ký các router
│   │   ├── core/                   # Băm mật khẩu và xử lý JWT
│   │   ├── middleware/             # Kiểm tra xác thực trước khi xử lý yêu cầu
│   │   ├── models/                 # Truy xuất dữ liệu tài khoản
│   │   ├── schemas/                # Định nghĩa và kiểm tra dữ liệu API
│   │   ├── routers/                # Các nhóm API
│   │   │   ├── auth.py            # Đăng ký, đăng nhập và hồ sơ
│   │   │   ├── destinations.py    # Điểm đến, trắc nghiệm và trò chuyện
│   │   │   ├── itineraries.py     # Tạo, tra cứu và cập nhật lịch trình
│   │   │   ├── trips.py           # Quản lý chuyến đi tạo thủ công
│   │   │   └── boards.py          # Chia sẻ lịch trình và nhận đề xuất
│   │   ├── services/               # Gợi ý, dự toán chi phí và kết nối dữ liệu
│   │   └── web/                    # Mẫu giao diện, ảnh và tài nguyên tĩnh
│   ├── tests/                      # Kiểm thử backend
│   ├── requirements.txt            # Thư viện cho chế độ Python
│   └── requirements-stack.txt      # Thêm thư viện MySQL, MongoDB và Redis
├── frontend/
│   ├── app/
│   │   ├── page.jsx                # Điểm vào trang chủ Next.js
│   │   ├── journey.jsx             # Trang chủ, điều hướng và ẩm thực
│   │   ├── travel-tools.jsx        # Khám phá điểm đến và mở các công cụ
│   │   ├── travel-client.js        # Gửi yêu cầu API và xử lý phản hồi
│   │   ├── login/                  # Đăng ký và đăng nhập
│   │   ├── itinerary/              # Giao diện lập lịch trình và dự toán
│   │   ├── itineraries/route.js    # Chuyển tiếp yêu cầu lịch trình tới FastAPI
│   │   ├── calendar/               # Lịch chuyến đi
│   │   ├── my-trips/               # Quản lý chuyến đi cá nhân
│   │   ├── notebook.jsx            # Hộ chiếu, nhật ký và thống kê
│   │   ├── shared-route.jsx        # Bản đồ lịch trình và bảng nhóm
│   │   ├── route-guide.jsx         # Điểm dừng, tuyến đường và thời tiết
│   │   └── travel-chat.jsx         # Giao diện trò chuyện với trợ lý
│   ├── next.config.mjs             # Cấu hình chuyển tiếp API
│   └── package.json                # Thư viện và lệnh chạy frontend
├── compose.yaml                    # Các dịch vụ, mạng và vùng lưu trữ Docker
├── compose.dev.yaml                # Cấu hình bổ sung khi phát triển
├── .env.example                    # Mẫu biến môi trường cho Docker Compose
├── run.py                          # Khởi động backend và frontend trên máy
└── README.md
```

## Kiến trúc hệ thống

Sơ đồ mô tả cấu hình Docker Compose. Khi chạy Python mặc định, ứng dụng dùng bộ nhớ của backend thay cho MySQL và MongoDB, đồng thời bỏ qua Redis.

```mermaid
flowchart TD
    Browser["Trình duyệt"] -->|"HTTP · 3000"| Web["Next.js và React"]
    Web -->|"Chuyển tiếp API"| API["FastAPI và Uvicorn · 8000"]
    Browser --> Local["Bộ nhớ trình duyệt"]
    Browser --> Weather["Open-Meteo · Thời tiết"]
    Browser --> Maps["OpenStreetMap và OSRM · Bản đồ và tuyến đường"]
    API -->|"Tài khoản và điểm đến"| SQL[("MySQL")]
    API -->|"Lịch trình và bảng nhóm"| Mongo[("MongoDB")]
    API -->|"Bộ nhớ đệm tìm kiếm"| Redis[("Redis")]
    API -->|"Trò chuyện và lập lịch"| AI["Ollama · Qwen3"]
    API --> Catalog["Danh mục và quy tắc gợi ý"]
```

## Cách hệ thống hoạt động

1. **Đăng nhập.** FastAPI kiểm tra tài khoản và cấp mã xác thực JWT. Giao diện gửi mã này khi truy cập lịch trình cá nhân hoặc bảng nhóm.
2. **Khám phá.** Khi người dùng tìm điểm đến, backend kiểm tra Redis trước. Nếu chưa có kết quả, backend tra danh mục và lưu kết quả vào bộ nhớ đệm trong 5 phút.
3. **Lập lịch trình.** Người dùng chọn điểm đến, số ngày và sở thích. FastAPI lấy danh sách điểm tham quan và món ăn để gửi cho Ollama khi chọn AI. Nếu mô hình không phản hồi hoặc kết quả không hợp lệ, backend tạo lịch trình từ danh mục.
4. **Xem và chia sẻ.** Người dùng có thể xem lịch theo ngày, mở bản đồ hoặc tạo bảng nhóm. Thành viên đã đăng nhập và có liên kết được xem giờ, điểm dừng và gửi đề xuất. Chủ bảng có thể thu hồi liên kết.

### Luồng lập lịch trình và chia sẻ

Sơ đồ dưới đây minh họa một yêu cầu trong Docker Compose sau khi người dùng đăng nhập.

```mermaid
sequenceDiagram
    actor User as Người dùng
    participant Web as Next.js
    participant API as FastAPI
    participant AI as Ollama
    participant DB as MongoDB

    User->>Web: Chọn điểm đến, số ngày, sở thích và ngân sách
    Web->>API: POST /itineraries kèm JWT
    API->>API: Kiểm tra tài khoản, dữ liệu và điểm đến
    opt Người dùng chọn AI và mô hình đã được cấu hình
        API->>AI: Gửi yêu cầu cùng danh sách điểm dừng và món ăn
        AI-->>API: Trả kết quả hoặc báo lỗi
        API->>API: Kiểm tra lịch trình do mô hình đề xuất
    end
    alt Không có kết quả AI hợp lệ
        API->>API: Tạo lịch trình từ danh mục
    else Kết quả AI hợp lệ
        API->>API: Sử dụng lịch trình do AI đề xuất
    end
    API->>API: Ước tính chi phí và tính ngày kết thúc nếu có ngày đi
    API->>DB: Lưu lịch trình theo tài khoản và cuộc hội thoại
    DB-->>API: Xác nhận đã lưu
    API-->>Web: Trả lịch trình, ngân sách và nguồn gợi ý
    Web-->>User: Hiển thị các hoạt động theo ngày
    opt Người dùng chọn chia sẻ
        User->>Web: Tạo bảng nhóm
        Web->>API: POST /trips/boards/from/{trip_id}
        API->>DB: Kiểm tra chủ lịch trình và tạo hoặc lấy bảng nhóm
        API-->>Web: Trả mã bảng
        Web-->>User: Hiển thị liên kết để sao chép
    end
```

**Khi bạn bè mở liên kết**, giao diện gọi `GET /trips/boards/{code}` để tải bảng. Thành viên gửi góp ý theo ngày qua `POST /trips/boards/{code}`. Các góp ý nằm trên bảng nhóm và không tự sửa lịch trình gốc. Chủ bảng có thể thu hồi liên kết bằng `DELETE /trips/boards/{code}`.

## Dữ liệu được lưu ở đâu?

| Dữ liệu | Docker Compose | Python mặc định |
| --- | --- | --- |
| Tài khoản | MySQL | RAM |
| Lịch trình, lịch sử và bảng nhóm | MongoDB | RAM |
| Chuyến đi tạo thủ công | RAM | RAM |
| Hộ chiếu, nhật ký ảnh, sổ chi nhóm và món đã lưu | Trình duyệt | Trình duyệt |

Dữ liệu trong RAM mất khi backend khởi động lại. Dữ liệu trong trình duyệt chỉ có trên thiết bị và hồ sơ trình duyệt đã dùng.
