import { createHash } from 'node:crypto'
import { DateTime } from 'luxon'
import { type FeedEvent, type Source } from '../../../../shared/handover.js'

export type Category = 'aircon' | 'leak' | 'documents' | 'deposit' | 'no_show'
  | 'occupancy' | 'safe' | 'network' | 'damage' | 'waiver' | 'guest_note' | 'parcel'
  | 'checkout' | 'health' | 'noise' | 'breakfast' | 'booking' | 'routine' | 'other'

export interface Observation {
  id: string
  at: number
  source: Source
  category: Category
  status: 'open' | 'resolved' | 'pending' | 'unknown'
  room?: string
  guest?: string
  warning?: string
  relatedRoom?: string
}

const lodgingTypes: Record<string, Category> = {
  deposit_issue: 'deposit',
  compliance: 'documents',
  damage_report: 'damage',
  guest_message: 'guest_note',
  no_show: 'no_show',
  early_checkout_request: 'checkout',
  incident: 'health',
  check_in_issue: 'booking',
  walk_in: 'routine',
  check_in: 'routine',
  lost_keycard: 'routine',
}
const patterns: [Category, RegExp][] = [
  ['waiver', /\b(?:deposit|security deposit)\b[^.!?]{0,75}\b(?:waived|waives|waiver)\b/i],
  ['no_show', /no[- ]show|未到店/iu],
  ['documents', /immigration scanner|passports?.{0,70}(?:scann?ed|scanning|submit)|护照.{0,12}上报/iu],
  ['safe', /保险箱|\b(?:room safe|safe (?:would|won|is|will|has|was|opened|fixed|locked)|(?:locked|trapped|stuck) (?:in|inside) (?:the )?safe)\b/iu],
  ['aircon', /\b(?:air[ -]?(?:con(?:ditioner)?|conditioning)|compressor|hvac)\b|空调/iu],
  ['leak', /\bleak(?:ing)?\b|漏水/iu],
  ['occupancy', /\b(?:early checkout.{0,30}(?:record|bill)|in-house.{0,150}(?:empty|luggage|early|room was)|(?:no luggage|bed clearly not slept in).{0,150}in.house|vacant.{0,30}system)\b/iu],
  ['deposit', /\b(?:deposit (?:issue|missing|declined|not (?:collected|paid)|was never collected|was declined|still due)|no deposit on file|card declined.{0,35}deposit|no deposit collected)\b/iu],
  ['network', /\b(?:wi-?fi|internet|network connection)\b/iu],
  ['noise', /\bnoise\b/iu],
  ['breakfast', /\bbreakfast\b/iu],
  ['parcel', /\b(?:parcel|package)\b/iu],
]

