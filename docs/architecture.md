# Kiến trúc và luồng dữ liệu

[Sơ đồ tổng thể và luồng lập lịch trình](../README.md#kiến-trúc-hệ-thống)

## Đường đi của yêu cầu

| Thao tác | Giao diện | Backend |
| --- | --- | --- |
| Đăng nhập | [Biểu mẫu](../frontend/app/login/login-form.jsx) | [Xác thực](../backend/app/routers/auth.py) |
| Tra cứu điểm đến | [Công cụ khám phá](../frontend/app/travel-tools.jsx) | [Danh mục](../backend/app/routers/destinations.py) |
| Lập lịch | [Trình lập lịch](../frontend/app/itinerary/planner.jsx) | [Lịch trình](../backend/app/routers/itineraries.py) |
| Chia sẻ | [Bảng nhóm](../frontend/app/shared-route.jsx) | [Quyền truy cập bảng](../backend/app/routers/boards.py) |

## Đăng nhập và truy cập dữ liệu riêng

```mermaid
sequenceDiagram
    actor U as Người dùng
    participant W as Next.js
    participant A as FastAPI
    participant D as Kho tài khoản
    U->>W: Nhập email và mật khẩu
    W->>A: POST /auth/login
    A->>D: Tìm tài khoản theo email
    D-->>A: Trả kết quả tra cứu
    alt Thông tin hợp lệ
        A-->>W: Cấp JWT
        W->>A: GET /itineraries kèm Bearer token
        A->>A: Kiểm tra JWT và tài khoản
        A-->>W: Lịch trình của người dùng
    else Thông tin không hợp lệ
        A-->>W: HTTP 401
    end
```

## Dữ liệu và quyền chia sẻ

- Docker Compose lưu tài khoản trong MySQL, lịch trình và bảng nhóm trong MongoDB. Redis lưu kết quả tìm kiếm trong 5 phút.
- Khi chạy Python mặc định, tài khoản và lịch trình nằm trong RAM. Khởi động lại backend sẽ làm mất dữ liệu này.
- Bảng nhóm chứa điểm đến, ngày thứ mấy trong chuyến đi, giờ và các điểm dừng. Thành viên đăng nhập có liên kết được thêm đề xuất. Chỉ chủ bảng được thu hồi liên kết.
- Nhật ký ảnh, hộ chiếu và ngân sách cá nhân không được sao chép vào bảng nhóm.
