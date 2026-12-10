import { Request, Response } from 'express'
import * as installationPlanService from '@/services/installationPlan.service'
import type { InstallationPlanStatus, PlanProblem } from '@/models/installationPlan.model'
import { asyncHandler } from '@/utils/asyncHandler.util'

const planInput = (req: Request): installationPlanService.PlanInput => ({
  zones: (req.body.zones as Array<{ zone_id: string; controllers: number }>).map(z => ({ zoneId: z.zone_id, controllers: z.controllers })),
  cameras: req.body.cameras as number,
  note: req.body.note as string | undefined,
  extraChecklist: req.body.extra_checklist as string[] | undefined,
  skipChecklist: req.body.skip_checklist as installationPlanService.PlanInput['skipChecklist'],
})

export const list = asyncHandler(async (req: Request, res: Response) => {
  const { records, total, page, limit } = await installationPlanService.listPlans(req.user, {
    houseId: req.query.houseId as string | undefined,
    status: req.query.status as InstallationPlanStatus | undefined,
    page: req.query.page as string | undefined,
    limit: req.query.limit as string | undefined,
  })
  res.json({ success: true, data: records, meta: { total, page, limit } })
})

export const create = asyncHandler(async (req: Request, res: Response) => {
  const plan = await installationPlanService.createPlan(req.user, req.body.house_id as string, planInput(req))
  res.status(201).json({ success: true, data: plan })
})

export const getOne = asyncHandler(async (req: Request, res: Response) => {
  res.json({ success: true, data: await installationPlanService.getPlan(req.params.id, req.user) })
})

export const update = asyncHandler(async (req: Request, res: Response) => {
  res.json({ success: true, data: await installationPlanService.updatePlan(req.params.id, req.user, planInput(req)) })
})

export const submit = asyncHandler(async (req: Request, res: Response) => {
  res.json({ success: true, data: await installationPlanService.submitPlan(req.params.id, req.user) })
})

export const cancel = asyncHandler(async (req: Request, res: Response) => {
  res.json({ success: true, data: await installationPlanService.cancelPlan(req.params.id, req.user, req.body.reason as string) })
})

export const returnPlan = asyncHandler(async (req: Request, res: Response) => {
  res.json({ success: true, data: await installationPlanService.returnPlan(req.params.id, req.user, req.body.reason as string) })
})

export const allocate = asyncHandler(async (req: Request, res: Response) => {
  const items = (req.body.items as Array<{ index: number; provisioned_device_id: string }>)
    .map(item => ({ index: item.index, provisionedDeviceId: item.provisioned_device_id }))
  res.json({ success: true, data: await installationPlanService.allocatePlan(req.params.id, req.user, items) })
})

export const receive = asyncHandler(async (req: Request, res: Response) => {
  res.json({ success: true, data: await installationPlanService.receiveDevice(req.params.id, req.user, req.body.deviceId as string) })
})

export const report = asyncHandler(async (req: Request, res: Response) => {
  const plan = await installationPlanService.reportProblem(req.params.id, req.user, {
    index: req.body.index as number,
    problem: req.body.problem as PlanProblem,
    note: req.body.note as string | undefined,
  }, req.file)
  res.json({ success: true, data: plan })
})
