const env = require('../config/env')

let customSmsSender = null

function setSmsSenderForTests(sender) {
  customSmsSender = sender
}

function isPlaceholderSmsValue(val) {
  if (!val) return true
  const lower = String(val).trim().toLowerCase()
  return (
    !lower ||
    lower.includes('placeholder') ||
    lower.includes('replace_with_') ||
    lower.includes('your_') ||
    lower.includes('your-')
  )
}

function isSmsConfigured() {
  if (customSmsSender) return true
  if (env.sms.provider !== 'msg91') return false
  return !isPlaceholderSmsValue(env.sms.msg91AuthKey) && !isPlaceholderSmsValue(env.sms.msg91TemplateId)
}

function maskPhone(phone) {
  if (typeof phone !== 'string') return '***'
  const cleaned = phone.trim()
  if (cleaned.length <= 4) return '****'
  const prefix = cleaned.startsWith('+91') ? '+91' : cleaned.slice(0, 2)
  const suffix = cleaned.slice(-4)
  return `${prefix}******${suffix}`
}

function toMsg91Mobile(phone) {
  return String(phone || '').trim().replace(/^\+/, '')
}

async function sendViaMsg91({ phone, otp, expiryMinutes = 5 }) {
  const mobile = toMsg91Mobile(phone)
  if (!mobile) {
    const err = new Error('Invalid mobile number for SMS delivery.')
    err.code = 'SMS_DELIVERY_FAILED'
    throw err
  }

  let response
  try {
    response = await fetch(env.sms.msg91ApiBaseUrl, {
      method: 'POST',
      headers: {
        authkey: env.sms.msg91AuthKey,
        'Content-Type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        template_id: env.sms.msg91TemplateId,
        mobile,
        otp: String(otp),
        otp_length: 6,
        otp_expiry: Number(expiryMinutes) || 5,
        sender: env.sms.msg91SenderId,
      }),
      signal: AbortSignal.timeout(8000),
    })
  } catch {
    if (env.nodeEnv !== 'test') {
      console.error(`[SMS] MSG91 request error while sending OTP to ${maskPhone(phone)}`)
    }
    const deliveryErr = new Error('Unable to send verification SMS right now. Please try again shortly.')
    deliveryErr.code = 'SMS_DELIVERY_FAILED'
    throw deliveryErr
  }

  const data = await response.json().catch(() => null)
  const providerRejected =
    !response.ok ||
    !data ||
    data.type === 'error' ||
    (data.type !== undefined && data.type !== 'success')

  if (providerRejected) {
    if (env.nodeEnv !== 'test') {
      console.error(`[SMS] MSG91 rejected OTP delivery for ${maskPhone(phone)} (status=${response.status})`)
    }
    const deliveryErr = new Error('Unable to send verification SMS right now. Please try again shortly.')
    deliveryErr.code = 'SMS_DELIVERY_FAILED'
    throw deliveryErr
  }

  if (env.nodeEnv !== 'test') {
    console.info(`[SMS] Mobile OTP SMS dispatched to ${maskPhone(phone)}`)
  }
  return {
    provider: 'msg91',
    requestId: typeof data.request_id === 'string' ? data.request_id : '',
  }
}

async function sendSmsOtp({ phone, otp, expiryMinutes = 5 }) {
  if (!isSmsConfigured()) {
    const err = new Error('SMS OTP delivery is not configured yet. Please configure MSG91 credentials in backend .env.')
    err.code = 'SMS_NOT_CONFIGURED'
    throw err
  }

  if (customSmsSender) {
    try {
      const result = await customSmsSender({ phone, otp, expiryMinutes, provider: env.sms.provider })
      if (env.nodeEnv !== 'test') {
        console.info(`[SMS] Mobile OTP SMS dispatched to ${maskPhone(phone)}`)
      }
      return result || { provider: env.sms.provider, requestId: 'test-sms-id' }
    } catch (err) {
      if (err && err.code === 'SMS_NOT_CONFIGURED') {
        throw err
      }
      if (env.nodeEnv !== 'test') {
        console.error(`[SMS] Failed to dispatch OTP SMS to ${maskPhone(phone)}`)
      }
      const deliveryErr = new Error('Unable to send verification SMS right now. Please try again shortly.')
      deliveryErr.code = 'SMS_DELIVERY_FAILED'
      throw deliveryErr
    }
  }

  if (env.sms.provider === 'msg91') {
    return sendViaMsg91({ phone, otp, expiryMinutes })
  }

  const err = new Error('Unsupported SMS provider configured.')
  err.code = 'SMS_NOT_CONFIGURED'
  throw err
}

module.exports = {
  isSmsConfigured,
  sendSmsOtp,
  setSmsSenderForTests,
  maskPhone,
  toMsg91Mobile,
}
