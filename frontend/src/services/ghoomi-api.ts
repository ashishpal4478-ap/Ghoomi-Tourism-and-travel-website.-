import { apiRequest, authApi, invalidateSessionCache, type ApiSuccess, type AuthUser, type UserPreferences } from './auth-api'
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

export type ContactMessageRecord = {
  id: string
  name: string
  email: string
  phone: string
  subject: string
  message: string
  status: 'NEW' | 'IN_REVIEW' | 'RESOLVED'
  createdAt: string
  updatedAt: string
}

export type DestinationRecord = {
  id: string
  slug: string
  name: string
  stateRegion: string
  countryCode: string
  latitude: number | null
  longitude: number | null
  summary: string
  contentSource: string
  imageLicenseRef: string
  active: boolean
  updatedAt?: string
}

export type PlaceCategory = 'ATTRACTION' | 'RESTAURANT' | 'ACTIVITY' | 'OTHER'

export type PlaceRecord = {
  id: string
  destinationId: string | null
  slug: string
  name: string
  category: PlaceCategory
  addressLabel: string
  latitude: number | null
  longitude: number | null
  description: string
  sourceName: string
  sourceUrl: string
  infoVerifiedAt: string | null
  openingHours: unknown
  estimatedCostMinor: number
  currency: string
  active: boolean
  updatedAt?: string
}

export type PaginationMeta = {
  page: number
  limit: number
  total: number
  totalPages: number
}

export type TripStatus = 'DRAFT' | 'PLANNED' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED'
export type PlanMode = 'BUDGET' | 'BALANCED' | 'COMFORT' | 'CUSTOM'
export type ItineraryCategory = 'ATTRACTION' | 'RESTAURANT' | 'ACTIVITY' | 'TRANSIT' | 'STAY' | 'OTHER'
export type BudgetCategory = 'TRANSPORT' | 'STAY' | 'FOOD' | 'ACTIVITIES' | 'LOCAL_TRANSIT' | 'MISC'
export type BudgetBasis = 'PER_TRIP' | 'PER_PERSON' | 'PER_NIGHT' | 'PER_DAY'

export type ItineraryDayRecord = {
  id: string
  tripId: string
  dayIndex: number
  dayDate: string
  title: string
}

export type TripRecord = {
  id: string
  title: string
  originLabel: string
  destinationLabel: string
  destinationId: string | null
  startDate: string
  endDate: string
  timezone: string
  travelerCount: number
  status: TripStatus
  planMode: PlanMode
  targetBudgetMinor: number
  currency: string
  ownVehicle: boolean
  alreadyHaveStay: boolean
  preferences: unknown
  version: number
  createdAt: string
  updatedAt: string
  days?: ItineraryDayRecord[]
}

export type ItineraryItemRecord = {
  id: string
  tripId: string
  dayId: string
  placeId: string | null
  itemOrder: number
  category: ItineraryCategory
  title: string
  plannedStart: string
  plannedEnd: string
  notes: string
  estimateMinor: number
  currency: string
  createdAt?: string
  updatedAt?: string
}

export type TripBudgetItemRecord = {
  id: string
  tripId: string
  category: BudgetCategory
  label: string
  amountMinor: number
  quantity: number
  lineTotalMinor: number
  basis: BudgetBasis
  currency: string
  notes: string
  sourceType: 'MANUAL' | 'ITINERARY'
  createdAt?: string
  updatedAt?: string
}

export type TripBudgetSummary = {
  tripId: string
  currency: string
  pricingStatus: string
  travelerCount: number
  targetBudgetMinor: number
  manualTotalMinor: number
  itineraryEstimatedMinor: number
  combinedPlannedMinor: number
  remainingBudgetMinor: number
  isOverTarget: boolean
  perPersonFloorMinor: number
  byCategory: Record<BudgetCategory, number>
  items: TripBudgetItemRecord[]
}

export type ProviderRecord = {
  code: string
  name: string
  vertical: string
  capabilityMode: string
  credentialsConfigured: boolean
  supportsLiveQuotes: boolean
  availableForLiveBooking: boolean
  isActive?: boolean
  notes: string
}

export type SavedTravellerRecord = {
  id: string
  fullName: string
  ageCategory: 'ADULT' | 'CHILD' | 'INFANT' | 'SENIOR'
  notes: string
  createdAt?: string
  updatedAt?: string
}

export type EmergencyContactRecord = {
  id: string
  contactName: string
  contactPhoneE164: string
  relationshipLabel: string
  verifiedAt?: string | null
  createdAt?: string
  updatedAt?: string
}