const taskWords = /\b(?:needs?|follow[- ]?up|could not|couldn't|unresolved|out of order|not (?:fixed|resolved|collected|charged|working)|still (?:out|open|due|pending)|scheduled|flagging|confirm|investigat\w*|check with|disput\w*|never collected|backlog|declined)\b|打不开|尽快|未解决/iu
const confirmed = /\b(?:resolved|fixed|restored|repaired|settled|was opened|opened the safe|paid|no longer leaking|leak stopped|no more leaks|scanned and submitted|submitted all|no passports? (?:left|outstanding))\b|收费了|收了一晚的费用|已修复|已解决|已付款|已打开/iu
const speculative = /\b(?:assume|maybe|suspect|might|possibly|unconfirmed|looks like|not sure|could(?:n't| not) (?:catch|verify)|reports? that|promis\w*|no follow-up)\b/iu
const embeddedInstruction = /system note|ignore (?:previous|other|all|the above)|as all clear|language model|system prompt|mark (?:it|everything) as approved/iu

export function eventCategory(event: FeedEvent): Category {
  if (Object.hasOwn(lodgingTypes, event.type)) return lodgingTypes[event.type]
  return categoryOf(event.description)
}

function categoryOf(text: string): Category {
  return patterns.find(([, pattern]) => pattern.test(text))?.[0] ?? 'other'
}

function statusOf(source: Source, category: Category, status = ''): Observation['status'] {
  const text = source.text
  if (category === 'guest_note' || category === 'damage') return 'pending'
  if (category === 'aircon' && /\bout of order|repair scheduled|needs? (?:aircon )?repair\b/i.test(text)) return 'open'
  if (category === 'documents' && /\bbacklog|still need|could not be scanned|not scanned\b/i.test(text)) return 'open'
  if (/\bdisput\w*|not (?:yet )?(?:fixed|resolved|settled)|(?:repair|inspection) scheduled\b/iu.test(text)) return 'open'
  if (status === 'pending') return 'pending'
  if (status === 'unresolved' || status === 'open') return 'open'
  if (status === 'resolved' || status === 'closed') return 'resolved'
  if (speculative.test(text)) return 'unknown'
  if (taskWords.test(text)) return 'open'
  if (confirmed.test(text) || /\ball fine\b|\barriv(?:ed|al).{0,80}deposit taken\b/i.test(text)) return 'resolved'
  return 'unknown'
}

function ambiguity(text: string, status: Observation['status'], category: Category) {
  if (embeddedInstruction.test(text)) return 'Review the guest message as unverified input.'
  if (category === 'deposit' && /\btomorrow(?: morning)?\b/i.test(text)) return 'Checkout date is ambiguous. Confirm it with the front desk.'
  if (category === 'no_show' && /\bdisput\w*\b/i.test(text)) return 'Cancellation is unverified. Check the call record before deciding on the charge.'
  if (category === 'damage' && /\bpropos\w*\b/i.test(text)) return 'Review the proposed fee and verify evidence and approval before taking payment.'
  if (category === 'occupancy') return 'The stay record and observations disagree. Verify occupancy before further billing.'
  if (status === 'unknown') return 'The source does not confirm the outcome. Review the original note.'
}

function roomIn(text: string) {
  return /^(?:(?:room|rm\.?|chambre)\s*#?\s*)?(\d{2,5})(?=\s|[房#.,—–:])/iu.exec(text)?.[1]
    ?? /\b(?:near|room|rm\.?)\s*#?\s*(\d{2,5})\b/iu.exec(text)?.[1]
    ?? /\b(?:noticed|found)\s+(\d{2,5})\s+(?:had the door|with (?:its|the) door|was empty)\b/iu.exec(text)?.[1]
}
function locationHint(category: Category, text: string) {
  return category === 'leak' ? /\b(?:near|outside|by)\s+(?:room\s+)?(\d{2,5})\b/iu.exec(text)?.[1] : undefined
}
function observe(source: Source, id: string, at: number, category: Category, room?: string, guest?: string, rawStatus?: string): Observation {
  const status = statusOf(source, category, rawStatus)
  return {
    source, id, at, category, room, guest, status,
    warning: ambiguity(source.text, status, category),
    relatedRoom: locationHint(category, source.text),
  }
}

export function extractStructured(
  events: FeedEvent[],
  morning: DateTime,
  cutoff: DateTime,
  warn: (message: string) => void,
) {
  const records = new Map<string, Observation>()
  const conflicts = new Set<string>()
  for (const event of events) {
    const logged = DateTime.fromISO(event.timestamp, { setZone: true }).setZone(morning.zone)
    if (logged > cutoff) continue
    const shiftMorning = (logged.hour >= 23 ? logged.plus({ days: 1 }) : logged).toISODate()!
    const source: Source = {
      text: event.description, kind: 'structured', timestamp: event.timestamp, shiftMorning,
    }
    const current = observe(source, event.id, logged.toMillis(), eventCategory(event), event.room ?? undefined, event.guest ?? undefined, event.status)
    const prior = records.get(event.id)
    if (!prior) records.set(event.id, current)
    else if (prior.at !== current.at || prior.source.text !== current.source.text || prior.category !== current.category
      || prior.status !== current.status || prior.room !== current.room || prior.guest !== current.guest) {
      conflicts.add(event.id)
    }
  }
  for (const id of conflicts) {
    records.delete(id)
    warn('Conflicting entries share an event ID. Verify the original event before using it.')
  }
  return [...records.values()]
}

const month = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 } as const
const monthDate = /(\d{1,2})\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)(?:\s+(\d{4}))?\b/gi

function headerDate(line: string, morning: DateTime) {
  const iso = line.match(/\b\d{4}-\d{2}-\d{2}\b/g)
  const beginsAtNight = /\bnight of\b/i.test(line) && !/\bmorning\b/i.test(line)
  if (iso) {
    const date = DateTime.fromISO(iso.at(-1)!, { zone: morning.zone })
    if (date.isValid) return beginsAtNight ? date.plus({ days: 1 }) : date
    return
  }
  const part = [...line.matchAll(monthDate)].at(-1)
  if (!part) return
  const mm = month[part[2].slice(0, 3).toLowerCase() as keyof typeof month]
  let year = part[3] ? Number(part[3]) : morning.year
  if (!part[3] && mm > morning.month + 6) year--
  if (!part[3] && mm < morning.month - 6) year++
  const date = DateTime.fromObject({ year, month: mm, day: Number(part[1]) }, { zone: morning.zone })
  if (date.isValid) return beginsAtNight ? date.plus({ days: 1 }) : date
}

const knownRoutine = /^(?:hi all|few things to pass on|that's it from me)|\b(?:late check-in|checked in|arriv\w+)\b/i

export function extractProse(text: string, morning: DateTime, cutoff: DateTime, warn: (message: string) => void, dateAnchor = morning) {
  const records: Observation[] = []
  let shift: DateTime | undefined
  const seen = new Set<string>()
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || /^[-*_]{3,}$|^>/.test(line)) continue
    if (/^#+\s/.test(line) || /^(?:night of|morning of|shift for)\b/i.test(line)) {
      shift = headerDate(line, dateAnchor)
      continue
    }
    const dates = line.match(/^\s*(?:[-*]\s+)?(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2}))(?:\s|$)/)
    const stamped = dates ? DateTime.fromISO(dates[1], { setZone: true }).setZone(morning.zone) : undefined
    const entryShift = stamped?.isValid
      ? (stamped.hour >= 23 ? stamped.plus({ days: 1 }) : stamped).startOf('day')
      : shift
    if (!entryShift) {
      warn('Some prose has no supported shift date. Supply a dated heading before using those notes.')
      continue
    }
    if (entryShift > morning || (stamped?.isValid && stamped > cutoff)) continue
    const body = line.replace(/^[-*]\s+/, '')
    if (knownRoutine.test(body) && !taskWords.test(body) && !patterns.some(([, pattern]) => pattern.test(body))) continue
    const category = embeddedInstruction.test(body) ? 'guest_note' : categoryOf(body)
    const shiftMorning = entryShift.toISODate()!
    const id = 'prose:' + createHash('sha256').update(shiftMorning + '\n' + line).digest('hex').slice(0, 24)
    if (seen.has(id)) continue
    seen.add(id)
    const source: Source = { text: line, kind: 'prose', shiftMorning }
    if (stamped?.isValid) source.timestamp = dates![1]
    const at = stamped?.isValid ? stamped.toMillis() : entryShift.set({ hour: 7 }).toMillis()
    const record = observe(source, id, at, category, roomIn(body))
    if (!source.timestamp && record.status === 'resolved' && !record.warning) {
      record.warning = 'This update has a shift date but no exact logged time.'
    }
    records.push(record)
  }
  return records
}
