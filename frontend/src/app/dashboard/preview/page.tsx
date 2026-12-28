import { notFound } from 'next/navigation'
import Dashboard from '@/components/dashboard/Dashboard'

export default function DashboardPreviewPage() {
    if (process.env.NODE_ENV === 'production') {
        notFound()
    }

    return <Dashboard preview />
}