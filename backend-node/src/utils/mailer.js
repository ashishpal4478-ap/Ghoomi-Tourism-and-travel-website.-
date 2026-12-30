const crypto = require('crypto')
const nodemailer = require('nodemailer')
const env = require('../config/env')

let customTransporter = null

function setMailTransporterForTests(transporter) {
  customTransporter = transporter
}

function isSmtpConfigured() {
  if (customTransporter) return true
  return Boolean(env.smtp.host && env.smtp.user && env.smtp.pass)
}

function getTransporter() {
  if (customTransporter) return customTransporter
  if (!isSmtpConfigured()) return null

  return nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.secure,
    requireTLS: !env.smtp.secure && env.smtp.port === 587,
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
    auth: {
      user: env.smtp.user,
      pass: env.smtp.pass,
    },
  })
}

async function verifySmtpConnection() {
  const transporter = getTransporter()
  if (!transporter || typeof transporter.verify !== 'function') {
    return false
  }
  return transporter.verify()
}

function maskEmail(email) {
  if (typeof email !== 'string' || !email.includes('@')) {
    return '***'
  }
  const atIndex = email.indexOf('@')
  const name = email.slice(0, atIndex)
  const domain = email.slice(atIndex)
  if (name.length <= 2) {
    return `${name.charAt(0) || '*'}***${domain}`
  }
  return `${name.charAt(0)}***${name.charAt(name.length - 1)}${domain}`
}

