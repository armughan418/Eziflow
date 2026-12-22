import { forwardRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export const PasswordInput = forwardRef(function PasswordInput({ label, error, id, ...props }, ref) {
  const [visible, setVisible] = useState(false);
  const inputId = id || label.toLowerCase().replace(/[^a-z0-9]+/g, "-");

  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block text-sm font-medium text-heading">{label}</label>
      <div className="relative">
        <input
          {...props}
          ref={ref}
          id={inputId}
          type={visible ? "text" : "password"}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${inputId}-error` : undefined}
          className={`min-h-11 w-full rounded-lg border bg-white px-3.5 py-2.5 pr-12 text-sm text-heading shadow-sm outline-none transition placeholder:text-slate-400 focus:border-primary focus:ring-4 focus:ring-primary/10 ${error ? "border-danger" : "border-border"}`}
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-r-lg text-secondary transition hover:bg-slate-50 hover:text-heading"
        >
          {visible ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
        </button>
      </div>
      {error && <p id={`${inputId}-error`} className="text-xs text-danger">{error}</p>}
    </div>
  );
});
