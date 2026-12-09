'use client'

import { Activity, FileText, Mail, RefreshCw, ShieldAlert, ShieldCheck, Users } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { AuthRequiredCard, FeedbackBanner, LoadingCard } from '@/components/common/FeedbackBanner'
import { useToast } from '@/components/common/ToastProvider'
import { GhoomiAppShell } from '@/components/layout/AppShell'
import { useSessionUser } from '@/hooks/useSessionUser'
import { AuthApiError, type AuthUser } from '@/services/auth-api'
import {
  ghoomiApi,
  type AdminAuditLogRecord,
  type ContactMessageRecord,
  type ProviderRecord,
} from '@/services/ghoomi-api'

type AdminTab = 'users' | 'contacts' | 'providers' | 'audit'
const CONTACT_STATUSES: ContactMessageRecord['status'][] = ['NEW', 'IN_REVIEW', 'RESOLVED']

export default function AdminConsolePage() {
  const { showToast } = useToast()
  const { user, loading: authLoading } = useSessionUser('/admin')

  const [tab, setTab] = useState<AdminTab>('users')
  const [users, setUsers] = useState<AuthUser[]>([])
  const [contacts, setContacts] = useState<ContactMessageRecord[]>([])
  const [providers, setProviders] = useState<ProviderRecord[]>([])
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRecord[]>([])
  const [loading, setLoading] = useState(false)
  const [needsReauth, setNeedsReauth] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)

  const handleApiError = (err: unknown, fallback: string) => {
    if (err instanceof AuthApiError && (err.code === 'ADMIN_STEPUP_REQUIRED' || err.code === 'ADMIN_MFA_REQUIRED')) {
      setNeedsReauth(true)
    }
    setError(err instanceof Error ? err.message : fallback)
  }

  const loadTabData = async (targetTab: AdminTab) => {
    setLoading(true)
    setError(null)
    try {
      if (targetTab === 'users') {
        const res = await ghoomiApi.getAdminUsers()
        setUsers(res.users || [])
      } else if (targetTab === 'contacts') {
        const res = await ghoomiApi.getAdminContacts()
        setContacts(res.messages || [])
      } else if (targetTab === 'providers') {
        const res = await ghoomiApi.getAdminProviders()
        setProviders(res.providers || [])
      } else {
        const res = await ghoomiApi.getAdminAuditLogs(50)
        setAuditLogs(res.auditLogs || [])
      }
    } catch (err) {
      handleApiError(err, 'Unable to load administrative records.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!authLoading && user && user.role === 'ADMIN') {
      void loadTabData(tab)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user?.id, user?.role, tab])

  const handleToggleUserStatus = async (targetUser: AuthUser) => {
    setError(null)
    setStatusMsg(null)
    try {
      const res = await ghoomiApi.updateAdminUserStatus(targetUser.id, !targetUser.isActive)
      setUsers((prev) => prev.map((u) => (u.id === targetUser.id ? res.user : u)))
      const msg = res.message || `Updated ${targetUser.email}.`
      setStatusMsg(msg)
      showToast({ type: 'success', title: 'User updated', message: msg })
    } catch (err) {
      handleApiError(err, 'Unable to change account status.')
    }
  }

  const handleChangeContactStatus = async (id: string, nextStatus: ContactMessageRecord['status']) => {
    setError(null)
    setStatusMsg(null)
    try {
      const res = await ghoomiApi.updateAdminContactStatus(id, nextStatus)
      setContacts((prev) => prev.map((c) => (c.id === id ? res.contactMessage : c)))
      const msg = res.message || `Inquiry marked ${nextStatus}.`
      setStatusMsg(msg)
      showToast({ type: 'success', title: 'Inquiry updated', message: msg })
    } catch (err) {
      handleApiError(err, 'Unable to update inquiry status.')
    }
  }

  const handleToggleProvider = async (prov: ProviderRecord) => {
    setError(null)
    setStatusMsg(null)
    try {
      const res = await ghoomiApi.updateAdminProvider(prov.code, { isActive: !prov.isActive })
      setProviders((prev) => prev.map((p) => (p.code === prov.code ? res.provider : p)))
      const msg = res.message || `Provider ${prov.code} updated.`
      setStatusMsg(msg)
      showToast({ type: 'success', title: 'Provider updated', message: msg })
    } catch (err) {
      handleApiError(err, 'Unable to update provider status.')
    }
  }

  return (
    <GhoomiAppShell
      title="Admin Governance Console"
      subtitle="Role-restricted administrative console with 15-minute step-up enforcement and IP/User-Agent audit logging."
    >
      {authLoading ? (
        <LoadingCard message="Verifying administrator privileges..." />
      ) : !user ? (
        <AuthRequiredCard title="Administrator login required" message="Sign in with an ADMIN account to continue." />
      ) : user.role !== 'ADMIN' ? (
        <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-xs">
          <div className="flex items-center gap-2 font-bold text-destructive">
            <ShieldAlert className="size-4" /> Insufficient Privileges
          </div>
          <p className="mt-2 text-muted-foreground">
            Your current role is <strong>{user.role}</strong>. Administrative routes require role <strong>ADMIN</strong>.
          </p>
          <Link
            href={user.role === 'USER' ? '/dashboard' : '/profile'}
            className="mt-4 inline-flex h-9 items-center rounded-full bg-primary px-4 font-semibold text-primary-foreground"
          >
            Return to My Account
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setTab('users')}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold ${
                  tab === 'users' ? 'bg-primary text-primary-foreground' : 'border border-border bg-card'
                }`}
              >
                <Users className="size-3.5" /> Users
              </button>
              <button
                type="button"
                onClick={() => setTab('contacts')}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold ${
                  tab === 'contacts' ? 'bg-primary text-primary-foreground' : 'border border-border bg-card'
                }`}
              >
                <Mail className="size-3.5" /> Inquiries
              </button>
              <button
                type="button"
                onClick={() => setTab('providers')}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold ${
                  tab === 'providers' ? 'bg-primary text-primary-foreground' : 'border border-border bg-card'
                }`}
              >
                <Activity className="size-3.5" /> Providers
              </button>
              <button
                type="button"
                onClick={() => setTab('audit')}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold ${
                  tab === 'audit' ? 'bg-primary text-primary-foreground' : 'border border-border bg-card'
                }`}
              >
                <FileText className="size-3.5" /> Audit Logs
              </button>
            </div>

            <button
              type="button"
              onClick={() => void loadTabData(tab)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-card px-4 text-xs font-semibold hover:bg-muted"
            >
              <RefreshCw className="size-3.5" /> Refresh
            </button>
          </div>

          <FeedbackBanner error={error} status={statusMsg} />

          {needsReauth && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs">
              <span>
                Step-up or MFA verification required for administrative mutations (15-minute session window).
              </span>
              <Link
                href="/login"
                className="inline-flex items-center gap-1 rounded-full bg-primary px-4 py-1.5 font-semibold text-primary-foreground"
              >
                <ShieldCheck className="size-3.5" /> Re-authenticate
              </Link>
            </div>
          )}

          {loading ? (
            <LoadingCard message={`Loading ${tab}...`} />
          ) : tab === 'users' ? (
            <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-muted/50 text-[11px] uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">MFA</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3">
                        <p className="font-bold text-foreground">{u.name}</p>
                        <p className="text-[11px] text-muted-foreground">{u.email}</p>
                      </td>
                      <td className="px-4 py-3 font-semibold">{u.role}</td>
                      <td className="px-4 py-3">{u.mfaEnabled ? 'Enabled' : 'Off'}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            u.isActive ? 'bg-emerald-500/15 text-emerald-700' : 'bg-destructive/15 text-destructive'
                          }`}
                        >
                          {u.isActive ? 'Active' : 'Disabled'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {u.role === 'ADMIN' ? (
                          <span className="text-[11px] text-muted-foreground">Peer Admin Protected</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleToggleUserStatus(u)}
                            className="rounded-full border border-border px-3 py-1 text-[11px] font-semibold hover:bg-muted"
                          >
                            {u.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : tab === 'contacts' ? (
            <div className="space-y-3">
              {contacts.length === 0 ? (
                <div className="rounded-2xl border border-border bg-card p-6 text-xs text-muted-foreground">
                  No support inquiries yet.
                </div>
              ) : (
                contacts.map((c) => (
                  <article key={c.id} className="rounded-2xl border border-border bg-card p-4 text-xs shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <strong className="text-sm text-foreground">{c.subject}</strong>
                        <p className="text-[11px] text-muted-foreground">
                          {c.name} ({c.email}) · {c.phone}
                        </p>
                      </div>
                      <select
                        aria-label={`Status for ${c.subject}`}
                        value={c.status}
                        onChange={(e) =>
                          void handleChangeContactStatus(c.id, e.target.value as ContactMessageRecord['status'])
                        }
                        className="rounded-full border border-border bg-background px-3 py-1 text-xs font-semibold"
                      >
                        {CONTACT_STATUSES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                    <p className="mt-2 text-muted-foreground">{c.message}</p>
                  </article>
                ))
              )}
            </div>
          ) : tab === 'providers' ? (
            <div className="grid gap-4 md:grid-cols-2">
              {providers.map((p) => (
                <article key={p.code} className="rounded-2xl border border-border bg-card p-4 text-xs shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <strong className="text-sm text-foreground">{p.name}</strong>
                      <p className="text-[11px] text-muted-foreground">
                        {p.code} · {p.vertical} · {p.capabilityMode}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleToggleProvider(p)}
                      className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                        p.isActive ? 'bg-emerald-500/15 text-emerald-700' : 'bg-muted text-muted-foreground'
                      }`}
                    >
                      {p.isActive ? 'Active (Disable)' : 'Inactive (Enable)'}
                    </button>
                  </div>
                  {p.notes && <p className="mt-2 text-muted-foreground">{p.notes}</p>}
                </article>
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-muted/50 text-[11px] uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Target</th>
                    <th className="px-4 py-3">IP &amp; Client</th>
                    <th className="px-4 py-3">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-3 font-bold text-foreground">{log.action}</td>
                      <td className="px-4 py-3 text-muted-foreground">{log.actorEmail || log.actorId}</td>
                      <td className="px-4 py-3 font-mono text-[11px]">
                        {log.targetModel}:{log.targetId}
                      </td>
                      <td className="px-4 py-3 text-[11px] text-muted-foreground">
                        <div>{log.requestIp || '—'}</div>
                        <div className="max-w-[200px] truncate">{log.userAgent || '—'}</div>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-muted-foreground">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </GhoomiAppShell>
  )
}
