import { Icon } from '../../../components/common/Icon.js'
import { previousDay, displayDate } from '../../../utils/date.js'

export function MorningPicker({ date, mornings, timezone, changeMorning }: {
  date: string
  mornings: string[]
  timezone?: string
  changeMorning: (date: string) => void
}) {
  const index = mornings.indexOf(date)
  const hasNext = index >= 0 && index + 1 < mornings.length
  return (
      <div className="intro">
        <div><h1>Morning handover</h1>{date && <p><Icon name="moon" size={16}/> Night shift <span>·</span> {displayDate(previousDay(date))}, 23:00 – {displayDate(date)}, 07:00{timezone ? ' ' + timezone : ''}</p>}</div>
        <div className="date-picker">
          <button aria-label="Previous morning" disabled={index <= 0} onClick={() => changeMorning(mornings[index - 1])}><Icon name="back"/></button>
          <input aria-label="Handover morning" type="date" disabled={!mornings.length} value={date} min={mornings[0]} max={mornings.at(-1)} onChange={event => {
            if (mornings.includes(event.currentTarget.value)) changeMorning(event.currentTarget.value)
          }}/>
          <button aria-label="Next morning" disabled={!hasNext} title={hasNext ? 'Next morning' : 'Latest available handover'} onClick={() => changeMorning(mornings[index + 1])}><Icon name="caret"/></button>
        </div>
      </div>
  )
}
