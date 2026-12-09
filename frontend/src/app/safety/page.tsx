'use client'

import { Loader2, Phone, Plus, Search, ShieldAlert, Trash2, UserPlus } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState, type FormEvent } from 'react'
import { FeedbackBanner, LoadingCard } from '@/components/common/FeedbackBanner'
import { useToast } from '@/components/common/ToastProvider'
import { GhoomiAppShell } from '@/components/layout/AppShell'
import { useSessionUser } from '@/hooks/useSessionUser'
import {
  ghoomiApi,
  type EmergencyContactRecord,
  type SafetyCategory,
  type SafetyResourceRecord,
} from '@/services/ghoomi-api'

const SAFETY_CATEGORIES: Array<SafetyCategory | ''> = [
  '',
  'HELPLINE',
  'MEDICAL',
  'EMBASSY',
  'TRANSPORT_SAFETY',
  'GUIDANCE',
]

export default function SafetyPage() {
  const { showToast } = useToast()
  const { user, loading: authLoading } = useSessionUser('/safety')

  const [resources, setResources] = useState<SafetyResourceRecord[]>([])
  const [notice, setNotice] = useState('')
  const [category, setCategory] = useState<SafetyCategory | ''>('')
  const [regionInput, setRegionInput] = useState('')
  const [regionQuery, setRegionQuery] = useState('')
  const [loadingRes, setLoadingRes] = useState(true)
  const [resError, setResError] = useState<string | null>(null)

  // Emergency contacts state
  const [contacts, setContacts] = useState<EmergencyContactRecord[]>([])
  const [contactsLoading, setContactsLoading] = useState(false)
  const [savingContact, setSavingContact] = useState(false)
  const [contactName, setContactName] = useState('')
  const [contactPhoneE164, setContactPhoneE164] = useState('')
  const [relationshipLabel, setRelationshipLabel] = useState('')
  const [contactError, setContactError] = useState<string | null>(null)
  const [contactStatus, setContactStatus] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoadingRes(true)
    setResError(null)
    ghoomiApi
      .getSafetyResources({
        category: category || undefined,
        region: regionQuery || undefined,
      })
      .then((res) => {
        if (!active) return
        setResources(res.resources || [])
        if (res.notice) setNotice(res.notice)
      })
      .catch((err) => {
        if (active) setResError(err instanceof Error ? err.message : 'Unable to load safety directory.')
      })
      .finally(() => {
        if (active) setLoadingRes(false)
      })
    return () => {
      active = false
    }
  }, [category, regionQuery])

  useEffect(() => {
    if (authLoading || !user) return
    let active = true
    setContactsLoading(true)
    ghoomiApi
      .getEmergencyContacts()
      .then((res) => {
        if (active) setContacts(res.emergencyContacts || [])
      })
      .catch((err) => {
        if (active) setContactError(err instanceof Error ? err.message : 'Unable to load emergency contacts.')
      })
      .finally(() => {
        if (active) setContactsLoading(false)
      })
    return () => {
      active = false
    }
  }, [authLoading, user])

  const handleAddContact = async (e: FormEvent) => {
    e.preventDefault()
    if (savingContact) return
    setContactError(null)
    setContactStatus(null)
    if (contactName.trim().length < 2 || !contactPhoneE164.trim()) {
      setContactError('Contact name (>= 2 characters) and mobile number are required.')
      return
    }
    setSavingContact(true)
    try {
      const res = await ghoomiApi.createEmergencyContact({
        contactName: contactName.trim(),
        contactPhoneE164: contactPhoneE164.trim(),
        relationshipLabel: relationshipLabel.trim(),
      })
      setContacts((prev) => [res.emergencyContact, ...prev])
      setContactName('')
      setContactPhoneE164('')
      setRelationshipLabel('')
      setContactStatus('Emergency contact saved safely.')
      showToast({ type: 'success', title: 'Contact added', message: `${res.emergencyContact.contactName} saved.` })
    } catch (err) {
      setContactError(err instanceof Error ? err.message : 'Unable to save emergency contact.')
    } finally {
      setSavingContact(false)
    }
  }

  const handleDeleteContact = async (id: string) => {
    try {
      await ghoomiApi.deleteEmergencyContact(id)
      setContacts((prev) => prev.filter((c) => c.id !== id))
      showToast({ type: 'info', title: 'Removed', message: 'Emergency contact deleted.' })
    } catch (err) {
      setContactError(err instanceof Error ? err.message : 'Unable to delete emergency contact.')
    }
  }

  return (
    <GhoomiAppShell
      title="Safety Directory & Emergency Contacts"
      subtitle="Access verified Indian national helplines and manage your personal SOS emergency contacts."
    >
      <div className="space-y-8">
        {notice && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-950">
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-700" />
            <p>{notice}</p>
          </div>
        )}

        {/* Public Safety Directory */}
        <section className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              setRegionQuery(regionInput.trim())
            }}
            className="grid gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm sm:grid-cols-4"
          >
            <select
              aria-label="Safety category"
              value={category}
              onChange={(e) => setCategory(e.target.value as SafetyCategory | '')}
              className="recovery-input text-xs"
            >
              {SAFETY_CATEGORIES.map((c) => (
                <option key={c || 'ALL'} value={c}>
                  {c ? c.replace(/_/g, ' ') : 'All Categories'}
                </option>
              ))}
            </select>
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={regionInput}
                onChange={(e) => setRegionInput(e.target.value)}
                placeholder="Filter region (e.g. India National)"
                className="recovery-input pl-10 text-xs"
              />
            </div>
            <button
              type="submit"
              className="inline-flex h-10 items-center justify-center rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
            >
              Filter Helplines
            </button>
          </form>

          <FeedbackBanner error={resError} status={null} />

          {loadingRes ? (
            <LoadingCard message="Loading verified helplines..." />
          ) : resources.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-6 text-center text-xs text-muted-foreground">
              No safety resources matched your filter criteria.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {resources.map((res) => (
                <article key={res.id} className="rounded-2xl border border-border bg-card p-5 shadow-sm">
                  <div className="mb-2 flex items-center justify-between gap-2 text-[11px]">
                    <span className="rounded-full bg-primary/10 px-2.5 py-0.5 font-semibold text-primary">
                      {res.category.replace(/_/g, ' ')}
                    </span>
                    <span className="text-muted-foreground">{res.region}</span>
                  </div>
                  <h2 className="font-display text-base font-bold text-foreground">{res.title}</h2>
                  <p className="mt-1.5 text-xs text-muted-foreground">{res.summary}</p>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs">
                    {res.phone ? (
                      <a
                        href={`tel:${res.phone}`}
                        className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-1.5 font-bold text-white hover:bg-emerald-700"
                      >
                        <Phone className="size-3.5" />
                        Call {res.phone}
                      </a>
                    ) : (
                      <span className="text-muted-foreground">Informational advisory</span>
                    )}
                    {res.sourceName && <span className="text-[11px] text-muted-foreground">{res.sourceName}</span>}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Personal Emergency Contacts */}
        <section className="rounded-2xl border border-border bg-card p-6 shadow-sm">
          <div className="mb-4 flex items-center gap-2.5 border-b border-border pb-4">
            <span className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
              <UserPlus className="size-5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-foreground">Personal Emergency Contacts</h2>
              <p className="text-xs text-muted-foreground">Private to your account; never shared publicly.</p>
            </div>
          </div>

          {authLoading ? (
            <p className="text-xs text-muted-foreground">Checking session...</p>
          ) : !user ? (
            <div className="space-y-3 text-xs text-muted-foreground">
              <p>Sign in to save personal emergency contacts on your GHOOMI account.</p>
              <Link
                href="/login"
                className="inline-flex h-9 items-center rounded-full bg-primary px-4 font-semibold text-primary-foreground"
              >
                Sign In to Manage Contacts
              </Link>
            </div>
          ) : (
            <div className="space-y-5">
              <FeedbackBanner error={contactError} status={contactStatus} />

              <form onSubmit={handleAddContact} className="grid gap-3 sm:grid-cols-4">
                <input
                  type="text"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Contact full name"
                  className="recovery-input text-xs"
                />
                <input
                  type="tel"
                  required
                  value={contactPhoneE164}
                  onChange={(e) => setContactPhoneE164(e.target.value)}
                  placeholder="10-digit or +919876543210"
                  className="recovery-input text-xs"
                />
                <input
                  type="text"
                  value={relationshipLabel}
                  onChange={(e) => setRelationshipLabel(e.target.value)}
                  placeholder="Relationship (e.g. Parent)"
                  className="recovery-input text-xs"
                />
                <button
                  type="submit"
                  disabled={savingContact}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
                >
                  {savingContact ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
                  Save Contact
                </button>
              </form>

              {contactsLoading ? (
                <p className="text-xs text-muted-foreground">Loading your emergency contacts...</p>
              ) : contacts.length === 0 ? (
                <p className="text-xs text-muted-foreground">No emergency contacts saved yet.</p>
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2">
                  {contacts.map((c) => (
                    <li
                      key={c.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-border bg-muted/30 p-3.5 text-xs"
                    >
                      <div>
                        <p className="font-bold text-foreground">
                          {c.contactName}
                          {c.relationshipLabel && (
                            <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                              {c.relationshipLabel}
                            </span>
                          )}
                        </p>
                        <p className="mt-1 font-mono text-foreground">{c.contactPhoneE164}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteContact(c.id)}
                        aria-label={`Remove ${c.contactName}`}
                        className="rounded-lg p-1.5 text-destructive hover:bg-destructive/10"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </div>
    </GhoomiAppShell>
  )
}
