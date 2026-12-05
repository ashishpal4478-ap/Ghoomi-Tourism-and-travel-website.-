import Dashboard from '@/components/dashboard/Dashboard'
import { notFound } from 'next/navigation'
export default function PreviewPage() { if (process.env.NODE_ENV !== 'development') notFound(); return <Dashboard preview /> }
