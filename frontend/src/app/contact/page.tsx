'use client'

import { CheckCircle2, CircleAlert, Loader2, Mail } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { GhoomiAppShell } from '@/components/ghoomi/app-shell'
import { useToast } from '@/components/ghoomi/toast-provider'
import { authApi } from '@/services/auth-api'
import { ghoomiApi } from '@/services/ghoomi-api'

export default function ContactPage() {
  const { showToast } = useToast()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<string | null>(null)

  useEffect(() => {
    authApi
      .me()
      .then((res) => {
        setName((prev) => prev || res.user.name)
        setEmail((prev) => prev || res.user.email)
        setPhone((prev) => prev || res.user.phone)
      })
      .catch(() => {})
  }, [])

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (submitting) return
    setError(null)
    setStatus(null)
    if (!name.trim() || !email.trim() || !phone.trim() || message.trim().length < 5) {
      const msg = 'Invalid information. Please check your details.'
      setError(msg)
      showToast({ type: 'error', title: 'Check your details', message: msg })
      return
    }
    setSubmitting(true)

    try {
      const res = await ghoomiApi.submitContact({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        subject: subject.trim() || 'General Inquiry',
        message: message.trim(),
      })
      const msg = res.message || 'Message sent successfully!'
      setStatus(msg)
      showToast({ type: 'success', title: 'Message sent', message: msg })
      setSubject('')
      setMessage('')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Something went wrong. Please try again.'
      setError(msg)
      showToast({ type: 'error', title: 'Submission failed', message: msg })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <GhoomiAppShell
      title="Contact GHOOMI Support"
      subtitle="Have questions about a trip plan, partner onboarding, or an existing booking? Send us a message directly—no login required."
    >
      <div className="mx-auto max-w-2xl rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex items-center gap-2.5 border-b border-border pb-4">
          <span className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Mail aria-hidden="true" className="size-5" />
          </span>
          <div>
            <h2 className="font-display text-lg font-bold text-foreground">Send a Message</h2>
            <p className="text-xs text-muted-foreground">Saved securely to our support inbox in MongoDB.</p>
          </div>
        </div>

        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-foreground">Full Name</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="recovery-input text-sm"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-foreground">Email Address</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="recovery-input text-sm"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-foreground">Mobile Number</span>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="10-digit or +91 number"
                className="recovery-input text-sm"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-foreground">Subject</span>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Trip query or support"
                className="recovery-input text-sm"
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-foreground">Message</span>
            <textarea
              required
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Tell us how we can help..."
              className="recovery-input text-sm"
            />
          </label>

          {error && (
            <p role="alert" className="flex items-center gap-2 rounded-lg border border-destructive/20 bg-destructive/[0.06] px-3 py-2.5 text-xs font-medium text-destructive">
              <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
              {error}
            </p>
          )}

          {status && (
            <p role="status" className="flex items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2.5 text-xs font-medium text-teal-800">
              <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />
              {status}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-[0_8px_20px_-8px_rgb(37_99_235/0.55)] transition hover:bg-primary/90 disabled:opacity-60"
          >
            {submitting && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
            {submitting ? 'Sending message...' : 'Send Message'}
          </button>
        </form>
      </div>
    </GhoomiAppShell>
  )
}
