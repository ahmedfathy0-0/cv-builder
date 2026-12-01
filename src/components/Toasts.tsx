import type { Toast } from '../studio'

export function Toasts({ toasts, onClose }: { toasts: Toast[]; onClose: (id: number) => void }) {
  return (
    <div className="toasts" role="status">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast ${toast.kind}`}>
          <span>{toast.text}</span>
          {toast.action && <button onClick={() => { toast.action?.run(); onClose(toast.id) }}>{toast.action.label}</button>}
          <button aria-label="Dismiss" onClick={() => onClose(toast.id)}>✕</button>
        </div>
      ))}
    </div>
  )
}
