import { formatDisplayDate, formatInrAmount } from '@/lib/formatters'

export type DashboardData<T> = {
  state: 'loading' | 'ready' | 'error'
  items: T[]
  refreshing?: boolean
  refreshError?: string
}

export function initialDashboardData<T>(): DashboardData<T> {
  return {
    state: 'loading',
    items: [],
  }
}

export const formatDashboardDate = formatDisplayDate
export const formatInrCurrency = formatInrAmount
