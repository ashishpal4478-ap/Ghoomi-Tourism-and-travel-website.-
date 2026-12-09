function escapeRegex(raw) {
  return String(raw).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function parseBoundedLimit(rawLimit, { defaultLimit = 50, maxLimit = 100 } = {}) {
  const num = Number(rawLimit)
  return Number.isInteger(num) && num >= 1 && num <= maxLimit ? num : defaultLimit
}

function parsePagination(query = {}, { maxLimit = 50, defaultLimit = 20 } = {}) {
  const rawPage = Number(query.page)
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1
  const limit = parseBoundedLimit(query.limit, { defaultLimit, maxLimit })
  const skip = (page - 1) * limit
  return { page, limit, skip }
}

module.exports = {
  escapeRegex,
  parseBoundedLimit,
  parsePagination,
}
