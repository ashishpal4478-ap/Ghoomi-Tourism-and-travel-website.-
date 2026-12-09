'use client'

import { Loader2, Mail } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { FeedbackBanner } from '@/components/common/FeedbackBanner'
import { useToast } from '@/components/common/ToastProvider'
import { GhoomiAppShell } from '@/components/layout/AppShell'
import { authApi } from '@/services/auth-api'
import { ghoomiApi, type ContactMessageRecord } from '@/services/ghoomi-api'

export default function ContactPage() {
  const { showToast } = useToast()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [myInquiries, setMyInquiries] = useState<ContactMessageRecord[]>([])
  const [signedIn, setSignedIn] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<string | null>(null)

  useEffect(() => {
    authApi
      .me()
      .then((res) => {
        setSignedIn(true)
        setName((prev) => prev || res.user?.name || '')
        setEmail((prev) => prev || res.user?.email || '')
        setPhone((prev) => prev || res.user?.phone || '')
        return ghoomiApi
          .getMyContacts()
          .then((list) => setMyInquiries(list.messages || []))
          .catch(() => {})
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
      if (signedIn) {
        ghoomiApi
          .getMyContacts()
          .then((list) => setMyInquiries(list.messages || []))
          .catch(() => {})
      }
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

          <FeedbackBanner error={error} status={status} />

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

      {signedIn && (
        <section className="mx-auto mt-8 max-w-2xl rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
          <h2 className="mb-4 font-display text-lg font-bold text-foreground">My Submitted Inquiries</h2>
          {myInquiries.length === 0 ? (
            <p className="text-xs text-muted-foreground">No past inquiries found for your account.</p>
          ) : (
            <ul className="space-y-3">
              {myInquiries.map((item) => (
                <li key={item.id} className="rounded-xl border border-border bg-muted/30 p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-bold text-foreground">{item.subject}</p>
                    <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                      {item.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="mt-1.5 text-muted-foreground">{item.message}</p>
                  <p className="mt-2 text-[11px] text-muted-foreground">
                    Submitted {new Date(item.createdAt).toLocaleString()}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </GhoomiAppShell>
  )
}
