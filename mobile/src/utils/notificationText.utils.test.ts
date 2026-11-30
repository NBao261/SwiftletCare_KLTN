import { afterEach, describe, expect, it } from '@jest/globals'
import { useLanguageStore } from '@/stores/languageStore'
import { translateNotificationText } from '@/utils/notificationText.utils'

const setLanguage = (language: 'vi' | 'en') => useLanguageStore.setState({ language })

describe('translateNotificationText', () => {
  afterEach(() => setLanguage('vi'))

  it('tiếng Việt giữ nguyên chuỗi backend', () => {
    setLanguage('vi')
    expect(translateNotificationText('Cần duyệt: Demo Farm Owner đã sửa ngưỡng')).toBe('Cần duyệt: Demo Farm Owner đã sửa ngưỡng')
  })

  it('tiêu đề trong chuông của chuyên gia', () => {
    setLanguage('en')
    expect(translateNotificationText('Nhắc việc: Demo Farm Owner nhờ viết kết luận mùa vụ')).toBe(
      'Reminder: Demo Farm Owner asks you to conclude a harvest season',
    )
    expect(translateNotificationText('Cần duyệt: Demo Farm Owner đã sửa vòng đếm')).toBe(
      'Review needed: Demo Farm Owner changed the counting ring',
    )
    expect(translateNotificationText('Cần duyệt: Demo Farm Owner đề xuất hệ số điều khiển mờ')).toBe(
      'Review needed: Demo Farm Owner proposed fuzzy control coefficients',
    )
    expect(translateNotificationText('Cảnh báo chờ kiểm chứng: Tiếng ồn bất thường tại B · Tầng 1')).toBe(
      'Alert awaiting verdict: Abnormal noise at B · Tầng 1',
    )
  })

  it('nội dung: nơi chốn dịch, tên riêng giữ nguyên', () => {
    setLanguage('en')
    expect(translateNotificationText('Nhà "Nhà 38 Trường Thọ"')).toBe('House "Nhà 38 Trường Thọ"')
    expect(translateNotificationText('Camera demo-cam-c1: thay đổi đã được áp dụng, chờ chuyên gia giữ, hoàn tác hoặc chỉnh lại.')).toBe(
      'Camera demo-cam-c1: the change is applied and waits for the expert to keep, revert or adjust it.',
    )
    expect(translateNotificationText('Zone "A · Tầng 1": gợi ý của hệ thống chờ chuyên gia duyệt hoặc từ chối.')).toBe(
      'Zone "A · Tầng 1": the system suggestion waits for the expert to approve or reject it.',
    )
  })

  it('quyết định của chuyên gia: tiêu đề, nơi, lý do', () => {
    setLanguage('en')
    expect(translateNotificationText('Chuyên gia Demo Expert đã hoàn tác thay đổi mức giảm tỷ lệ chim về của chủ nhà yến')).toMatch(
      /^Expert Demo Expert reverted the owner's change of the /,
    )
    expect(translateNotificationText('Nhà "B · Nhà đếm chim" lúc 28/11/2026 17:30. Lý do: Ngưỡng quá cao')).toBe(
      'House "B · Nhà đếm chim" at 28/11/2026 17:30. Reason: Ngưỡng quá cao',
    )
  })

  it('nội dung cảnh báo: danh sách vượt ngưỡng kèm ghi chú NH3/CO2', () => {
    setLanguage('en')
    expect(
      translateNotificationText(
        'Nhiệt độ 36.2 (vượt ngưỡng 35), Ánh sáng 120 (vượt ngưỡng 50). NH3, CO2 chỉ để theo dõi và cảnh báo theo ngưỡng của ' +
          'Zone (chưa có giới hạn chuẩn cho nhà yến); quạt không tự chạy theo chỉ số này',
      ),
    ).toBe(
      'Temperature 36.2 (above threshold 35), Light 120 (above threshold 50). NH3 and CO2 are only monitored and alerted ' +
        'against the Zone thresholds (no standard limit for swiftlet houses yet); the fan does not run on these readings',
    )
    expect(translateNotificationText('Độ ẩm 60 (dưới ngưỡng 75)')).toBe('Humidity 60 (below threshold 75)')
  })

  it('nội dung cảnh báo: dự báo, tỷ lệ chim về, giờ chạy bơm, firmware, ghi chú tự đóng', () => {
    setLanguage('en')
    expect(translateNotificationText('Dự báo khoảng 25 phút nữa độ ẩm xuống 68% (ngưỡng 75%)')).toBe(
      'In about 25 minutes humidity is forecast to fall to 68% (threshold 75%)',
    )
    expect(
      translateNotificationText('Tỷ lệ chim về 61.0%, giảm 22.5% so với trung bình 7 ngày trước (78.7%); mưa trong phiên đếm 4 mm'),
    ).toBe('Return rate 61.0%, down 22.5% from the average of the previous 7 days (78.7%); rain during the counting session 4 mm')
    expect(
      translateNotificationText(
        'bơm phun sương của demo-ctl-a1 (A · Tầng 1) đã chạy 512 giờ / 1.200 lần đóng cắt kể từ lần bảo trì trước ' +
          '(mốc 500 giờ hoặc 100.000 lần). Xác nhận cảnh báo sau khi bảo trì để đếm lại từ 0.',
      ),
    ).toMatch(/^The misting pump of demo-ctl-a1 \(A · Tầng 1\) has run 512 hours/i)
    expect(translateNotificationText('Bơm phun sương bật nhưng dòng chỉ 0.10 A (bình thường 1.20 A)')).toMatch(/is on but draws only 0\.10 A/)
    expect(translateNotificationText('Bộ điều khiển vừa khởi động lại bất thường')).toBe('The controller restarted unexpectedly')
    expect(translateNotificationText('Thiết bị đã kết nối lại')).toBe('The device reconnected')
    expect(translateNotificationText('Thiết bị demo-ctl-a1 báo SENSOR_FAULT')).toBe('Device demo-ctl-a1 reported Sensor fault')
  })

  it('điều kiện luật khuyến nghị: mã chỉ số thành nhãn', () => {
    setLanguage('en')
    expect(translateNotificationText('Khuyến nghị từ luật "Ẩm thấp" (TIME_IN_RANGE ≤ 60 trong 3 ngày)')).toMatch(
      /^Recommendation from rule "Ẩm thấp" \(.+ ≤ 60 over 3 days\)$/,
    )
    expect(
      translateNotificationText('Luật "Ẩm thấp": RETURN_RATE ≥ 5 trong 7 ngày. Mở mục Khuyến nghị để chấp nhận hoặc từ chối.'),
    ).not.toMatch(/RETURN_RATE|trong/)
  })

  it('phiếu công việc, thiết bị, gợi ý hệ số, ngưỡng mặc định', () => {
    setLanguage('en')
    expect(translateNotificationText('Phiếu công việc mới: Sửa chữa: Vượt ngưỡng')).toMatch(/^New work order: .+/)
    expect(translateNotificationText('Phiếu công việc mới: Sửa chữa: Vượt ngưỡng')).not.toMatch(/Phiếu|Sửa chữa/)
    expect(translateNotificationText('Nhận làm thay Demo Technician')).toBe('Took over from Demo Technician')
    expect(translateNotificationText('Lệnh RESTART đã được gửi tới demo-ctl-a1 ở Zone "Tầng 1".')).toBe(
      'Command RESTART was sent to demo-ctl-a1 in Zone "Tầng 1".',
    )
    expect(translateNotificationText('Thiết bị demo-cam-c1 đã được gỡ khỏi nhà "C". Lý do: Hỏng')).toBe(
      'Device demo-cam-c1 was removed from house "C". Reason: Hỏng',
    )
    expect(translateNotificationText('Cần ít nhất 7 ngày dữ liệu từ firmware ≥ 1.1.0 (hiện có 2.5 ngày)')).toBe(
      'Needs at least 7 days of data from firmware ≥ 1.1.0 (now 2.5 days)',
    )
    expect(
      translateNotificationText('Tầng 1: humidity_min 70 (mặc định mới 75). Ngưỡng các Zone giữ nguyên; đặt lại hoặc sửa nếu cần.'),
    ).toMatch(/^Tầng 1: .+ 70 \(new default 75\)\. Zone thresholds stay as they are/)
  })

  it('chữ "tại" giữa câu không làm câu bị dịch dở', () => {
    setLanguage('en')
    const sentence = 'Chưa có dữ liệu để kiểm phục hồi: chủ nhà yến kiểm tại nhà yến khi duyệt'
    expect(translateNotificationText(sentence)).toBe('No data to check the recovery yet: the owner checks at the swiftlet house when approving')
    expect(translateNotificationText('Một câu lạ có chữ tại nhà yến')).toBe('Một câu lạ có chữ tại nhà yến')
  })

  it('câu không khớp mẫu nào thì giữ nguyên', () => {
    setLanguage('en')
    expect(translateNotificationText('demo-ctl-a1: mức ồn cao hơn nền theo giờ (dữ liệu demo)')).toBe(
      'demo-ctl-a1: mức ồn cao hơn nền theo giờ (dữ liệu demo)',
    )
  })
})
