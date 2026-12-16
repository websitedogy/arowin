export const PPT_DEFAULT_DAY_COUNT = 4
export const PPT_UPDATED_EVENT = 'arowin:ppt-submissions-updated'

export function getPptStorageKey(userId) {
  return `arowin_telecaller_ppt_tracker_v2_${userId || 'guest'}`
}

export function getTodayIstIsoDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${map.year}-${map.month}-${map.day}`
}

export function createDailyDefaultPptEntries(isoDate) {
  return Array.from({ length: PPT_DEFAULT_DAY_COUNT }, (_, index) => ({
    id: `ppt-${isoDate}-${index + 1}`,
    date: isoDate,
    submission: null,
  }))
}

export function loadSavedPptEntries(storageKey) {
  const today = getTodayIstIsoDate()
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) return createDailyDefaultPptEntries(today)
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return createDailyDefaultPptEntries(today)
    }
    const hasTodayRows = parsed.some((entry) => entry?.date === today)
    if (!hasTodayRows) {
      return [...createDailyDefaultPptEntries(today), ...parsed.filter((entry) => Boolean(entry?.submission))]
    }
    return parsed
  } catch {
    return createDailyDefaultPptEntries(today)
  }
}

export function loadSubmittedPptEntries(userId) {
  try {
    const raw = window.localStorage.getItem(getPptStorageKey(userId))
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((entry) => Boolean(entry?.submission))
      .sort((a, b) => {
        const aTime = Date.parse(a.submission?.submittedAt || a.date || '') || 0
        const bTime = Date.parse(b.submission?.submittedAt || b.date || '') || 0
        return bTime - aTime
      })
  } catch {
    return []
  }
}

export function savePptEntries(storageKey, entries) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(entries))
    window.dispatchEvent(new Event(PPT_UPDATED_EVENT))
    return true
  } catch {
    // Strip heavy image previews if localStorage quota is tight so submission metadata still persists
    try {
      const compact = entries.map((entry) => (
        entry.submission
          ? {
              ...entry,
              submission: {
                ...entry.submission,
                images: (entry.submission.images || []).map((img) => ({
                  id: img.id,
                  name: img.name,
                  dataUrl: '',
                })),
              },
            }
          : entry
      ))
      window.localStorage.setItem(storageKey, JSON.stringify(compact))
      window.dispatchEvent(new Event(PPT_UPDATED_EVENT))
      return true
    } catch {
      return false
    }
  }
}
