const { z } = require('zod')
const { strictString } = require('./common')

const adminContactStatusSchema = z.object({
  status: z.enum(['NEW', 'IN_REVIEW', 'RESOLVED']),
})

const adminUserStatusSchema = z.object({
  isActive: z.boolean(),
})

const adminProviderUpdateSchema = z.object({
  notes: strictString(500).optional(),
  isActive: z.boolean().optional(),
})

module.exports = {
  adminContactStatusSchema,
  adminUserStatusSchema,
  adminProviderUpdateSchema,
}
