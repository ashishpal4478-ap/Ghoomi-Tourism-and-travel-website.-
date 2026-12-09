const express = require('express')
const { SavedTraveller } = require('../models/SavedTraveller')
const EmergencyContact = require('../models/EmergencyContact')
const { requireDatabase } = require('../middleware/dbReady')
const { requireAuth } = require('../middleware/auth')
const { otpLimiter } = require('../middleware/rateLimiters')
const { validateBody } = require('../middleware/validate')
const {
  updateProfileSchema,
  emailChangeRequestSchema,
  emailChangeVerifySchema,
  phoneVerifyConfirmSchema,
  savedTravellerSchema,
  updateSavedTravellerSchema,
  emergencyContactSchema,
  updateEmergencyContactSchema,
} = require('../validators')
const {
  getProfile,
  updateProfile,
  sendEmailChangeChallenge,
  requestEmailChange,
  verifyEmailChange,
  sendPhoneVerificationOtp,
  verifyPhoneVerificationOtp,
  buildOwnedSubResourceHandlers,
} = require('../controllers/userController')

const router = express.Router()

router.get('/profile', requireDatabase, requireAuth, getProfile)
router.put('/profile', requireDatabase, requireAuth, validateBody(updateProfileSchema), updateProfile)
router.patch('/profile', requireDatabase, requireAuth, validateBody(updateProfileSchema), updateProfile)

router.post('/email/change-challenge', otpLimiter, requireDatabase, requireAuth, sendEmailChangeChallenge)
router.post('/email/change-request', otpLimiter, requireDatabase, requireAuth, validateBody(emailChangeRequestSchema), requestEmailChange)
router.post('/email/change-verify', otpLimiter, requireDatabase, requireAuth, validateBody(emailChangeVerifySchema), verifyEmailChange)

router.post('/phone/send-otp', otpLimiter, requireDatabase, requireAuth, sendPhoneVerificationOtp)
router.post('/phone/verify-otp', otpLimiter, requireDatabase, requireAuth, validateBody(phoneVerifyConfirmSchema), verifyPhoneVerificationOtp)

function mountOwnedSubResource({ basePath, Model, listKey, itemKey, createSchema, updateSchema, notFoundMessage, beforeUpdate }) {
  const handlers = buildOwnedSubResourceHandlers({ Model, listKey, itemKey, notFoundMessage, beforeUpdate })
  router.get(basePath, requireDatabase, requireAuth, handlers.list)
  router.post(basePath, requireDatabase, requireAuth, validateBody(createSchema), handlers.create)
  router.patch(`${basePath}/:id`, requireDatabase, requireAuth, validateBody(updateSchema), handlers.update)
  router.put(`${basePath}/:id`, requireDatabase, requireAuth, validateBody(updateSchema), handlers.update)
  router.delete(`${basePath}/:id`, requireDatabase, requireAuth, handlers.remove)
}

mountOwnedSubResource({
  basePath: '/travellers',
  Model: SavedTraveller,
  listKey: 'travellers',
  itemKey: 'traveller',
  createSchema: savedTravellerSchema,
  updateSchema: updateSavedTravellerSchema,
  notFoundMessage: 'Saved traveller not found.',
})

mountOwnedSubResource({
  basePath: '/emergency-contacts',
  Model: EmergencyContact,
  listKey: 'emergencyContacts',
  itemKey: 'emergencyContact',
  createSchema: emergencyContactSchema,
  updateSchema: updateEmergencyContactSchema,
  notFoundMessage: 'Emergency contact not found.',
  beforeUpdate: (doc, incoming) => {
    if (incoming.contactPhoneE164 !== undefined && incoming.contactPhoneE164 !== doc.contactPhoneE164) {
      doc.verifiedAt = null
    }
  },
})

module.exports = router
