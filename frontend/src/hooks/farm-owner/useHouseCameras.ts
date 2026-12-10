import { useQuery } from '@tanstack/react-query';

import { cameraApi } from '@/apis/farm-owner/camera.api';
import type { DeviceStatus } from '@/types';

// Trạng thái phát được video; DEGRADED đã bỏ theo
const READY_STATUSES = new Set<DeviceStatus>(['ONLINE']);
// Chu kỳ hỏi lại khi camera chưa sẵn sàng (hằng giao diện, không có nguồn)
const NOT_READY_POLL_MS = 30_000;

// Camera đang lắp của 1 nhà yến (bỏ camera đã gỡ)
// pollMs: màn thiết lập đọc lại cả khi camera đã online, vì tình trạng camera IP đổi theo heartbeat
export function useHouseCameras(houseId: string | undefined, pollMs?: number) {
  return useQuery({
    queryKey: ['camera-nodes', 'house', houseId],
    queryFn: () => cameraApi.listHouseCameras(houseId!).then(response => response.data.data.filter(camera => !camera.decommissioned_at)),
    enabled: !!houseId,
    // Camera PENDING / OFFLINE / ERROR thì tải lại để thẻ tự chuyển sang phát khi camera lên
    refetchInterval: query => pollMs ?? (query.state.data?.some(camera => !READY_STATUSES.has(camera.status)) ? NOT_READY_POLL_MS : false),
  });
}

// Camera đã gỡ của 1 nhà còn bản ghi để xem lại (gỡ trong 15 ngày)
export function useRemovedRecordedCameras(houseId: string | undefined) {
  return useQuery({
    queryKey: ['camera-nodes', 'house', houseId, 'removed-recordings'],
    queryFn: () => cameraApi.listRemovedRecordedCameras(houseId!).then(response => response.data.data),
    enabled: !!houseId,
  });
}
