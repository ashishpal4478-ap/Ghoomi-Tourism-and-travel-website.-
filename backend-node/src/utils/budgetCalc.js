const { BUDGET_CATEGORIES } = require('../models/TripBudgetItem')

/**
 * Deterministic integer-paise trip budget aggregator.
 * Never performs floating-point financial arithmetic.
 */
function computeTripBudgetSummary(trip, budgetItems = [], itineraryItems = []) {
  const byCategory = {}
  for (const cat of BUDGET_CATEGORIES) {
    byCategory[cat] = 0
  }

  let manualTotalMinor = 0
  const formattedItems = budgetItems.map((item) => {
    const qty = Number.isInteger(item.quantity) && item.quantity >= 1 ? item.quantity : 1
    const unitMinor = Number.isInteger(item.amountMinor) && item.amountMinor >= 0 ? item.amountMinor : 0
    const lineTotalMinor = unitMinor * qty
    manualTotalMinor += lineTotalMinor
    const cat = BUDGET_CATEGORIES.includes(item.category) ? item.category : 'MISC'
    byCategory[cat] += lineTotalMinor

    return {
      id: item._id.toString(),
      tripId: item.trip.toString(),
      category: cat,
      label: item.label,
      amountMinor: unitMinor,
      quantity: qty,
      lineTotalMinor,
      basis: item.basis,
      currency: item.currency || 'INR',
      notes: item.notes || '',
      sourceType: item.sourceType || 'MANUAL',
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    }
  })

  let itineraryEstimatedMinor = 0
  for (const it of itineraryItems) {
    const est = Number.isInteger(it.estimateMinor) && it.estimateMinor >= 0 ? it.estimateMinor : 0
    itineraryEstimatedMinor += est
  }

  const combinedPlannedMinor = manualTotalMinor + itineraryEstimatedMinor
  const targetBudgetMinor =
    Number.isInteger(trip.targetBudgetMinor) && trip.targetBudgetMinor >= 0 ? trip.targetBudgetMinor : 0
  const remainingBudgetMinor = targetBudgetMinor - combinedPlannedMinor
  const travelerCount =
    Number.isInteger(trip.travelerCount) && trip.travelerCount >= 1 ? trip.travelerCount : 1
  const perPersonFloorMinor = Math.trunc(combinedPlannedMinor / travelerCount)

  return {
    tripId: trip._id.toString(),
    currency: trip.currency || 'INR',
    pricingStatus: 'INDICATIVE_ESTIMATE',
    travelerCount,
    targetBudgetMinor,
    manualTotalMinor,
    itineraryEstimatedMinor,
    combinedPlannedMinor,
    remainingBudgetMinor,
    isOverTarget: targetBudgetMinor > 0 ? combinedPlannedMinor > targetBudgetMinor : false,
    perPersonFloorMinor,
    byCategory,
    items: formattedItems,
  }
}

module.exports = { computeTripBudgetSummary }
