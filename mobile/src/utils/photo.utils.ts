export interface PhotoSize {
  width: number
  height: number
}

// Cỡ lớn nhất của ảnh nằm trọn trong khung mà vẫn giữ tỉ lệ; chưa biết tỉ lệ (ảnh đang tải) thì là ô vuông
export function getFittedPhotoSize(aspectRatio: number | null, frame: PhotoSize): PhotoSize {
  const ratio = aspectRatio && Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : 1
  const width = Math.min(frame.width, frame.height * ratio)
  return { width, height: width / ratio }
}
