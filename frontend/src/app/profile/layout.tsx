import type { ReactNode } from 'react'
import { AuthGuard } from '@/components/auth/auth-guard'

export default function ProfileLayout({
    children,
}: {
    children: ReactNode
}) {
    return (
        <AuthGuard
            allowedRoles={[
                'USER',
                'ADMIN',
                'PARTNER_APPLICANT',
            ]}
        >
            {children}
        </AuthGuard>
    )
}