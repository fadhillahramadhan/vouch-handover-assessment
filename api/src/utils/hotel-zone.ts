export function hotelZone(timezone: string) {
  return /^[+-]\d{2}:\d{2}$/.test(timezone) ? 'UTC' + timezone : timezone
}
