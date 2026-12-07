import { apiRequest, type ApiSuccess, type AuthUser, type UserPreferences } from './auth-api'

export type ProfileUpdateInput = {
  name?: string
  email?: string
  phone?: string
  preferences?: Partial<UserPreferences>
  businessDetails?: {
    businessName?: string
    businessType?: string
    city?: string
  }
}

export type TravelPackage = {
  _id: string
  slug: string
  title: string
  category: 'holiday' | 'hotel' | 'restaurant' | 'tour' | 'transport'
  destination: string
  durationDays: number
  estimatedPriceInr: number
  availabilityMode: 'PLANNING_ONLY' | 'REDIRECT' | 'DIRECT_BOOKING'
  summary: string
  highlights: string[]
}

export type PassengerInput = {
  name: string
  age?: number
  category: 'ADULT' | 'CHILD' | 'INFANT' | 'SENIOR'
}

export type BookingRecord = {
  _id: string
  bookingCode: string
  serviceName: string
  serviceCategory: string
  customerName: string
  customerEmail: string
  customerPhone: string
  travelDate: string
  pickupLocation?: string
  destination: string
  travellerCount: number
  passengers: PassengerInput[]
  notes?: string
  status: 'PENDING_REVIEW' | 'CONFIRMED_BY_PROVIDER' | 'CANCELLED'
  paymentStatus: 'UNPAID' | 'VERIFIED_PAID' | 'FAILED'
  createdAt: string
  updatedAt: string
}

export type CreateBookingInput = {
  packageId?: string
  serviceName: string
  serviceCategory: 'holiday' | 'hotel' | 'transport' | 'tour' | 'restaurant'
  customerName: string
  customerEmail: string
  customerPhone: string
  travelDate: string
  pickupLocation?: string
  destination: string
  travellerCount: number
  passengers?: PassengerInput[]
  notes?: string
  idempotencyKey?: string
}

export type ContactInput = {
  name: string
  email: string
  phone: string
  subject?: string
  message: string
}

export type ReviewRecord = {
  id: string
  authorName: string
  destinationOrService: string
  rating: number
  title: string
  comment: string
  createdAt: string
}

export type CreateReviewInput = {
  destinationOrService: string
  rating: number
  title?: string
  comment: string
}

export type NotificationRecord = {
  _id: string
  type: 'ACCOUNT' | 'BOOKING' | 'SECURITY' | 'SYSTEM'
  title: string
  message: string
  read: boolean
  createdAt: string
}

export const ghoomiApi = {
  getProfile: () => apiRequest<ApiSuccess & { user: AuthUser }>('/users/profile', { method: 'GET' }),
  updateProfile: (input: ProfileUpdateInput) =>
    apiRequest<ApiSuccess & { user: AuthUser }>('/users/profile', { method: 'PUT', payload: input }),

  getPackages: () => apiRequest<ApiSuccess & { packages: TravelPackage[] }>('/packages', { method: 'GET' }),

  getBookings: () => apiRequest<ApiSuccess & { bookings: BookingRecord[] }>('/bookings', { method: 'GET' }),
  createBooking: (input: CreateBookingInput) =>
    apiRequest<ApiSuccess & { booking: BookingRecord }>('/bookings', { method: 'POST', payload: input }),
  cancelBooking: (id: string) =>
    apiRequest<ApiSuccess & { booking: BookingRecord }>(`/bookings/${id}/cancel`, { method: 'PATCH', payload: {} }),

  submitContact: (input: ContactInput) =>
    apiRequest<ApiSuccess & { contactMessage: { id: string } }>('/contact', { method: 'POST', payload: input }),

  getReviews: () => apiRequest<ApiSuccess & { reviews: ReviewRecord[] }>('/reviews', { method: 'GET' }),
  createReview: (input: CreateReviewInput) =>
    apiRequest<ApiSuccess & { review: ReviewRecord }>('/reviews', { method: 'POST', payload: input }),

  getNotifications: () =>
    apiRequest<ApiSuccess & { notifications: NotificationRecord[] }>('/notifications', { method: 'GET' }),
  markNotificationRead: (id: string) =>
    apiRequest<ApiSuccess>(`/notifications/${id}/read`, { method: 'PATCH', payload: {} }),
}
