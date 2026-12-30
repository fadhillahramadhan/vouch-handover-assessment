export function previousDay(date: string, days = -1) {
  const day = new Date(date + 'T00:00:00Z')
  day.setUTCDate(day.getUTCDate() + days)
  return day.toISOString().slice(0, 10)
}
export function displayDate(date: string) {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
    .format(new Date(date + 'T00:00:00Z'))
}
export function sourceLabel(shiftMorning: string, timestamp?: string, hotelZone?: string) {
  if (!timestamp) return displayDate(previousDay(shiftMorning)) + ' – ' + displayDate(shiftMorning) + ', night shift'
  try {
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
      timeZone: hotelZone,
    }).format(new Date(timestamp))
  } catch {
    return timestamp
  }
}
