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
    auth: {
      user: env.smtp.user,
      pass: env.smtp.pass,
    },
  })
}

async function sendOtpEmail({ to, otp, name }) {
  const transporter = getTransporter()
  if (!transporter) {
    const err = new Error('Email OTP delivery is not configured yet. Please configure SMTP credentials in backend .env.')
    err.code = 'SMTP_NOT_CONFIGURED'
    throw err
  }

  const info = await transporter.sendMail({
    from: env.smtp.from,
    to,
    subject: 'GHOOMI Password Reset Verification Code',
    text: `Hello ${name || 'Traveller'},\n\nYour GHOOMI password reset OTP is: ${otp}\nThis code expires in 10 minutes.\n\nIf you did not request this, please ignore this email.`,
    html: `<p>Hello ${name || 'Traveller'},</p><p>Your GHOOMI password reset OTP is: <strong style="font-size:18px;letter-spacing:2px;">${otp}</strong></p><p>This code expires in <strong>10 minutes</strong>.</p><p>If you did not request this, please ignore this email.</p>`,
  })

  return info
}

module.exports = {
  isSmtpConfigured,
  sendOtpEmail,
  setMailTransporterForTests,
}
