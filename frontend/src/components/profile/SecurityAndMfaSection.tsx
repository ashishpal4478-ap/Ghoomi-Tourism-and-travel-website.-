'use client'

import { Copy, KeyRound, Loader2, MailCheck, PhoneCall, ShieldAlert, ShieldCheck } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { FeedbackBanner } from '@/components/common/FeedbackBanner'
import { useToast } from '@/components/common/ToastProvider'
import { authApi, type AuthUser, type MfaSetupResponse, type MfaStatusResponse } from '@/services/auth-api'
import { ghoomiApi } from '@/services/ghoomi-api'

type SecuritySectionProps = {
  user: AuthUser
  onUserUpdated: (user: AuthUser) => void
}

export function SecurityAndMfaSection({ user, onUserUpdated }: SecuritySectionProps) {
  const { showToast } = useToast()
  const isLocalAccount = !Array.isArray(user.authProviders) || user.authProviders.includes('local')

  // Phone verification state
  const [phoneOtpSent, setPhoneOtpSent] = useState(false)
  const [phoneOtp, setPhoneOtp] = useState('')
  const [phoneBusy, setPhoneBusy] = useState(false)
  const [phoneError, setPhoneError] = useState<string | null>(null)
  const [phoneStatus, setPhoneStatus] = useState<string | null>(null)

  // Email change state
  const [newEmail, setNewEmail] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [stepUpOtp, setStepUpOtp] = useState('')
  const [stepUpSent, setStepUpSent] = useState(false)
  const [pendingEmailOtpStep, setPendingEmailOtpStep] = useState(false)
  const [verifyNewEmailOtp, setVerifyNewEmailOtp] = useState('')
  const [emailBusy, setEmailBusy] = useState(false)
  const [emailError, setEmailError] = useState<string | null>(null)
  const [emailStatus, setEmailStatus] = useState<string | null>(null)

  // MFA state
  const [mfaStatus, setMfaStatus] = useState<MfaStatusResponse | null>(null)
  const [setupData, setSetupData] = useState<MfaSetupResponse | null>(null)
  const [enableTotpCode, setEnableTotpCode] = useState('')
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([])
  const [regenCode, setRegenCode] = useState('')
  const [disablePassword, setDisablePassword] = useState('')
  const [disableCode, setDisableCode] = useState('')
  const [mfaBusy, setMfaBusy] = useState(false)
  const [mfaError, setMfaError] = useState<string | null>(null)
  const [mfaNotice, setMfaNotice] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    authApi
      .getMfaStatus()
      .then((res) => {
        if (active) setMfaStatus(res)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [user.mfaEnabled])

  const handleSendPhoneOtp = async () => {
    if (phoneBusy) return
    setPhoneBusy(true)
    setPhoneError(null)
    setPhoneStatus(null)
    try {
      const res = await ghoomiApi.sendPhoneVerificationOtp()
      setPhoneOtpSent(true)
      setPhoneStatus(res.message || 'Verification OTP sent to your mobile number.')
    } catch (err) {
      setPhoneError(err instanceof Error ? err.message : 'Unable to send phone OTP.')
    } finally {
      setPhoneBusy(false)
    }
  }

  const handleVerifyPhoneOtp = async (e: FormEvent) => {
    e.preventDefault()
    if (phoneBusy) return
    setPhoneBusy(true)
    setPhoneError(null)
    setPhoneStatus(null)
    try {
      const res = await ghoomiApi.verifyPhoneVerificationOtp(phoneOtp.trim())
      onUserUpdated(res.user)
      setPhoneOtpSent(false)
      setPhoneOtp('')
      setPhoneStatus(res.message || 'Mobile number verified.')
      showToast({ type: 'success', title: 'Mobile verified', message: 'Phone verification complete.' })
    } catch (err) {
      setPhoneError(err instanceof Error ? err.message : 'Invalid verification OTP.')
    } finally {
      setPhoneBusy(false)
    }
  }

  const handleSendGoogleStepUp = async () => {
    if (emailBusy) return
    setEmailBusy(true)
    setEmailError(null)
    setEmailStatus(null)
    try {
      const res = await ghoomiApi.requestEmailChangeChallenge()
      setStepUpSent(true)
      setEmailStatus(res.message || 'Step-up verification code sent to your current email.')
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : 'Unable to send step-up verification code.')
    } finally {
      setEmailBusy(false)
    }
  }

  const handleRequestEmailChange = async (e: FormEvent) => {
    e.preventDefault()
    if (emailBusy) return
    setEmailBusy(true)
    setEmailError(null)
    setEmailStatus(null)
    try {
      const res = await ghoomiApi.requestEmailChange({
        newEmail: newEmail.trim().toLowerCase(),
        ...(isLocalAccount ? { currentPassword } : { stepUpOtp: stepUpOtp.trim() }),
      })
      setPendingEmailOtpStep(true)
      setEmailStatus(res.message || 'Verification code sent to your new email address.')
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : 'Unable to request email change.')
    } finally {
      setEmailBusy(false)
    }
  }

  const handleVerifyEmailChange = async (e: FormEvent) => {
    e.preventDefault()
    if (emailBusy) return
    setEmailBusy(true)
    setEmailError(null)
    try {
      const res = await ghoomiApi.verifyEmailChange(verifyNewEmailOtp.trim())
      onUserUpdated(res.user)
      setPendingEmailOtpStep(false)
      setNewEmail('')
      setCurrentPassword('')
      setStepUpOtp('')
      setStepUpSent(false)
      setVerifyNewEmailOtp('')
      setEmailStatus(res.message || 'Email updated successfully.')
      showToast({ type: 'success', title: 'Email updated', message: 'Primary email verified and updated.' })
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : 'Unable to verify new email code.')
    } finally {
      setEmailBusy(false)
    }
  }

  const handleStartMfaSetup = async () => {
    if (mfaBusy) return
    setMfaBusy(true)
    setMfaError(null)
    setMfaNotice(null)
    try {
      const res = await authApi.setupMfa()
      setSetupData(res)
      setRecoveryCodes([])
      setMfaNotice('Add this secret to Google Authenticator, Microsoft Authenticator, or 1Password, then confirm below.')
    } catch (err) {
      setMfaError(err instanceof Error ? err.message : 'Unable to start MFA setup.')
    } finally {
      setMfaBusy(false)
    }
  }

  const handleEnableMfa = async (e: FormEvent) => {
    e.preventDefault()
    if (mfaBusy) return
    setMfaBusy(true)
    setMfaError(null)
    setMfaNotice(null)
    try {
      const res = await authApi.enableMfa(enableTotpCode.trim())
      onUserUpdated(res.user)
      setSetupData(null)
      setEnableTotpCode('')
      setRecoveryCodes(res.recoveryCodes || [])
      setMfaStatus({
        success: true,
        mfaEnabled: true,
        enrolledAt: new Date().toISOString(),
        recoveryCodesRemaining: res.recoveryCodes?.length || 8,
      })
      setMfaNotice('Two-factor authentication is active! Save these recovery codes offline now.')
      showToast({ type: 'success', title: 'MFA Enabled', message: 'Authenticator protection is now active.' })
    } catch (err) {
      setMfaError(err instanceof Error ? err.message : 'Invalid 6-digit authenticator code.')
    } finally {
      setMfaBusy(false)
    }
  }

  const handleRegenerateCodes = async (e: FormEvent) => {
    e.preventDefault()
    if (mfaBusy) return
    setMfaBusy(true)
    setMfaError(null)
    try {
      const res = await authApi.regenerateRecoveryCodes(regenCode.trim())
      setRecoveryCodes(res.recoveryCodes || [])
      setRegenCode('')
      setMfaStatus((prev) =>
        prev ? { ...prev, recoveryCodesRemaining: res.recoveryCodes?.length || 8 } : prev
      )
      setMfaNotice(res.message || 'Recovery codes regenerated.')
    } catch (err) {
      setMfaError(err instanceof Error ? err.message : 'Could not regenerate recovery codes.')
    } finally {
      setMfaBusy(false)
    }
  }

  const handleDisableMfa = async (e: FormEvent) => {
    e.preventDefault()
    if (mfaBusy) return
    setMfaBusy(true)
    setMfaError(null)
    try {
      const res = await authApi.disableMfa({
        ...(isLocalAccount ? { password: disablePassword } : {}),
        code: disableCode.trim(),
      })
      onUserUpdated(res.user)
      setRecoveryCodes([])
      setDisablePassword('')
      setDisableCode('')
      setMfaStatus({ success: true, mfaEnabled: false, enrolledAt: null, recoveryCodesRemaining: 0 })
      setMfaNotice(res.message || 'Two-factor authentication disabled.')
      showToast({ type: 'info', title: 'MFA Disabled', message: 'Two-factor authentication turned off.' })
    } catch (err) {
      setMfaError(err instanceof Error ? err.message : 'Unable to disable MFA.')
    } finally {
      setMfaBusy(false)
    }
  }

  const copySecret = () => {
    if (!setupData?.secret || typeof navigator === 'undefined') return
    void navigator.clipboard.writeText(setupData.secret)
    showToast({ type: 'info', title: 'Copied', message: 'Authenticator secret copied to clipboard.' })
  }

  const isMfaActive = Boolean(user.mfaEnabled || mfaStatus?.mfaEnabled)

  return (
    <div className="space-y-6">
      {/* TOTP Two-Factor Authentication */}
      <section className="rounded-2xl border border-border bg-card p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
              <ShieldCheck aria-hidden="true" className="size-5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-foreground">Two-Factor Authentication (TOTP MFA)</h2>
              <p className="text-xs text-muted-foreground">
                Protect your GHOOMI account and admin actions with an authenticator app &amp; single-use recovery codes.
              </p>
            </div>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              isMfaActive ? 'bg-emerald-500/15 text-emerald-700' : 'bg-muted text-muted-foreground'
            }`}
          >
            {isMfaActive ? 'MFA Active' : 'Not Enrolled'}
          </span>
        </div>

        <FeedbackBanner error={mfaError} status={mfaNotice} />

        {!isMfaActive ? (
          !setupData ? (
            <button
              type="button"
              onClick={handleStartMfaSetup}
              disabled={mfaBusy}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
            >
              {mfaBusy ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />}
              Setup Authenticator App
            </button>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-border bg-muted/40 p-4 text-xs">
                <p className="font-semibold text-foreground">1. Add Setup Key to your Authenticator App:</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <code className="rounded bg-background px-2.5 py-1.5 font-mono text-xs font-bold tracking-wider">
                    {setupData.secret}
                  </code>
                  <button
                    type="button"
                    onClick={copySecret}
                    className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium hover:bg-muted"
                  >
                    <Copy className="size-3.5" />
                    Copy key
                  </button>
                </div>
                <p className="mt-2 break-all text-[11px] text-muted-foreground">
                  OTPAuth URI: <code>{setupData.otpauthUri}</code>
                </p>
              </div>

              <form onSubmit={handleEnableMfa} className="flex flex-wrap items-end gap-3">
                <label className="block flex-1 min-w-[200px]">
                  <span className="mb-1 block text-xs font-semibold">2. Enter 6-digit code to activate</span>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    maxLength={6}
                    value={enableTotpCode}
                    onChange={(e) => setEnableTotpCode(e.target.value)}
                    placeholder="123456"
                    className="recovery-input text-sm"
                  />
                </label>
                <button
                  type="submit"
                  disabled={mfaBusy}
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
                >
                  {mfaBusy && <Loader2 className="size-4 animate-spin" />}
                  Enable MFA
                </button>
                <button
                  type="button"
                  onClick={() => setSetupData(null)}
                  className="inline-flex h-10 items-center rounded-full border border-border px-4 text-xs font-semibold hover:bg-muted"
                >
                  Cancel
                </button>
              </form>
            </div>
          )
        ) : (
          <div className="space-y-5">
            <p className="text-xs text-muted-foreground">
              Recovery codes remaining:{' '}
              <strong className="text-foreground">{mfaStatus?.recoveryCodesRemaining ?? 0}</strong>
            </p>

            {recoveryCodes.length > 0 && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
                <p className="mb-2 text-xs font-bold text-amber-900">
                  Save these single-use recovery codes now — they will not be displayed again:
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {recoveryCodes.map((c) => (
                    <code key={c} className="rounded bg-background px-2 py-1 text-center font-mono text-xs font-semibold">
                      {c}
                    </code>
                  ))}
                </div>
              </div>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              <form onSubmit={handleRegenerateCodes} className="space-y-3 rounded-xl border border-border bg-muted/20 p-4">
                <p className="text-xs font-bold text-foreground">Regenerate Recovery Codes</p>
                <input
                  type="text"
                  required
                  value={regenCode}
                  onChange={(e) => setRegenCode(e.target.value)}
                  placeholder="Current 6-digit TOTP code"
                  className="recovery-input text-xs"
                />
                <button
                  type="submit"
                  disabled={mfaBusy}
                  className="inline-flex h-9 items-center rounded-full border border-border bg-card px-4 text-xs font-semibold hover:bg-muted disabled:opacity-60"
                >
                  Regenerate 8 Codes
                </button>
              </form>

              <form onSubmit={handleDisableMfa} className="space-y-3 rounded-xl border border-destructive/20 bg-destructive/5 p-4">
                <p className="flex items-center gap-1.5 text-xs font-bold text-destructive">
                  <ShieldAlert className="size-3.5" /> Disable MFA
                </p>
                {isLocalAccount && (
                  <input
                    type="password"
                    required
                    value={disablePassword}
                    onChange={(e) => setDisablePassword(e.target.value)}
                    placeholder="Current account password"
                    className="recovery-input text-xs"
                  />
                )}
                <input
                  type="text"
                  required
                  value={disableCode}
                  onChange={(e) => setDisableCode(e.target.value)}
                  placeholder="6-digit TOTP or recovery code"
                  className="recovery-input text-xs"
                />
                <button
                  type="submit"
                  disabled={mfaBusy}
                  className="inline-flex h-9 items-center rounded-full bg-destructive px-4 text-xs font-semibold text-destructive-foreground hover:bg-destructive/90 disabled:opacity-60"
                >
                  Disable Two-Factor Auth
                </button>
              </form>
            </div>
          </div>
        )}
      </section>

      {/* Verified Email Change & Mobile Verification */}
      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-6 shadow-sm">
          <div className="mb-3 flex items-center gap-2">
            <MailCheck className="size-4 text-primary" />
            <h3 className="font-display text-base font-bold text-foreground">Verified Email Change</h3>
          </div>
          <p className="mb-4 text-xs text-muted-foreground">
            Current primary email: <strong className="text-foreground">{user.email}</strong>
          </p>
          <FeedbackBanner error={emailError} status={emailStatus} />

          {!pendingEmailOtpStep ? (
            <form onSubmit={handleRequestEmailChange} className="space-y-3">
              {!isLocalAccount && (
                <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-3 text-xs">
                  <p className="text-muted-foreground">Google accounts require a step-up code sent to your current email.</p>
                  <button
                    type="button"
                    onClick={handleSendGoogleStepUp}
                    disabled={emailBusy}
                    className="rounded-full border border-border bg-card px-3 py-1 font-semibold hover:bg-muted"
                  >
                    {stepUpSent ? 'Resend Current Email Code' : 'Send Step-up Code'}
                  </button>
                  {stepUpSent && (
                    <input
                      type="text"
                      required
                      value={stepUpOtp}
                      onChange={(e) => setStepUpOtp(e.target.value)}
                      placeholder="6-digit code from current email"
                      className="recovery-input text-xs"
                    />
                  )}
                </div>
              )}

              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="New email address"
                className="recovery-input text-xs"
              />
              {isLocalAccount && (
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  className="recovery-input text-xs"
                />
              )}
              <button
                type="submit"
                disabled={emailBusy}
                className="inline-flex h-9 items-center gap-2 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
              >
                {emailBusy && <Loader2 className="size-3.5 animate-spin" />}
                Request Email Change OTP
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyEmailChange} className="space-y-3">
              <input
                type="text"
                required
                maxLength={6}
                value={verifyNewEmailOtp}
                onChange={(e) => setVerifyNewEmailOtp(e.target.value)}
                placeholder="6-digit OTP sent to new email"
                className="recovery-input text-xs"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={emailBusy}
                  className="inline-flex h-9 items-center rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground"
                >
                  Confirm New Email
                </button>
                <button
                  type="button"
                  onClick={() => setPendingEmailOtpStep(false)}
                  className="inline-flex h-9 items-center rounded-full border border-border px-4 text-xs font-semibold"
                >
                  Back
                </button>
              </div>
            </form>
          )}
        </section>

        <section className="rounded-2xl border border-border bg-card p-6 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PhoneCall className="size-4 text-primary" />
              <h3 className="font-display text-base font-bold text-foreground">Mobile Verification</h3>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                user.phoneVerified ? 'bg-emerald-500/15 text-emerald-700' : 'bg-muted text-muted-foreground'
              }`}
            >
              {user.phoneVerified ? 'Verified' : 'Unverified'}
            </span>
          </div>
          <p className="mb-4 text-xs text-muted-foreground">
            Saved mobile: <strong className="text-foreground">{user.phone || 'Not set'}</strong>
          </p>
          <FeedbackBanner error={phoneError} status={phoneStatus} />
          {!user.phone ? (
            <p className="text-xs text-muted-foreground">
              Save a mobile number in your profile above first, then request SMS verification when MSG91 is configured.
            </p>
          ) : user.phoneVerified ? (
            <p className="text-xs text-emerald-700">Your saved mobile number is verified.</p>
          ) : (
            <div className="space-y-3">
              <button
                type="button"
                onClick={handleSendPhoneOtp}
                disabled={phoneBusy}
                className="inline-flex h-9 items-center gap-2 rounded-full border border-border bg-card px-4 text-xs font-semibold hover:bg-muted disabled:opacity-60"
              >
                {phoneBusy && <Loader2 className="size-3.5 animate-spin" />}
                {phoneOtpSent ? 'Resend SMS OTP' : 'Send Verification SMS'}
              </button>
              {phoneOtpSent && (
                <form onSubmit={handleVerifyPhoneOtp} className="flex gap-2">
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={phoneOtp}
                    onChange={(e) => setPhoneOtp(e.target.value)}
                    placeholder="6-digit SMS OTP"
                    className="recovery-input text-xs"
                  />
                  <button
                    type="submit"
                    disabled={phoneBusy}
                    className="inline-flex h-9 shrink-0 items-center rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground"
                  >
                    Verify
                  </button>
                </form>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
