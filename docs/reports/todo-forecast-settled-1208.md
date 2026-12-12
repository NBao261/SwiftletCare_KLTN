# Cảnh báo dự báo do số đo quyết, bằng chứng gọn lại (08/12/2026, gap G-41)

Tài liệu: Report 3 4.5.0 (ALERT-FR-011, ALERT-FR-014, BR-49, MF-04), Report 4 2.5.0 (AD-02, AD-04, job `forecast`), BM03 1.8 dòng 28. File này là các bước làm code.

## 1. Vì sao đổi

Thấy trên staging ngày 07/12/2026:

- Hàng chờ kiểm chứng có 12 cảnh báo, phần lớn là "Sắp vượt ngưỡng" mức Thấp, có cái từ mấy ngày trước.
- "Sắp vượt ngưỡng" là dự báo cho vài chục phút tới:
  - kỹ thuật viên ra nhà không thấy được gì;
  - chuyên gia không có gì để kết luận, vì số đo sau đó sẽ tự cho biết dự báo trúng hay trượt.
- Lúc 21:20 chim đã ở trong nhà, nên số chim ra vào trong bằng chứng của cảnh báo độ ẩm hay cảm biến không nói lên điều gì.

## 2. Quy tắc mới

| Loại | Số chim và video trong bằng chứng | Kỹ thuật viên kiểm tra tại chỗ | Chuyên gia kết luận |
| --- | --- | --- | --- |
| Tiếng ồn bất thường (`NOISE_ANOMALY`) | Giữ | Giữ | Giữ |
| Cảm biến bất thường (`SENSOR_ANOMALY`) | Bỏ | Giữ (thấy hỏng thì mở phiếu sửa) | Giữ |
| Tỷ lệ về tổ giảm (`LOW_RETURN_RATE`) | Như cũ: số liệu cả ngày, video phiên chiều | Giữ | Giữ |
| Sắp vượt ngưỡng (`FORECAST_BREACH`) | Không có bằng chứng | **Bỏ** | **Bỏ**: số đo quyết |

Cách đóng cảnh báo "Sắp vượt ngưỡng" (ALERT-FR-011):

- `REACHED`: số đo đã vượt ngưỡng của chính chỉ số được dự báo. Cảnh báo vượt ngưỡng thường (`THRESHOLD_BREACH`, MF-02) tiếp quản.
- `NOT_REACHED`: dự báo không còn vượt ngưỡng, ví dụ phun sương đã kéo độ ẩm lên.
- Lưu ở `metadata.outcome`; câu ghi chú lúc đóng cũng nói rõ kết quả nào.

Cảnh báo vẫn báo cho kỹ thuật viên như mọi cảnh báo của MF-02, để họ biết trước mà xử lý (ví dụ chỉnh tay). BR-49 không còn đếm loại này.

## 3. Các bước

| Bước | Nội dung | Người làm | Phụ thuộc |
| --- | --- | --- | --- |
| B-1 | Bỏ `FORECAST_BREACH` khỏi `INFERRED_ALERT_TYPES`; tự động không còn yêu cầu kiểm tra tại chỗ, không vào hàng chờ, không có bằng chứng, không được nhắc chuyên gia. Bỏ khỏi `FALSE_ALERT_GROUP` (BR-49) | Bảo | PR tài liệu |
| B-2 | `scanForecastBreaches` ghi `metadata.outcome` là `REACHED` hoặc `NOT_REACHED` lúc tự đóng | Bảo | — |
| B-3 | Bằng chứng: số chim và link video chỉ cho `NOISE_ANOMALY` | Bảo | — |
| B-4 | `api-spec.yaml`, test backend | Bảo | B-1…B-3 |
| W-1 | Web: bỏ "Sắp vượt ngưỡng" khỏi bộ lọc và danh sách loại suy luận; bằng chứng cảm biến không còn thẻ số chim; chi tiết cảnh báo dự báo hiện kết quả | Bảo | B-1…B-3 |
| M-1 | Mobile: màn kiểm chứng bỏ "Sắp vượt ngưỡng" khỏi danh sách loại suy luận và bộ lọc; bằng chứng cảm biến không còn số chim; chi tiết cảnh báo dự báo hiện kết quả. Đã làm phần Farm Owner và chuyên gia (09/12/2026, Len): chi tiết cảnh báo của chuyên gia có dòng "Kết quả dự báo"; còn chạy thử trên máy thật | Len | B-1…B-3 |

B-1…B-4 và W-1 gộp trong một PR. M-1 là PR riêng của Len.

## 4. Dữ liệu đã có

- Không cần migration: cảnh báo dự báo cũ tự rời hàng chờ, vì mọi truy vấn lọc theo `INFERRED_ALERT_TYPES`.
- Kết luận đã ghi trên cảnh báo cũ vẫn giữ.
- Yêu cầu kiểm tra tại chỗ cũ chưa trả lời vẫn trả lời được, nhưng không tạo yêu cầu mới.
