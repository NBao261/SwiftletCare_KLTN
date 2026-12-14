import cron from 'node-cron'

jest.mock('@/services/alertRouting.service', () => ({ escalateUnacknowledgedAlerts: jest.fn() }))
jest.mock('@/services/workOrder.service', () => ({ verifyWorkOrders: jest.fn(), verifyInstallationWorkOrders: jest.fn() }))
jest.mock('@/services/alert.service', () => ({}))
jest.mock('@/socket/dataChanged.util', () => ({ emitDataChanged: jest.fn() }))

import { escalateUnacknowledgedAlerts } from '@/services/alertRouting.service'
import { verifyInstallationWorkOrders, verifyWorkOrders } from '@/services/workOrder.service'
import { ESCALATION_CRON, runEscalation } from '@/jobs/alertEscalation.job'
import { VERIFY_CRON, runVerification } from '@/jobs/recoveryCheck.job'

const escalate = escalateUnacknowledgedAlerts as jest.Mock
const verify = verifyWorkOrders as jest.Mock
const verifyInstall = verifyInstallationWorkOrders as jest.Mock

describe('NFR-15: escalation and recovery checks run every 15 s', () => {
  it('uses valid 6-field expressions that fire 4 times a minute', () => {
    for (const expr of [ESCALATION_CRON, VERIFY_CRON]) {
      expect(cron.validate(expr)).toBe(true)
    }
    expect(ESCALATION_CRON).toBe('*/15 * * * * *')
    expect(VERIFY_CRON.split(' ')[0].split(',')).toHaveLength(4)
  })

  it('skips an escalation tick while the previous run is still going', async () => {
    let finish!: (n: number) => void
    escalate.mockReturnValueOnce(new Promise<number>(resolve => { finish = resolve }))
    const first = runEscalation()
    expect(runEscalation()).toBeUndefined()
    finish(0)
    await first
    escalate.mockResolvedValueOnce(0)
    await runEscalation()
    expect(escalate).toHaveBeenCalledTimes(2)
  })

  it('checks repair and installation Work Orders on the same tick (BR-41, BR-47)', async () => {
    verify.mockResolvedValueOnce({ verified: 1, selfRecovered: 0, escalated: 0 })
    verifyInstall.mockResolvedValueOnce(1)
    await runVerification()
    expect(verify).toHaveBeenCalledTimes(1)
    expect(verifyInstall).toHaveBeenCalledTimes(1)
  })

  it('skips a verification tick while the previous run is still going, and runs again after a failure', async () => {
    verify.mockClear(); verifyInstall.mockClear()
    verifyInstall.mockResolvedValue(0)
    let fail!: (e: Error) => void
    verify.mockReturnValueOnce(new Promise((_, reject) => { fail = reject }))
    const first = runVerification()
    expect(runVerification()).toBeUndefined()
    fail(new Error('db down'))
    await first
    verify.mockResolvedValueOnce({ verified: 0, selfRecovered: 0, escalated: 0 })
    await runVerification()
    expect(verify).toHaveBeenCalledTimes(2)
    expect(verifyInstall).toHaveBeenCalledTimes(2)
  })
})
