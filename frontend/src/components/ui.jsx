import { forwardRef, useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Inbox, LoaderCircle, MoreHorizontal, Search, X } from "lucide-react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";

const buttonStyles = {
  primary: "bg-primary text-white hover:bg-primary-hover focus-visible:ring-primary/25",
  secondary: "border border-border bg-white text-heading hover:bg-slate-50",
  subtle: "text-secondary hover:bg-slate-100 hover:text-heading",
  danger: "bg-danger text-white hover:bg-red-700 focus-visible:ring-danger/20",
};

export function Button({
  children,
  variant = "primary",
  size = "md",
  icon: Icon,
  loading = false,
  className = "",
  disabled,
  type = "button",
  ...props
}) {
  const sizes = {
    sm: "min-h-9 px-3 text-xs",
    md: "min-h-10 px-4 text-sm",
    lg: "min-h-11 px-5 text-sm",
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors focus-visible:outline-none focus-visible:ring-4 disabled:cursor-not-allowed disabled:opacity-55 ${buttonStyles[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {loading ? <LoadingSpinner size="sm" /> : Icon ? <Icon size={16} aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

export const Input = forwardRef(function Input({ label, id, error, hint, className = "", ...props }, ref) {
  const inputId = id || label?.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const messageId = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;

  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-sm font-medium text-heading">
          {label}
          {props.required && <span className="ml-1 text-danger" aria-hidden="true">*</span>}
        </label>
      )}
      <input
        ref={ref}
        id={inputId}
        aria-invalid={Boolean(error)}
        aria-describedby={messageId}
        className={`min-h-11 w-full rounded-lg border bg-white px-3.5 text-sm text-heading shadow-sm outline-none transition placeholder:text-slate-400 focus:border-primary focus:ring-4 focus:ring-primary/10 ${error ? "border-danger" : "border-border"} ${className}`}
        {...props}
      />
      {error && <p id={messageId} className="text-xs text-danger">{error}</p>}
      {!error && hint && <p id={messageId} className="text-xs text-secondary">{hint}</p>}
    </div>
  );
});

export const Select = forwardRef(function Select({ label, id, error, className = "", children, ...props }, ref) {
  const selectId = id || label?.toLowerCase().replace(/[^a-z0-9]+/g, "-");

  return (
    <div className="space-y-1.5">
      {label && <label htmlFor={selectId} className="block text-sm font-medium text-heading">{label}</label>}
      <select
        ref={ref}
        id={selectId}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${selectId}-error` : undefined}
        className={`min-h-11 w-full rounded-lg border bg-white px-3.5 text-sm text-heading shadow-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10 ${error ? "border-danger" : "border-border"} ${className}`}
        {...props}
      >
        {children}
      </select>
      {error && <p id={`${selectId}-error`} className="text-xs text-danger">{error}</p>}
    </div>
  );
});

export function SearchInput({ value, onChange, placeholder = "Search", className = "", ...props }) {
  return (
    <label className={`relative block ${className}`}>
      <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
      <input
        type="search"
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        aria-label={placeholder}
        className="min-h-10 w-full rounded-lg border border-border bg-white pl-10 pr-3 text-sm text-heading shadow-sm outline-none transition placeholder:text-slate-400 focus:border-primary focus:ring-4 focus:ring-primary/10"
        {...props}
      />
    </label>
  );
}

export function Badge({ children, tone = "neutral", className = "" }) {
  const tones = {
    neutral: "bg-slate-100 text-slate-700",
    primary: "bg-primary-light text-primary",
    success: "bg-green-50 text-green-700",
    warning: "bg-amber-50 text-amber-700",
    danger: "bg-red-50 text-red-700",
  };

  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${tones[tone]} ${className}`}>
      {children}
    </span>
  );
}

export function Avatar({ firstName = "", lastName = "", name, size = "md", className = "" }) {
  const initials = `${firstName?.[0] || ""}${lastName?.[0] || ""}` || name?.trim()?.[0] || "?";
  const dimensions = { sm: "h-8 w-8 text-xs", md: "h-10 w-10 text-sm", lg: "h-12 w-12 text-base" };
  const accessibleName = name || `${firstName} ${lastName}`.trim() || "User";

  return (
    <span
      role="img"
      aria-label={`${accessibleName} avatar`}
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-primary-light font-heading font-bold text-primary ${dimensions[size]} ${className}`}
    >
      {initials.toUpperCase()}
    </span>
  );
}

export function PageHeader({ eyebrow, title, description, action, className = "" }) {
  return (
    <header className={`mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between ${className}`}>
      <div className="min-w-0">
        {eyebrow && <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-primary">{eyebrow}</p>}
        <h1 className="font-heading text-2xl font-bold tracking-tight text-heading sm:text-[28px]">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm leading-6 text-secondary">{description}</p>}
      </div>
      {action && <div className="flex shrink-0 flex-wrap gap-2">{action}</div>}
    </header>
  );
}

export function Breadcrumbs({ items }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-4 flex min-w-0 items-center gap-2 overflow-hidden text-xs text-secondary">
      {items.map((item, index) => (
        <span key={`${item.label}-${index}`} className="flex min-w-0 items-center gap-2">
          {index > 0 && <ChevronRight size={13} aria-hidden="true" className="shrink-0 text-slate-400" />}
          {item.to && index !== items.length - 1 ? (
            <Link to={item.to} className="truncate transition hover:text-primary">{item.label}</Link>
          ) : (
            <span aria-current={index === items.length - 1 ? "page" : undefined} className="truncate font-medium text-heading">
              {item.label}
            </span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function LoadingSpinner({ size = "md", label = "Loading" }) {
  const dimensions = size === "sm" ? 14 : size === "lg" ? 24 : 18;
  return <LoaderCircle size={dimensions} aria-label={label} role="status" className="animate-spin" />;
}

export function SkeletonLoader({ rows = 3, className = "" }) {
  return (
    <div aria-label="Loading content" className={`animate-pulse space-y-3 ${className}`}>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="h-12 rounded-lg bg-slate-100" />
      ))}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, description, action, className = "" }) {
  return (
    <div className={`flex min-h-40 flex-col items-center justify-center px-6 py-10 text-center ${className}`}>
      <span className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
        <Icon size={20} aria-hidden="true" />
      </span>
      <h3 className="font-heading text-sm font-semibold text-heading">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-sm leading-5 text-secondary">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ title = "We couldn't load this information", description, onRetry }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-2 rounded-lg border border-red-100 bg-red-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-sm font-semibold text-red-800">{title}</p>
        {description && <p className="mt-1 text-sm text-red-700">{description}</p>}
      </div>
      {onRetry && <Button variant="secondary" size="sm" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

export function StatCard({ title, value, icon: Icon, change, comparison, accent = "blue" }) {
  const accents = {
    blue: "bg-primary-light text-primary",
    green: "bg-green-50 text-green-700",
    amber: "bg-amber-50 text-amber-700",
    violet: "bg-violet-50 text-violet-700",
  };

  return (
    <article className="rounded-card border border-border bg-surface p-4 card-shadow sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-secondary">{title}</p>
          <p className="mt-2 font-heading text-2xl font-bold tracking-tight text-heading">{value}</p>
        </div>
        {Icon && (
          <span className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${accents[accent]}`}>
            <Icon size={19} aria-hidden="true" />
          </span>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
        {change ? <Badge tone={change.startsWith("-") ? "danger" : "success"}>{change}</Badge> : <span className="text-secondary">No live comparison</span>}
        {comparison && <span className="text-secondary">{comparison}</span>}
      </div>
    </article>
  );
}

export function DataTable({ columns, rows, rowKey = "_id", emptyTitle = "No records found", emptyDescription }) {
  if (!rows.length) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-left text-sm">
        <thead className="bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-secondary">
          <tr>
            {columns.map((column) => <th key={column.key} scope="col" className="px-5 py-3.5">{column.label}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row, index) => (
            <tr key={row[rowKey] || index} className="transition-colors hover:bg-slate-50/70">
              {columns.map((column) => (
                <td key={column.key} className="px-5 py-4 align-middle">
                  {column.render ? column.render(row) : row[column.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pagination({ page, pageCount, total, onPageChange }) {
  if (pageCount <= 1) return null;

  return (
    <nav aria-label="Pagination" className="flex flex-col gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-xs text-secondary">
        Page <span className="font-semibold text-heading">{page}</span> of <span className="font-semibold text-heading">{pageCount}</span>
        {Number.isFinite(total) && <span> · {total} employees</span>}
      </p>
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" onClick={() => onPageChange(page - 1)} disabled={page <= 1} aria-label="Previous page">
          <ChevronLeft size={15} aria-hidden="true" /> Previous
        </Button>
        <Button variant="secondary" size="sm" onClick={() => onPageChange(page + 1)} disabled={page >= pageCount} aria-label="Next page">
          Next <ChevronRight size={15} aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
}

export function Modal({ open, title, description, onClose, children, className = "" }) {
  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section role="dialog" aria-modal="true" aria-labelledby="modal-title" aria-describedby={description ? "modal-description" : undefined} className={`max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-2xl sm:max-w-xl sm:rounded-xl ${className}`}>
        <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-border bg-white px-5 py-4 sm:px-6">
          <div>
            <h2 id="modal-title" className="font-heading text-lg font-bold text-heading">{title}</h2>
            {description && <p id="modal-description" className="mt-1 text-sm text-secondary">{description}</p>}
          </div>
          <button type="button" aria-label="Close dialog" onClick={onClose} className="rounded-lg p-2 text-secondary transition hover:bg-slate-100 hover:text-heading">
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className="p-5 sm:p-6">{children}</div>
      </section>
    </div>
  );
}

export function ConfirmDialog({ open, title, description, confirmLabel = "Confirm", variant = "danger", loading = false, onConfirm, onClose }) {
  return (
    <Modal open={open} title={title} description={description} onClose={onClose} className="sm:max-w-md">
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button variant={variant} loading={loading} onClick={onConfirm}>{confirmLabel}</Button>
      </div>
    </Modal>
  );
}

export function Dropdown({ label = "Open actions", triggerLabel, children }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const closeMenu = useCallback(() => {
    setOpen(false);
    setPosition(null);
  }, []);

  useEffect(() => {
    if (!open) return undefined;

    let frame;
    function updatePosition() {
      const trigger = triggerRef.current;
      const menu = menuRef.current;
      if (!trigger || !menu) return;

      const triggerRect = trigger.getBoundingClientRect();
      if (triggerRect.bottom < 0 || triggerRect.top > window.innerHeight) {
        closeMenu();
        return;
      }

      const menuRect = menu.getBoundingClientRect();
      const gap = 8;
      const edge = 8;
      const spaceBelow = window.innerHeight - triggerRect.bottom;
      const spaceAbove = triggerRect.top;
      const openAbove = spaceBelow < menuRect.height + gap && spaceAbove > spaceBelow;
      const top = openAbove
        ? Math.max(edge, triggerRect.top - menuRect.height - gap)
        : Math.min(window.innerHeight - menuRect.height - edge, triggerRect.bottom + gap);
      const left = Math.max(
        edge,
        Math.min(triggerRect.right - menuRect.width, window.innerWidth - menuRect.width - edge),
      );
      setPosition({ top, left });
    }

    function schedulePositionUpdate() {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(updatePosition);
    }

    function closeOnOutsidePointer(event) {
      if (triggerRef.current?.contains(event.target) || menuRef.current?.contains(event.target)) return;
      closeMenu();
    }

    function closeOnEscape(event) {
      if (event.key !== "Escape") return;
      closeMenu();
      triggerRef.current?.focus();
    }

    schedulePositionUpdate();
    window.addEventListener("resize", schedulePositionUpdate);
    document.addEventListener("scroll", schedulePositionUpdate, true);
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", schedulePositionUpdate);
      document.removeEventListener("scroll", schedulePositionUpdate, true);
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [closeMenu, open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => {
          if (open) closeMenu();
          else {
            setPosition(null);
            setOpen(true);
          }
        }}
        className={`flex h-9 items-center justify-center rounded-lg text-secondary transition hover:bg-slate-100 hover:text-heading focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${triggerLabel ? "gap-2 border border-border bg-white px-3 text-xs font-semibold shadow-sm" : "w-9"}`}
      >
        <MoreHorizontal size={18} aria-hidden="true" />
        {triggerLabel && <span>{triggerLabel}</span>}
      </button>
      {open && createPortal(
        <div
          ref={menuRef}
          role="group"
          aria-label={label}
          className="z-[60] max-h-[calc(100vh-1rem)] min-w-44 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-lg border border-border bg-white p-1.5 shadow-xl"
          style={{
            position: "fixed",
            top: position?.top ?? 0,
            left: position?.left ?? 0,
            visibility: position ? "visible" : "hidden",
          }}
        >
          {typeof children === "function" ? children(closeMenu) : children}
        </div>,
        document.body,
      )}
    </>
  );
}
