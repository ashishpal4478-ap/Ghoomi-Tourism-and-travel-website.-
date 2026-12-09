const mongoose = require('mongoose')

const auditLogSchema = new mongoose.Schema(
  {
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    actorRole: {
      type: String,
      enum: ['ADMIN', 'SYSTEM'],
      default: 'ADMIN',
      required: true,
    },
    action: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    targetModel: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    targetId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    requestIp: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '',
    },
    userAgent: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
  },
  {
    collection: 'audit_logs',
    timestamps: true,
  }
)

auditLogSchema.index({ createdAt: -1 })
auditLogSchema.index({ actor: 1, createdAt: -1 })
auditLogSchema.index({ targetModel: 1, targetId: 1 })

module.exports = mongoose.model('AuditLog', auditLogSchema)