function escapeHtml(raw) {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const OTP_TEMPLATES = {
  password_reset: {
    title: 'Ghoomi Password Reset',
    heading: 'Password Reset Verification',
    subject: 'Your Ghoomi Password Reset Code',
    introText: 'You recently requested to reset your password for your Ghoomi account.',
    introHtml:
      'We received a request to reset the password for your Ghoomi account. Use the verification code below to authorize the password reset:',
    ignoreNotice:
      'If you did not request a password reset, you can safely ignore this email. Your account remains secure.',
    ignoreNoticeHtml:
      'If you did not request this password reset, please ignore this email. Your existing password will remain active and secure.',
    logLabel: 'Password reset OTP email',
  },
  signup_verification: {
    title: 'Verify Your Ghoomi Account',
    heading: 'Email Verification Required',
    subject: 'Verify Your Ghoomi Account Code',
    introText: 'Thank you for signing up for Ghoomi! Please verify your email address to activate your account.',
    introHtml:
      'Thank you for registering with Ghoomi. Enter the verification code below to verify your email address and activate your account:',
    ignoreNotice:
      'If you did not create a Ghoomi account, you can safely ignore this email.',
    ignoreNoticeHtml:
      'If you did not create a Ghoomi account with this email address, please ignore this message.',
    logLabel: 'Signup verification OTP email',
  },
  email_login: {
    title: 'Ghoomi Email Sign-In',
    heading: 'Sign-In Verification Code',
    subject: 'Your Ghoomi Sign-In Code',
    introText: 'Use the verification code below to sign in to your Ghoomi account.',
    introHtml:
      'We received a request to sign in to your Ghoomi account without a password. Enter the verification code below to continue:',
    ignoreNotice:
      'If you did not request a sign-in code, you can safely ignore this email. Your account remains secure.',
    ignoreNoticeHtml:
      'If you did not try to sign in to your Ghoomi account, please ignore this message. Your account remains secure.',
    logLabel: 'Email login OTP email',
  },
  email_change: {
    title: 'Confirm Your New Ghoomi Email',
    heading: 'Email Change Verification',
    subject: 'Confirm Your New Ghoomi Email Code',
    introText: 'You requested to update the primary email address on your Ghoomi account.',
    introHtml:
      'We received a request to change the primary email address on your Ghoomi account. Enter the verification code below to confirm ownership of this new email address:',
    ignoreNotice:
      'If you did not request an email change, you can safely ignore this email. Your account remains secure.',
    ignoreNoticeHtml:
      'If you did not request an email change for your Ghoomi account, please ignore this message.',
    logLabel: 'Email change verification OTP email',
  },
  email_change_stepup: {
    title: 'Authorize Ghoomi Email Change',
    heading: 'Verify Existing Account Identity',
    subject: 'Authorize Your Ghoomi Email Change Request',
    introText: 'You requested to verify your existing identity before updating your Ghoomi email address.',
    introHtml:
      'Enter this verification code to confirm you control your current email address before changing your primary Ghoomi email:',
    ignoreNotice:
      'If you did not request this email change authorization, secure your account immediately and ignore this message.',
    ignoreNoticeHtml:
      'If you did not initiate an email change on your Ghoomi account, please secure your account and ignore this message.',
    logLabel: 'Email change step-up OTP email',
  },
}

function buildOtpPlainTextBody({ otp, name, expirationMinutes = 10, purpose = 'password_reset' }) {
  const tpl = OTP_TEMPLATES[purpose] || OTP_TEMPLATES.password_reset
  const greetingName = name ? `${name}` : 'Traveller'
  return [
    `Hello ${greetingName},`,
    '',
    tpl.introText,
    'Your 6-digit verification code is:',
    '',
    `${otp}`,
    '',
    `This code will expire in ${expirationMinutes} minutes.`,
    'For your security, DO NOT share this code with anyone. Ghoomi staff will never ask for your verification code.',
    '',
    tpl.ignoreNotice,
    '',
    'Best regards,',
    'The Ghoomi Travel Team',
  ].join('\n')
}

function buildOtpHtmlBody({ otp, name, expirationMinutes = 10, purpose = 'password_reset' }) {
  const tpl = OTP_TEMPLATES[purpose] || OTP_TEMPLATES.password_reset
  const safeName = escapeHtml(name || 'Traveller')
  const safeOtp = escapeHtml(otp)
  const safeMinutes = Number(expirationMinutes) || 10

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(tpl.title)}</title>
</head>
<body style="margin: 0; padding: 24px; background-color: #F8FAFC; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1E293B;">
  <div style="max-width: 560px; margin: 0 auto; background: #FFFFFF; border-radius: 12px; overflow: hidden; border: 1px solid #E2E8F0; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
    <div style="background: linear-gradient(135deg, #4F46E5 0%, #4338CA 100%); padding: 32px 24px; text-align: center;">
      <h1 style="margin: 0; color: #FFFFFF; font-size: 26px; font-weight: 800; letter-spacing: -0.5px;">GHOOMI</h1>
      <p style="margin: 6px 0 0; color: #E0E7FF; font-size: 14px;">Your Intelligent Travel Companion</p>
    </div>
    <div style="padding: 32px 24px;">
      <h2 style="margin: 0 0 12px; font-size: 20px; font-weight: 700; color: #0F172A;">${escapeHtml(tpl.heading)}</h2>
      <p style="margin: 0 0 12px; font-size: 15px; line-height: 1.6; color: #475569;">
        Hello ${safeName},
      </p>
      <p style="margin: 0 0 20px; font-size: 15px; line-height: 1.6; color: #475569;">
        ${escapeHtml(tpl.introHtml)}
      </p>
      <div style="background-color: #EEF2FF; border: 2px dashed #6366F1; border-radius: 10px; padding: 20px; text-align: center; margin: 24px 0;">
        <span style="font-family: 'Courier New', Courier, monospace; font-size: 34px; font-weight: 800; letter-spacing: 8px; color: #312E81; display: inline-block;">
          ${safeOtp}
        </span>
        <div style="margin-top: 8px; font-size: 13px; font-weight: 600; color: #4F46E5;">
          Valid for ${safeMinutes} minutes
        </div>
      </div>
      <div style="background-color: #FEF2F2; border-left: 4px solid #EF4444; padding: 14px 16px; border-radius: 6px; margin: 24px 0;">
        <div style="font-weight: 700; font-size: 13px; color: #991B1B; margin-bottom: 2px;">SECURITY WARNING</div>
        <div style="font-size: 13px; line-height: 1.5; color: #B91C1C;">
          Never share this verification code with anyone. Ghoomi staff will never ask for this code via email, phone, or messaging apps.
        </div>
      </div>
      <p style="margin: 20px 0 0; font-size: 14px; line-height: 1.5; color: #64748B;">
        ${escapeHtml(tpl.ignoreNoticeHtml)}
      </p>
    </div>
    <div style="background-color: #F1F5F9; padding: 20px 24px; text-align: center; border-top: 1px solid #E2E8F0;">
      <p style="margin: 0; font-size: 12px; color: #94A3B8;">
        &copy; 2026 Ghoomi Travel Technologies. All rights reserved.
      </p>
    </div>
  </div>
</body>
</html>`
}

async function dispatchOtpEmail({ to, otp, name, expirationMinutes = 10, purpose = 'password_reset' }) {
  const transporter = getTransporter()
  if (!transporter) {
    const err = new Error('Email OTP delivery is not configured yet. Please configure SMTP credentials in backend .env.')
    err.code = 'SMTP_NOT_CONFIGURED'
    throw err
  }

  const tpl = OTP_TEMPLATES[purpose] || OTP_TEMPLATES.password_reset
  const envelopeFrom = (env.smtp.user || env.smtp.from || 'no-reply@ghoomi.example').trim()
  const configuredFrom = (env.smtp.from || envelopeFrom).trim()
  const fromHeader = configuredFrom.includes('<') ? configuredFrom : `Ghoomi Travel <${configuredFrom}>`
  const senderDomain = (envelopeFrom.split('@')[1] || 'ghoomi.example').replace(/[^a-zA-Z0-9.-]/g, '')
  const entityRefId = crypto.randomUUID()
  const messageId = `<${entityRefId}@${senderDomain}>`
  const text = buildOtpPlainTextBody({ otp, name, expirationMinutes, purpose })
  const html = buildOtpHtmlBody({ otp, name, expirationMinutes, purpose })

  try {
    const info = await transporter.sendMail({
      from: fromHeader,
      replyTo: configuredFrom,
      to,
      subject: tpl.subject,
      text,
      html,
      messageId,
      envelope: {
        from: envelopeFrom,
        to,
      },
      headers: {
        // Prevent Gmail/Google Workspace from grouping separate OTP codes into trashed/archived threads.
        'X-Entity-Ref-ID': entityRefId,
        'Auto-Submitted': 'auto-generated',
      },
    })
    if (env.nodeEnv !== 'test') {
      console.info(`[MAIL] ${tpl.logLabel} accepted by SMTP relay (not guaranteed inbox placement):`, {
        recipient: maskEmail(to),
        queuedBySmtp: Boolean(Array.isArray(info?.accepted) && info.accepted.length > 0),
        acceptedCount: Array.isArray(info?.accepted) ? info.accepted.length : 0,
        rejectedCount: Array.isArray(info?.rejected) ? info.rejected.length : 0,
        response: info?.response || '',
        messageId: info?.messageId || messageId,
        entityRefId,
      })
    }
    return info
  } catch (err) {
    if (env.nodeEnv !== 'test') {
      console.error(`[MAIL] Failed to dispatch OTP email to ${maskEmail(to)}`)
    }
    const deliveryErr = new Error('Failed to send verification email. Please try again shortly.')
    deliveryErr.code = 'EMAIL_DELIVERY_FAILED'
    throw deliveryErr
  }
}

function sendOtpEmail({ to, otp, name, expirationMinutes = 10 }) {
  return dispatchOtpEmail({ to, otp, name, expirationMinutes, purpose: 'password_reset' })
}

function sendSignupOtpEmail({ to, otp, name, expirationMinutes = 10 }) {
  return dispatchOtpEmail({ to, otp, name, expirationMinutes, purpose: 'signup_verification' })
}

function sendEmailLoginOtpEmail({ to, otp, name, expirationMinutes = 10 }) {
  return dispatchOtpEmail({ to, otp, name, expirationMinutes, purpose: 'email_login' })
}

function sendEmailChangeOtpEmail({ to, otp, name, expirationMinutes = 10 }) {
  return dispatchOtpEmail({ to, otp, name, expirationMinutes, purpose: 'email_change' })
}

function sendEmailChangeStepUpOtpEmail({ to, otp, name, expirationMinutes = 10 }) {
  return dispatchOtpEmail({ to, otp, name, expirationMinutes, purpose: 'email_change_stepup' })
}

module.exports = {
  isSmtpConfigured,
  verifySmtpConnection,
  sendOtpEmail,
  sendSignupOtpEmail,
  sendEmailLoginOtpEmail,
  sendEmailChangeOtpEmail,
  sendEmailChangeStepUpOtpEmail,
  setMailTransporterForTests,
  maskEmail,
  buildOtpPlainTextBody,
  buildOtpHtmlBody,
}
