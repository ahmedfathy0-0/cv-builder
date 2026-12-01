import { useEffect, useRef, type ReactNode } from 'react'

export function Modal({ label, className = '', canClose = () => true, onClose, children }: { label: string; className?: string; canClose?: () => boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])
  return (
    <dialog ref={ref} className={className} aria-label={label} onClose={onClose} onCancel={(event) => { if (event.target === event.currentTarget && !canClose()) event.preventDefault() }} onMouseDown={(event) => { if (event.target === event.currentTarget && canClose()) event.currentTarget.close() }}>
      <div className="dialog-inner">{children}</div>
    </dialog>
  )
}
