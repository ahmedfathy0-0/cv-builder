import { useState, type ReactNode } from 'react'

/** Moves one entry of a list to another place. */
function move<T>(list: T[], from: number, to: number): T[] {
  const copy = [...list]
  const [item] = copy.splice(from, 1)
  if (item !== undefined) copy.splice(to, 0, item)
  return copy
}

/** A list that can be reordered by dragging, or with the arrow keys on each handle. */
export function Sortable({ ids, labels, onOrder, children }: { ids: string[]; labels: (id: string) => string; onOrder: (ids: string[]) => void; children: (id: string) => ReactNode }) {
  const [dragged, setDragged] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)

  function drop(target: string) {
    if (dragged && dragged !== target) onOrder(move(ids, ids.indexOf(dragged), ids.indexOf(target)))
    setDragged(null)
    setOver(null)
  }

  return (
    <ul className="sortable">
      {ids.map((id, i) => (
        <li
          key={id}
          className={`${dragged === id ? 'dragged' : ''} ${over === id && dragged && dragged !== id ? 'over' : ''}`}
          onDragOver={(event) => { if (dragged) { event.preventDefault(); setOver(id) } }}
          onDrop={(event) => { event.preventDefault(); drop(id) }}
        >
          <button
            type="button"
            className="handle"
            draggable
            aria-label={`Move ${labels(id)}. Use the up and down arrow keys.`}
            onDragStart={(event) => { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', id); setDragged(id) }}
            onDragEnd={() => { setDragged(null); setOver(null) }}
            onKeyDown={(event) => {
              const to = event.key === 'ArrowUp' ? i - 1 : event.key === 'ArrowDown' ? i + 1 : -1
              if (to < 0 || to >= ids.length) return
              event.preventDefault()
              onOrder(move(ids, i, to))
            }}
          >
            <svg viewBox="0 0 10 16" aria-hidden="true"><circle cx="2" cy="2" r="1.5" /><circle cx="8" cy="2" r="1.5" /><circle cx="2" cy="8" r="1.5" /><circle cx="8" cy="8" r="1.5" /><circle cx="2" cy="14" r="1.5" /><circle cx="8" cy="14" r="1.5" /></svg>
          </button>
          {children(id)}
        </li>
      ))}
    </ul>
  )
}
