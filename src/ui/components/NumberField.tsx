import { useState } from 'react';

type Props = {
  label?: string;
  className?: string;
  /** Verdi i interne enheter. */
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  unit?: string;
  /** Intern → visning. */
  toDisplay?: (v: number) => number;
  /** Visning → intern. */
  fromDisplay?: (v: number) => number;
  list?: string;
  optional?: boolean;
  placeholder?: string;
};

const id = (v: number) => v;
const show = (v: number | undefined, f: (v: number) => number) =>
  v === undefined ? '' : String(Number(f(v).toPrecision(10))).replace('.', ',');

/** Tallfelt som godtar desimalkomma og viser verdien i visningsenheter. */
export function NumberField({
  label,
  value,
  onChange,
  unit,
  toDisplay = id,
  fromDisplay = id,
  list,
  optional,
  placeholder,
  className,
}: Props) {
  const [text, setText] = useState(show(value, toDisplay));
  const [prev, setPrev] = useState(value);
  // Synkroniser teksten når verdien endres utenfra (ikke mens brukeren skriver samme tall).
  if (value !== prev) {
    setPrev(value);
    const parsed = Number(text.replace(',', '.'));
    const current = value === undefined ? undefined : toDisplay(value);
    const same =
      text.trim() === '' ? current === undefined : Math.abs(parsed - (current ?? NaN)) < 1e-9;
    if (!same) setText(show(value, toDisplay));
  }
  return (
    <label className={`field ${className ?? ''}`}>
      {label && <span className="field-label">{label}</span>}
      <span className="field-input">
        <input
          inputMode="decimal"
          value={text}
          list={list}
          placeholder={placeholder}
          onChange={(e) => {
            setText(e.target.value);
            const t = e.target.value.trim().replace(',', '.');
            if (t === '' && optional) onChange(undefined);
            else if (t !== '' && Number.isFinite(Number(t))) onChange(fromDisplay(Number(t)));
          }}
        />
        {unit && <span className="unit">{unit}</span>}
      </span>
    </label>
  );
}
