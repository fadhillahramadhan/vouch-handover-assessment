import { DateTime } from 'luxon'
import { hotelZone } from '../../utils/hotel-zone.js'
import { priorities, type HandoverRequest, type Item, type Report, type State } from '../../../../shared/handover.js'
import { extractProse, extractStructured, type Category, type Observation } from './evidence.js'

type Thread = { history: Observation[]; context: Observation[] }
const labels: Record<Category, string> = {
  aircon: 'Check air conditioning',
  leak: 'Follow up on the leak',
  documents: 'Review outstanding passport submissions',
  deposit: 'Follow up on the outstanding deposit',
  no_show: 'Review the no-show charge',
  occupancy: 'Verify occupancy before billing',
  safe: 'Check whether access to the room safe was restored',
  network: 'Verify the Wi-Fi report',
  damage: 'Review the reported damage',
  waiver: 'Deposit waiver recorded',
  guest_note: 'Review the message left at the front desk',
  parcel: 'Parcel held at the front desk',
  checkout: 'Follow up on the checkout request',
  health: 'Review the guest welfare note',
  noise: 'Follow up on the noise complaint',
  breakfast: 'Verify the breakfast complaint',
  booking: 'Verify booking details',
  routine: 'Front desk update',
  other: 'Review this shift note',
}
const urgent = new Set<Category>(['leak', 'documents', 'deposit', 'no_show', 'safe', 'occupancy'])
const staySensitive = new Set<Category>(['deposit', 'no_show', 'checkout', 'booking', 'damage'])
const unscopedThreads = new Set<Category>(['routine', 'other', 'guest_note', 'breakfast', 'waiver', 'parcel', 'noise'])

function groupKey(event: Observation) {
  if (unscopedThreads.has(event.category)) return event.id
  const location = event.relatedRoom ?? event.room
  if (event.category === 'documents') return event.category
  if (!location) return event.id
  return event.category + ':' + location
}

function compatible(event: Observation, thread: Thread) {
  const knownGuest = [...thread.history].reverse().find(entry => entry.guest)?.guest
  if (knownGuest && event.guest && knownGuest.toLowerCase() !== event.guest.toLowerCase()) return false
  return true
}

function group(records: Observation[], warnings: Set<string>) {
  const buckets = new Map<string, Thread[]>()
  const stayRecords = records.filter(record => record.category === 'routine' && record.room && record.guest)
  for (const event of records) {
    const key = groupKey(event)
    const threads = buckets.get(key) ?? []
    const stay = staySensitive.has(event.category)
      ? stayRecords.find(({ room, guest, at }) => room === event.room && event.guest && guest !== event.guest
        && at <= event.at && threads.some(thread => thread.history.at(-1)!.at < at))
      : undefined
    const candidates = stay ? [] : threads.filter(thread => compatible(event, thread))
    if (candidates.length === 1) {
      candidates[0].history.push(event)
      continue
    }
    if (candidates.length > 1) warnings.add('A note could match several stays. Its status was kept separate for review.')
    const context = event.category === 'occupancy'
      ? stayRecords.filter(entry => entry.room === event.room && entry.at <= event.at).slice(-1)
      : []
    threads.push({ history: [event], context })
    buckets.set(key, threads)
  }
  return [...buckets.values()].flat()
}

export function itemText(last: Observation, closed: boolean) {
  if (closed && last.category === 'leak') return 'Corridor leak resolved'
  if (closed && last.category === 'no_show') return 'No-show charge recorded'
  if (closed && last.category === 'noise') return 'Noise complaint resolved'
  if (closed && !['routine', 'waiver', 'parcel'].includes(last.category)) return 'Resolved update to review'
  if (last.category === 'no_show' && last.warning) return 'Verify the disputed no-show charge'
  if (last.category === 'safe' && /护照.{0,20}锁在里面|\bpassport\b.{0,24}\blocked\b.{0,14}\bsafe\b/iu.test(last.source.text)) {
    return 'Check the safe holding the guest’s passport'
  }
  const backlog = /\bbacklog of (\d+) passports\b/i.exec(last.source.text)
  if (last.category === 'documents' && backlog) {
    return 'Submit ' + backlog[1] + ' outstanding passports'
  }
  const deposit = /\b([A-Z]{3} \d+(?:\.\d{2})?) deposit\b/i.exec(last.source.text)
  if (last.category === 'deposit' && deposit) return 'Follow up on the ' + deposit[1] + ' deposit'
  const fee = /\bproposes charging (?:the )?([A-Z]{3} \d+(?:\.\d{2})?) damage fee\b/i.exec(last.source.text)
  if (last.category === 'damage' && fee) {
    return 'Review the proposed ' + fee[1] + ' damage fee'
  }
  if (last.category === 'aircon' && /\b(?:repair scheduled|scheduled .*repair)\b/i.test(last.source.text)) return 'Check the scheduled aircon repair'
  return labels[last.category]
}

