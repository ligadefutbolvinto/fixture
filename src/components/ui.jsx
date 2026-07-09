import {
  AlertCircle,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Eye,
  Loader2,
  LogOut,
  RefreshCw,
  Save,
} from 'lucide-react';
import { BADGE_STATES } from '../lib/fixtureApi';

export function Button({ children, icon: Icon, variant = 'primary', busy = false, ...props }) {
  return (
    <button className={`button ${variant}`} disabled={busy || props.disabled} {...props}>
      {busy ? <Loader2 className="spin" size={18} aria-hidden="true" /> : Icon ? <Icon size={18} /> : null}
      <span>{children}</span>
    </button>
  );
}

export function IconButton({ label, icon: Icon, ...props }) {
  return (
    <button className="icon-button" type="button" title={label} aria-label={label} {...props}>
      <Icon size={18} />
    </button>
  );
}

export function Alert({ type = 'error', children }) {
  if (!children) return null;
  return (
    <div className={`alert ${type}`} role={type === 'error' ? 'alert' : 'status'}>
      <AlertCircle size={18} />
      <span>{children}</span>
    </div>
  );
}

export function EmptyState({ title, text }) {
  return (
    <div className="empty-state">
      <Clock size={28} />
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}

export function Field({ label, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export function StateBadge({ state }) {
  const normalized = BADGE_STATES.includes(state) ? state : 'observado';
  return <span className={`badge state-${normalized}`}>{state || 'sin estado'}</span>;
}

export function DataTable({ columns, rows, emptyText = 'No hay registros para mostrar.' }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key}>{column.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length ? (
            rows.map((row, index) => (
              <tr key={row.id || index}>
                {columns.map((column) => (
                  <td key={column.key}>{column.render ? column.render(row, index) : row[column.key]}</td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={columns.length} className="table-empty">
                {emptyText}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export function PageHeader({ title, description, action }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {description ? <p>{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function RefreshButton({ onClick, busy }) {
  return <Button icon={RefreshCw} variant="secondary" busy={busy} onClick={onClick}>Actualizar</Button>;
}

export const icons = {
  CalendarCheck,
  CheckCircle2,
  Eye,
  LogOut,
  Save,
};