export type SafetyCategory = 'HELPLINE' | 'MEDICAL' | 'EMBASSY' | 'TRANSPORT_SAFETY' | 'GUIDANCE'

export type SafetyResourceRecord = {
  id: string
  slug: string
  title: string
  category: SafetyCategory
  region: string
  phone: string
  url: string
  summary: string
  sourceName: string
  verifiedAt: string | null
}

export type AdminAuditLogRecord = {
  id: string
  actorId: string
  actorEmail: string
  actorRole: string
  action: string
  targetModel: string
  targetId: string
  metadata: Record<string, unknown>
  requestIp: string
  userAgent: string
  createdAt: string
}

export const ghoomiApi = {
  getProfile: () => apiRequest<ApiSuccess & { user: AuthUser }>('/users/profile', { method: 'GET' }),
  updateProfile: async (input: ProfileUpdateInput) => {
    const res = await apiRequest<ApiSuccess & { user: AuthUser }>('/users/profile', {
      method: 'PUT',
      payload: input,
    })
    invalidateSessionCache()
    return res
  },
  completeProfile: async (input: ProfileCompletionInput): Promise<AuthUser> => {
    const { user: currentUser } = await authApi.me({ bypassCache: true })
    if (currentUser.isActive !== true || currentUser.role !== 'USER') {
      throw new Error('Your account is not authorized for this action.')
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
      await apiRequest<ApiSuccess & { user: AuthUser }>('/users/profile', {
        method: 'PUT',
        payload,
      })
      invalidateSessionCache()
    }

    const { user } = await authApi.me({ bypassCache: true })
    if (user.id !== currentUser.id || user.isActive !== true || user.role !== 'USER') {
      throw new Error('Your authenticated session could not be verified.')
    }
    if (!isProfileComplete(user)) {
      throw new Error('Your profile is still incomplete. The server has not confirmed all required details.')
    }
    if (payload.username && user.username !== payload.username) {
      throw new Error('The server did not confirm your selected username.')
    }

    return user
  },
  requestEmailChangeChallenge: () =>
    apiRequest<ApiSuccess & { retryAfterSeconds?: number }>('/users/email/change-challenge', {
      method: 'POST',
      payload: {},
    }),
  requestEmailChange: (input: { newEmail: string; currentPassword?: string; stepUpOtp?: string }) =>
    apiRequest<ApiSuccess & { pendingEmail?: string; retryAfterSeconds?: number }>('/users/email/change-request', {
      method: 'POST',
      payload: input,
    }),
  verifyEmailChange: (otp: string) =>
    apiRequest<ApiSuccess & { user: AuthUser }>('/users/email/change-verify', {
      method: 'POST',
      payload: { otp },
    }),
  sendPhoneVerificationOtp: () =>
    apiRequest<ApiSuccess & { retryAfterSeconds?: number }>('/users/phone/send-otp', {
      method: 'POST',
      payload: {},
    }),
  verifyPhoneVerificationOtp: (otp: string) =>
    apiRequest<ApiSuccess & { user: AuthUser }>('/users/phone/verify-otp', {
      method: 'POST',
      payload: { otp },
    }),

  getSavedTravellers: () =>
    apiRequest<ApiSuccess & { travellers: SavedTravellerRecord[] }>('/users/travellers', { method: 'GET' }),
  createSavedTraveller: (input: { fullName: string; ageCategory?: SavedTravellerRecord['ageCategory']; notes?: string }) =>
    apiRequest<ApiSuccess & { traveller: SavedTravellerRecord }>('/users/travellers', {
      method: 'POST',
      payload: input,
    }),
  updateSavedTraveller: (id: string, input: Partial<{ fullName: string; ageCategory: SavedTravellerRecord['ageCategory']; notes: string }>) =>
    apiRequest<ApiSuccess & { traveller: SavedTravellerRecord }>(`/users/travellers/${id}`, {
      method: 'PATCH',
      payload: input,
    }),
  deleteSavedTraveller: (id: string) =>
    apiRequest<ApiSuccess>(`/users/travellers/${id}`, { method: 'DELETE' }),

  getEmergencyContacts: () =>
    apiRequest<ApiSuccess & { emergencyContacts: EmergencyContactRecord[] }>('/users/emergency-contacts', {
      method: 'GET',
    }),
  createEmergencyContact: (input: { contactName: string; contactPhoneE164: string; relationshipLabel?: string }) =>
    apiRequest<ApiSuccess & { emergencyContact: EmergencyContactRecord }>('/users/emergency-contacts', {
      method: 'POST',
      payload: input,
    }),
  updateEmergencyContact: (
    id: string,
    input: Partial<{ contactName: string; contactPhoneE164: string; relationshipLabel: string }>
  ) =>
    apiRequest<ApiSuccess & { emergencyContact: EmergencyContactRecord }>(`/users/emergency-contacts/${id}`, {
      method: 'PATCH',
      payload: input,
    }),
  deleteEmergencyContact: (id: string) =>
    apiRequest<ApiSuccess>(`/users/emergency-contacts/${id}`, { method: 'DELETE' }),

  getPackages: (signal?: AbortSignal) =>
    apiRequest<ApiSuccess & { packages: TravelPackage[] }>('/packages', { method: 'GET', signal }),
  getPackageBySlug: (slug: string) =>
    apiRequest<ApiSuccess & { package: TravelPackage }>(`/packages/${encodeURIComponent(slug)}`, { method: 'GET' }),

  getDestinations: (params: { query?: string; stateRegion?: string; sort?: string; page?: number; limit?: number } = {}) => {
    const qs = new URLSearchParams()
    if (params.query) qs.set('query', params.query)
    if (params.stateRegion) qs.set('stateRegion', params.stateRegion)
    if (params.sort) qs.set('sort', params.sort)
    if (params.page) qs.set('page', String(params.page))
    if (params.limit) qs.set('limit', String(params.limit))
    const suffix = qs.toString() ? `?${qs.toString()}` : ''
    return apiRequest<ApiSuccess & { destinations: DestinationRecord[]; pagination: PaginationMeta }>(
      `/destinations${suffix}`,
      { method: 'GET' }
    )
  },
  getDestinationBySlug: (slug: string) =>
    apiRequest<ApiSuccess & { destination: DestinationRecord }>(`/destinations/${encodeURIComponent(slug)}`, {
      method: 'GET',
    }),
  getDestinationPlaces: (
    destId: string,
    params: { category?: string; query?: string; sort?: string; page?: number; limit?: number } = {}
  ) => {
    const qs = new URLSearchParams()
    if (params.category) qs.set('category', params.category)
    if (params.query) qs.set('query', params.query)
    if (params.sort) qs.set('sort', params.sort)
    if (params.page) qs.set('page', String(params.page))
    if (params.limit) qs.set('limit', String(params.limit))
    const suffix = qs.toString() ? `?${qs.toString()}` : ''
    return apiRequest<ApiSuccess & { places: PlaceRecord[]; pagination: PaginationMeta }>(
      `/destinations/${encodeURIComponent(destId)}/places${suffix}`,
      { method: 'GET' }
    )
  },
  getPlaces: (params: { destinationId?: string; category?: string; query?: string; sort?: string; page?: number; limit?: number } = {}) => {
    const qs = new URLSearchParams()
    if (params.destinationId) qs.set('destinationId', params.destinationId)
    if (params.category) qs.set('category', params.category)
    if (params.query) qs.set('query', params.query)
    if (params.sort) qs.set('sort', params.sort)
    if (params.page) qs.set('page', String(params.page))
    if (params.limit) qs.set('limit', String(params.limit))
    const suffix = qs.toString() ? `?${qs.toString()}` : ''
    return apiRequest<ApiSuccess & { places: PlaceRecord[]; pagination: PaginationMeta }>(
      `/places${suffix}`,
      { method: 'GET' }
    )
  },
  getPlaceById: (id: string) =>
    apiRequest<ApiSuccess & { place: PlaceRecord }>(`/places/${encodeURIComponent(id)}`, { method: 'GET' }),

  getTrips: (status?: TripStatus | '', signal?: AbortSignal) => {
    const qs = status ? `?status=${encodeURIComponent(status)}` : ''
    return apiRequest<ApiSuccess & { trips: TripRecord[] }>(`/trips${qs}`, { method: 'GET', signal })
  },
  createTrip: (input: {
    title: string
    originLabel: string
    destinationLabel: string
    destinationId?: string | null
    startDate: string
    endDate: string
    travelerCount?: number
    planMode?: PlanMode
    targetBudgetMinor?: number
    ownVehicle?: boolean
    alreadyHaveStay?: boolean
    preferences?: unknown
  }) => apiRequest<ApiSuccess & { trip: TripRecord }>('/trips', { method: 'POST', payload: input }),
  getTripById: (id: string) =>
    apiRequest<ApiSuccess & { trip: TripRecord }>(`/trips/${encodeURIComponent(id)}`, { method: 'GET' }),
  updateTrip: (
    id: string,
    input: Partial<{
      version: number
      title: string
      originLabel: string
      destinationLabel: string
      startDate: string
      endDate: string
      travelerCount: number
      planMode: PlanMode
      status: TripStatus
      targetBudgetMinor: number
      ownVehicle: boolean
      alreadyHaveStay: boolean
      preferences: unknown
    }>
  ) => apiRequest<ApiSuccess & { trip: TripRecord }>(`/trips/${encodeURIComponent(id)}`, { method: 'PATCH', payload: input }),
  updateTripPreferences: (
    id: string,
    input: Partial<{
      version: number
      planMode: PlanMode
      targetBudgetMinor: number
      ownVehicle: boolean
      alreadyHaveStay: boolean
      preferences: unknown
    }>
  ) =>
    apiRequest<ApiSuccess & { trip: TripRecord }>(`/trips/${encodeURIComponent(id)}/preferences`, {
      method: 'PUT',
      payload: input,
    }),
  deleteTrip: (id: string) =>
    apiRequest<ApiSuccess>(`/trips/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getItineraryItems: (tripId: string, dayId: string) =>
    apiRequest<ApiSuccess & { items: ItineraryItemRecord[] }>(
      `/trips/${encodeURIComponent(tripId)}/days/${encodeURIComponent(dayId)}/items`,
      { method: 'GET' }
    ),
  addItineraryItem: (
    tripId: string,
    dayId: string,
    input: {
      placeId?: string | null
      category?: ItineraryCategory
      title?: string
      plannedStart?: string
      plannedEnd?: string
      notes?: string
      estimateMinor?: number
      itemOrder?: number
    }
  ) =>
    apiRequest<ApiSuccess & { item: ItineraryItemRecord }>(
      `/trips/${encodeURIComponent(tripId)}/days/${encodeURIComponent(dayId)}/items`,
      { method: 'POST', payload: input }
    ),
  updateItineraryItem: (
    tripId: string,
    dayId: string,
    itemId: string,
    input: Partial<{
      category: ItineraryCategory
      title: string
      plannedStart: string
      plannedEnd: string
      notes: string
      estimateMinor: number
      itemOrder: number
    }>
  ) =>
    apiRequest<ApiSuccess & { item: ItineraryItemRecord }>(
      `/trips/${encodeURIComponent(tripId)}/days/${encodeURIComponent(dayId)}/items/${encodeURIComponent(itemId)}`,
      { method: 'PATCH', payload: input }
    ),
  deleteItineraryItem: (tripId: string, dayId: string, itemId: string) =>
    apiRequest<ApiSuccess>(
      `/trips/${encodeURIComponent(tripId)}/days/${encodeURIComponent(dayId)}/items/${encodeURIComponent(itemId)}`,
      { method: 'DELETE' }
    ),

  getTripBudget: (tripId: string) =>
    apiRequest<ApiSuccess & { budget: TripBudgetSummary }>(`/trips/${encodeURIComponent(tripId)}/budget`, {
      method: 'GET',
    }),
  createTripBudgetItem: (
    tripId: string,
    input: {
      category: BudgetCategory
      label: string
      amountMinor: number
      quantity?: number
      basis?: BudgetBasis
      notes?: string
    }
  ) =>
    apiRequest<ApiSuccess & { budget: TripBudgetSummary }>(`/trips/${encodeURIComponent(tripId)}/budget`, {
      method: 'POST',
      payload: input,
    }),
  updateTripBudgetItem: (
    tripId: string,
    budgetItemId: string,
    input: Partial<{
      category: BudgetCategory
      label: string
      amountMinor: number
      quantity: number
      basis: BudgetBasis
      notes: string
    }>
  ) =>
    apiRequest<ApiSuccess & { budget: TripBudgetSummary }>(
      `/trips/${encodeURIComponent(tripId)}/budget/${encodeURIComponent(budgetItemId)}`,
      { method: 'PATCH', payload: input }
    ),
  deleteTripBudgetItem: (tripId: string, budgetItemId: string) =>
    apiRequest<ApiSuccess & { budget: TripBudgetSummary }>(
      `/trips/${encodeURIComponent(tripId)}/budget/${encodeURIComponent(budgetItemId)}`,
      { method: 'DELETE' }
    ),

  getProviders: () => apiRequest<ApiSuccess & { providers: ProviderRecord[] }>('/providers', { method: 'GET' }),
  createManualStarterTrip: (input: {
    title?: string
    originLabel: string
    destinationSlug?: string
    destinationLabel?: string
    startDate: string
    endDate: string
    travelerCount?: number
    planMode?: PlanMode
    targetBudgetMinor?: number
    ownVehicle?: boolean
    alreadyHaveStay?: boolean
  }) =>
    apiRequest<ApiSuccess & { trip: TripRecord; seededItemCount?: number }>('/providers/manual-starter', {
      method: 'POST',
      payload: input,
    }),

  getBookings: (signal?: AbortSignal) =>
    apiRequest<ApiSuccess & { bookings: BookingRecord[] }>('/bookings', { method: 'GET', signal }),
  createBooking: (input: CreateBookingInput) =>
    apiRequest<ApiSuccess & { booking: BookingRecord; idempotentReplay?: boolean }>('/bookings', {
      method: 'POST',
      payload: input,
    }),
  cancelBooking: (id: string) =>
    apiRequest<ApiSuccess & { booking: BookingRecord }>(`/bookings/${id}/cancel`, { method: 'PATCH', payload: {} }),

  submitContact: (input: ContactInput) =>
    apiRequest<ApiSuccess & { contactMessage: { id: string } }>('/contact', { method: 'POST', payload: input }),
  getMyContacts: () =>
    apiRequest<ApiSuccess & { messages: ContactMessageRecord[] }>('/contact/my', { method: 'GET' }),

  getReviews: () => apiRequest<ApiSuccess & { reviews: ReviewRecord[] }>('/reviews', { method: 'GET' }),
  createReview: (input: CreateReviewInput) =>
    apiRequest<ApiSuccess & { review: ReviewRecord }>('/reviews', { method: 'POST', payload: input }),

  getNotifications: (signal?: AbortSignal) =>
    apiRequest<ApiSuccess & { notifications: NotificationRecord[] }>('/notifications', { method: 'GET', signal }),
  markNotificationRead: (id: string) =>
    apiRequest<ApiSuccess>(`/notifications/${id}/read`, { method: 'PATCH', payload: {} }),

  getSafetyResources: (params: { category?: string; region?: string } = {}) => {
    const qs = new URLSearchParams()
    if (params.category) qs.set('category', params.category)
    if (params.region) qs.set('region', params.region)
    const suffix = qs.toString() ? `?${qs.toString()}` : ''
    return apiRequest<ApiSuccess & { notice?: string; resources: SafetyResourceRecord[] }>(
      `/safety/resources${suffix}`,
      { method: 'GET' }
    )
  },

  getAdminUsers: (params: { role?: string; isActive?: string } = {}) => {
    const qs = new URLSearchParams()
    if (params.role) qs.set('role', params.role)
    if (params.isActive) qs.set('isActive', params.isActive)
    const suffix = qs.toString() ? `?${qs.toString()}` : ''
    return apiRequest<ApiSuccess & { users: AuthUser[] }>(`/admin/users${suffix}`, { method: 'GET' })
  },
  updateAdminUserStatus: (id: string, isActive: boolean) =>
    apiRequest<ApiSuccess & { user: AuthUser }>(`/admin/users/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      payload: { isActive },
    }),
  getAdminContacts: (status?: string) => {
    const suffix = status ? `?status=${encodeURIComponent(status)}` : ''
    return apiRequest<ApiSuccess & { messages: ContactMessageRecord[] }>(`/admin/contacts${suffix}`, {
      method: 'GET',
    })
  },
  updateAdminContactStatus: (id: string, status: ContactMessageRecord['status']) =>
    apiRequest<ApiSuccess & { contactMessage: ContactMessageRecord }>(
      `/admin/contact/${encodeURIComponent(id)}`,
      { method: 'PATCH', payload: { status } }
    ),
  getAdminProviders: () =>
    apiRequest<ApiSuccess & { providers: ProviderRecord[] }>('/admin/providers', { method: 'GET' }),
  updateAdminProvider: (code: string, input: { notes?: string; isActive?: boolean }) =>
    apiRequest<ApiSuccess & { provider: ProviderRecord }>(`/admin/providers/${encodeURIComponent(code)}`, {
      method: 'PATCH',
      payload: input,
    }),
  getAdminAuditLogs: (limit = 50) =>
    apiRequest<ApiSuccess & { auditLogs: AdminAuditLogRecord[] }>(`/admin/audit-logs?limit=${limit}`, {
      method: 'GET',
    }),
}
