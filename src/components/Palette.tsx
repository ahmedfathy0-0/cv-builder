import { useState } from 'react'
import { useStudio, VIEWS } from '../studio'
import { Modal } from './Modal'

/** Jump anywhere: views, versions and every entry. */
export function Palette({ onClose }: { onClose: () => void }) {
  const { data, workspace, version, setView, switchVersion, edit, fit } = useStudio()
  const [query, setQuery] = useState('')
  const [at, setAt] = useState(0)

  const commands = [
    ...VIEWS.map((view) => ({ id: view.id as string, kind: 'Go to', label: view.label, run: () => setView(view.id) })),
    { id: 'fit', kind: 'Action', label: 'Fit to one page', run: () => void fit() },
    ...workspace.versions.filter((item) => item.id !== version.id).map((item) => ({ id: item.id, kind: 'Version', label: item.name, run: () => void switchVersion(item.id) })),
    ...data.projects.map((item) => ({ id: item.id, kind: 'Project', label: item.name, run: () => edit({ list: 'projects', id: item.id }) })),
    ...data.experiences.map((item) => ({ id: item.id, kind: 'Experience', label: `${item.role}, ${item.company}`, run: () => edit({ list: 'experiences', id: item.id }) })),
    ...data.activities.map((item) => ({ id: item.id, kind: 'Activity', label: item.organization, run: () => edit({ list: 'activities', id: item.id }) })),
    ...data.skills.map((item) => ({ id: item.id, kind: 'Skills', label: item.label, run: () => edit({ list: 'skills', id: item.id }) })),
    ...data.summaries.map((item) => ({ id: item.id, kind: 'Summary', label: item.variant, run: () => edit({ list: 'summaries', id: item.id }) })),
  ]
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const found = commands.filter((command) => words.every((word) => `${command.kind} ${command.label}`.toLowerCase().includes(word))).slice(0, 12)
  const active = Math.min(at, found.length - 1)

  function choose(index: number) {
    const command = found[index]
    if (!command) return
    onClose()
    command.run()
  }

  return (
    <Modal label="Search" className="palette" onClose={onClose}>
      <input
        role="combobox" aria-label="Search commands" aria-expanded="true" aria-controls="palette-list" aria-activedescendant={found[active] ? `palette-${active}` : undefined}
        placeholder="Search views, versions and entries…" value={query} autoFocus
        onChange={(event) => { setQuery(event.target.value); setAt(0) }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') { event.preventDefault(); setAt(Math.min(active + 1, found.length - 1)) }
          if (event.key === 'ArrowUp') { event.preventDefault(); setAt(Math.max(active - 1, 0)) }
          if (event.key === 'Enter') { event.preventDefault(); choose(active) }
        }}
      />
      <ul id="palette-list" role="listbox" aria-label="Results">
        {found.map((command, i) => (
          <li key={`${command.kind}-${command.id}`} id={`palette-${i}`} role="option" aria-selected={i === active} onMouseMove={() => setAt(i)} onClick={() => choose(i)}>
            <span>{command.label}</span><span className="muted">{command.kind}</span>
          </li>
        ))}
        {found.length === 0 && <li className="muted none">Nothing matches “{query}”.</li>}
      </ul>
    </Modal>
  )
}
