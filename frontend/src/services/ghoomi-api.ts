import {
  authApi,
  apiRequest,
  type ApiSuccess,
  type AuthUser,
  type UserPreferences
} from './auth-api'

import { isProfileComplete } from '@/lib/auth-navigation'

export type ProfileUpdateInput = {
  name?: string
  username?: string
  email?: string
  phone?: string
  preferences?: Partial<UserPreferences>
  businessDetails?: {
    businessName?: string
    businessType?: string
    city?: string
  }
}
export type ProfileCompletionInput = {
  name?: string
  username?: string
  phone?: string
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
  getProfile: () =>
    apiRequest<ApiSuccess & { user: AuthUser }>(
      '/users/profile',
      { method: 'GET' }
    ),

  updateProfile: (input: ProfileUpdateInput) =>
    apiRequest<ApiSuccess & { user: AuthUser }>(
      '/users/profile',
      { method: 'PUT', payload: input }
    ),

  // Complete missing account details and verify persistence.
  completeProfile: async (
    input: ProfileCompletionInput
  ): Promise<AuthUser> => {

    const { user: currentUser } = await authApi.me()

    if (
      currentUser.isActive !== true ||
      currentUser.role !== 'USER'
    ) {
      throw new Error(
        'Your account is not authorized for this action.'
      )
    }

    const payload: ProfileCompletionInput = {}

    if (!currentUser.name?.trim() && input.name) {
      payload.name = input.name.trim()
    }

    if (!currentUser.username?.trim() && input.username) {
      payload.username = input.username.trim().toLowerCase()
    }

    if (!currentUser.phone?.trim() && input.phone) {
      payload.phone = input.phone.trim()
    }

    if (Object.keys(payload).length > 0) {
      await apiRequest<ApiSuccess & { user: AuthUser }>(
        '/users/profile',
        {
          method: 'PUT',
          payload,
        }
      )
    }

    // Fetch the actual updated account from the backend.
    const { user } = await authApi.me()

    if (
      user.id !== currentUser.id ||
      user.isActive !== true ||
      user.role !== 'USER'
    ) {
      throw new Error(
        'Your authenticated session could not be verified.'
      )
    }

    if (!isProfileComplete(user)) {
      throw new Error(
        'Your profile is still incomplete. The server has not confirmed all required details.'
      )
    }

    if (
      payload.username &&
      user.username !== payload.username
    ) {
      throw new Error(
        'The server did not confirm your selected username.'
      )
    }

    return user
  },

  getPackages: (signal?: AbortSignal) =>
    apiRequest<ApiSuccess & { packages: TravelPackage[] }>(
      '/packages',
      { method: 'GET', signal }
    ),

  getBookings: (signal?: AbortSignal) =>
    apiRequest<ApiSuccess & { bookings: BookingRecord[] }>(
      '/bookings',
      { method: 'GET', signal }
    ),
  createBooking: (input: CreateBookingInput) =>
    apiRequest<ApiSuccess & { booking: BookingRecord }>('/bookings', { method: 'POST', payload: input }),
  cancelBooking: (id: string) =>
    apiRequest<ApiSuccess & { booking: BookingRecord }>(`/bookings/${id}/cancel`, { method: 'PATCH', payload: {} }),

  submitContact: (input: ContactInput) =>
    apiRequest<ApiSuccess & { contactMessage: { id: string } }>('/contact', { method: 'POST', payload: input }),

  getReviews: () => apiRequest<ApiSuccess & { reviews: ReviewRecord[] }>('/reviews', { method: 'GET' }),
  createReview: (input: CreateReviewInput) =>
    apiRequest<ApiSuccess & { review: ReviewRecord }>('/reviews', { method: 'POST', payload: input }),

  getNotifications: (signal?: AbortSignal) =>
    apiRequest<ApiSuccess & { notifications: NotificationRecord[] }>(
      '/notifications',
      { method: 'GET', signal }
    ),
  markNotificationRead: (id: string) =>
    apiRequest<ApiSuccess>(`/notifications/${id}/read`, { method: 'PATCH', payload: {} }),
}
