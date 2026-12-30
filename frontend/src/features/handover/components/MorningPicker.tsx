import { Icon } from '../../../components/common/Icon.js'
import { previousDay, displayDate } from '../../../utils/date.js'

export function MorningPicker({ date, timezone, changeMorning }: {
  date: string
  timezone?: string
  changeMorning: (date: string) => void
}) {
  return (
      <div className="intro">
        <div><h1>Morning handover</h1><p><Icon name="moon" size={16}/> Night shift <span>·</span> {displayDate(previousDay(date))}, 23:00 – {displayDate(date)}, 07:00{timezone ? ' ' + timezone : ''}</p></div>
        <div className="date-picker">
          <button aria-label="Previous morning" onClick={() => changeMorning(previousDay(date))}><Icon name="back"/></button>
          <input aria-label="Handover morning" type="date" value={date} min="0002-01-01" max="9998-12-31" onChange={event => {
            if (event.currentTarget.value && event.currentTarget.validity.valid) changeMorning(event.currentTarget.value)
          }}/>
          <button aria-label="Next morning" onClick={() => changeMorning(previousDay(date, 1))}><Icon name="caret"/></button>
        </div>
      </div>
  )
}
