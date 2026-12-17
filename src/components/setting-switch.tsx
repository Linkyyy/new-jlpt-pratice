export default function SettingSwitch({ label, name, describedBy, checked, disabled = false, onChange }: {
  label: string;
  name?: string;
  describedBy?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return <label className={`flex min-h-11 items-center justify-between gap-3 text-sm font-semibold ${disabled ? "opacity-50" : "cursor-pointer"}`}>
    {label}
    <input type="checkbox" role="switch" name={name} aria-describedby={describedBy} className="peer sr-only" checked={checked} disabled={disabled}
      onChange={event => onChange(event.target.checked)} />
    <span aria-hidden="true" className="relative h-6 w-11 shrink-0 rounded-full bg-slate-300 transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-[var(--on-solid)] after:transition-transform after:content-[''] peer-checked:bg-indigo-600 peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-indigo-600" />
  </label>;
}
