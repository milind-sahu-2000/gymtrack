import { DAY_NAMES } from '../services/format';

// Seven day buttons. value is a list of ISO weekdays (1 = Monday ... 7 = Sunday).
export default function WeekdayPicker({ value, onChange }) {
  const toggle = (n) => onChange(value.includes(n) ? value.filter((x) => x !== n) : [...value, n].sort());
  return (
    <div className="chips" role="group" aria-label="Days of the week">
      {DAY_NAMES.map((name, i) => (
        <button type="button" key={name} aria-pressed={value.includes(i + 1)} className={'chip' + (value.includes(i + 1) ? ' on' : '')}
          onClick={() => toggle(i + 1)}>{name}</button>
      ))}
    </div>
  );
}
