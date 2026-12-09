import * as farmAccess from '@/utils/farmAccess.util'

// Trước khi thông số của farm có chuyên gia chỉ do chuyên gia chỉnh, Farm Owner sửa được và mở mục duyệt.
// Các mục đó còn chờ chuyên gia giữ hoặc hoàn tác, nên test tạo chúng theo đường cũ bằng cách bỏ chặn
export function allowLegacyOwnerChanges() {
  return jest.spyOn(farmAccess, 'assertParameterEditor').mockImplementation(() => undefined)
}
