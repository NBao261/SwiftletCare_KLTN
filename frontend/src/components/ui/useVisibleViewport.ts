import { useEffect, useState } from 'react'

export interface VisibleViewport {
  top: number
  height: number
  // px từ đáy vùng nhìn thấy tới đáy màn hình (phần bàn phím đang chiếm)
  bottom: number
}

// Vùng nhìn thấy khi bàn phím điện thoại mở: trình duyệt chỉ co visualViewport, lớp fixed inset-0 vẫn cao cả màn hình
// nên popup bị bàn phím che; null = không có bàn phím (hoặc trình duyệt không có visualViewport), giữ kiểu cũ
export function useVisibleViewport(active: boolean): VisibleViewport | null {
  const [viewport, setViewport] = useState<VisibleViewport | null>(null)

  useEffect(() => {
    const visual = window.visualViewport
    if (!active || !visual) return
    const update = (): void => {
      const covered = window.innerHeight - visual.height - visual.offsetTop
      // Lệch dưới 1 px là sai số làm tròn, không phải bàn phím
      setViewport(covered > 1 ? { top: visual.offsetTop, height: visual.height, bottom: covered } : null)
    }
    update()
    visual.addEventListener('resize', update)
    visual.addEventListener('scroll', update)
    return () => {
      visual.removeEventListener('resize', update)
      visual.removeEventListener('scroll', update)
      setViewport(null)
    }
  }, [active])

  return viewport
}