function historyOrder(a: Observation, b: Observation) {
  return a.at - b.at || a.id.localeCompare(b.id)
}

function summarize(thread: Thread, morningDate: string, warnings: Set<string>) {
  const history = thread.history
  const last = history.at(-1)!
  const first = history[0]
  const conflicting = history.some(event => event.id !== last.id && event.at === last.at
    && event.status !== last.status && event.status !== 'unknown')
  if (conflicting) warnings.add('Updates at the same time disagree on the outcome. Check the source history.')
  const closed = last.status === 'resolved' && !conflicting
  const inCurrentShift = last.source.shiftMorning === morningDate
  const openedEarlier = first.source.shiftMorning < morningDate
  let state: State = openedEarlier ? 'still_open' : 'new_tonight'
  if (closed && !inCurrentShift) state = 'resolved_earlier'
  if (closed && inCurrentShift && (openedEarlier || history.some(event => event.status === 'open'))) state = 'newly_resolved'
  const archived = state === 'resolved_earlier' && history.length === 1 && last.category === 'routine'

  const activeIssue = !closed && !(last.status === 'unknown' && /^(?:routine|other)$/.test(last.category))
  const priority = closed || last.category === 'health' ? 'fyi' : activeIssue && urgent.has(last.category) ? 'act' : 'pending'
  const ordered = [...history, ...thread.context].sort(historyOrder).reverse()
  const item: Item = {
    text: itemText(last, closed),
    priority,
    state,
    refs: [...new Set(ordered.map(event => event.id))],
  }
  if (last.room ?? last.relatedRoom) item.room = last.room ?? last.relatedRoom
  item.detail = last.warning ?? last.source.text
  if (last.warning && !closed) warnings.add(last.warning)
  return { item, closed, archived }
}

export function analyzeHandover(input: HandoverRequest) {
  const morning = DateTime.fromISO(input.morningDate, { zone: hotelZone(input.hotel.timezone) }).startOf('day')
  if (!morning.isValid) throw new Error('Could not determine hotel-local morning')
  const cutoff = morning.set({ hour: 7 })
  const warnings = new Set<string>()
  const warn = (message: string) => warnings.add(message)
  const records = [
    ...extractStructured(input.events, morning, cutoff, warn),
    ...extractProse(input.proseText, morning, cutoff, warn),
  ].sort(historyOrder)
  if (!records.length) {
    warn(!input.events.length && !input.proseText.trim()
      ? 'No input received. Verify the feed.'
      : 'No usable records were found by the cutoff. Verify the feed.')
  }

  const summaries = group(records, warnings).map(thread => summarize(thread, input.morningDate, warnings))
  const archived = summaries.filter(summary => summary.archived).map(summary => summary.item)
  const closedRefs = new Set(summaries.filter(summary => summary.closed).map(summary => summary.item.refs[0]))
  const items = summaries.filter(summary => !summary.archived).map(summary => summary.item)
    .sort((a, b) => priorities.indexOf(a.priority) - priorities.indexOf(b.priority))

  const original = new Map(records.map(record => [record.id, record.source]))
  const sources = Object.fromEntries(
    [...new Set(items.flatMap(item => item.refs))].map(ref => {
      const source = original.get(ref)
      if (!source) throw new Error('Missing evidence reference')
      return [ref, source]
    }),
  )
  const report: Report = { morningDate: input.morningDate, cutoff: cutoff.toISO()!, items, sources, warnings: [...warnings] }
  return { report, archived, closedRefs, observations: new Map(records.map(entry => [entry.id, entry])) }
}

export function generateHandover(input: HandoverRequest): Report {
  return analyzeHandover(input).report
}
