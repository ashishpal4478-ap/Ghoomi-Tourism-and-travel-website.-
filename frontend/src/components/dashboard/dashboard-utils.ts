import { formatDisplayDate, formatInrAmount } from '@/lib/formatters'

export type DashboardData<T> = {
  state: 'loading' | 'ready' | 'error'
  items: T[]
}

export function initialDashboardData<T>(): DashboardData<T> {
  return {
    state: 'loading',
    items: [],
  }
}

export const formatDashboardDate = formatDisplayDate
export const formatInrCurrency = formatInrAmount
