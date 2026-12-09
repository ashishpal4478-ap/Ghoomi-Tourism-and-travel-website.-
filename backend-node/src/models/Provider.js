const mongoose = require('mongoose')

const PROVIDER_VERTICALS = ['PLANNING', 'FLIGHT', 'RAIL', 'BUS', 'CAB', 'STAY', 'AI', 'PAYMENT']
const PROVIDER_MODES = ['PLANNING_ONLY', 'REDIRECT', 'LIVE_SEARCH_EXTERNAL_CHECKOUT', 'DIRECT_BOOKING']

const providerSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 80,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    vertical: {
      type: String,
      enum: PROVIDER_VERTICALS,
      required: true,
    },
    capabilityMode: {
      type: String,
      enum: PROVIDER_MODES,
      default: 'PLANNING_ONLY',
      required: true,
    },
    credentialsConfigured: {
      type: Boolean,
      default: false,
    },
    supportsLiveQuotes: {
      type: Boolean,
      default: false,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    collection: 'providers',
    timestamps: true,
  }
)

providerSchema.index({ code: 1 }, { unique: true, name: 'uniq_provider_code' })
providerSchema.index({ isActive: 1, vertical: 1 })

module.exports = {
  Provider: mongoose.model('Provider', providerSchema),
  PROVIDER_VERTICALS,
  PROVIDER_MODES,
}
