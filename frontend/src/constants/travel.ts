export const SERVICE_CATEGORY_OPTIONS = [
  { value: 'holiday', label: 'Holiday Package' },
  { value: 'hotel', label: 'Hotel / Stay' },
  { value: 'transport', label: 'Transport' },
  { value: 'tour', label: 'Guided Tour' },
  { value: 'restaurant', label: 'Restaurant' },
] as const

export const PASSENGER_CATEGORY_OPTIONS = [
  { value: 'ADULT', label: 'Adult' },
  { value: 'CHILD', label: 'Child' },
  { value: 'INFANT', label: 'Infant' },
  { value: 'SENIOR', label: 'Senior' },
] as const

export const PACKAGE_FILTER_CATEGORIES = [
  'all',
  'holiday',
  'hotel',
  'restaurant',
  'tour',
  'transport',
] as const

export const TRAVEL_STYLE_OPTIONS = [
  { value: 'balanced', label: 'Balanced' },
  { value: 'relaxed', label: 'Relaxed' },
  { value: 'adventure', label: 'Adventure' },
  { value: 'luxury', label: 'Luxury' },
  { value: 'budget', label: 'Budget' },
] as const
