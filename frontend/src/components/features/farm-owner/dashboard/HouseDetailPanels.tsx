import { useMemo } from 'react';

import ControlSubsystemPanel from '@/components/features/farm-owner/dashboard/ControlSubsystemPanel';
import EnvSensorPanel from '@/components/features/farm-owner/dashboard/EnvSensorPanel';
import OutdoorWeatherCard from '@/components/features/farm-owner/dashboard/OutdoorWeatherCard';
import { getAnomalies } from '@/components/features/farm-owner/dashboard/dashboardMetrics';
import LiveCameraCard from '@/components/features/farm-owner/vision/LiveCameraCard';
import { useZonesEnvironment } from '@/hooks/farm-owner/useFarmOwnerDashboard';
import type { ScopeFilterState } from '@/hooks/shared/useScopeFilter';

// Tổng quan 1 nhà: camera trực tiếp bên trái, số đo cảm biến bên phải, trạng thái điều khiển ở dưới
export default function HouseDetailPanels({ scope }: { scope: ScopeFilterState }): JSX.Element {
  const { houseId, houseName, zones, zone: scopeZone } = scope;

  // Cảm biến và điều khiển luôn cùng 1 Zone: Zone đang lọc, chưa lọc thì Zone đầu của nhà
  const zone = scopeZone ?? zones[0];
  const zoneList = useMemo(() => (zone ? [zone] : []), [zone]);
  const env = useZonesEnvironment(zoneList);
  const anomalies = env.thresholds ? getAnomalies(env.readings, env.thresholds) : undefined;

  return (
    <>
      {/* Hai hàng cao gần bằng nhau: camera (giữ đúng tỉ lệ hình) cạnh số đo trong nhà, rồi điều khiển cạnh thời tiết */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="xl:self-start">
          <LiveCameraCard houseId={houseId} houseName={houseName} compact />
        </div>
        <EnvSensorPanel zone={zone} env={env} />
        <ControlSubsystemPanel
          zoneName={zone?.name ?? houseName}
          relayStates={env.relayStates}
          controlMode={env.controlMode}
          controlOutput={env.controlOutput}
          tooHot={anomalies?.tooHot ?? false}
          staleSince={env.isLoading || env.isActive ? undefined : env.lastSyncedAt}
        />
        <OutdoorWeatherCard zoneId={zone?._id} houseId={houseId} />
      </div>
    </>
  );
}
