import * as deviceService from '@/services/device.service'
import logger from '@/utils/logger.util'

export async function handleOtaProgress(topicParts: string[], message: Record<string, unknown>): Promise<void> {
  try {
    await deviceService.recordOtaProgress(message)
  } catch (err) {
    logger.warn('otaProgress.handler: could not process', { topicParts, err: (err as Error).message })
  }
}
