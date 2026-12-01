import { createContext, useContext } from 'react'
import type { Analysis } from '../shared/analysis.ts'
import type { CompileResult, ListName, ResumeData, Selection, Version, Workspace } from '../shared/types.ts'

export const VIEWS = [
  { id: 'content', label: 'Content' },
  { id: 'design', label: 'Design' },
  { id: 'suggestions', label: 'Suggestions' },
  { id: 'match', label: 'Job match' },
  { id: 'applications', label: 'Applications' },
  { id: 'data', label: 'Data' },
] as const
export type View = (typeof VIEWS)[number]['id']

export interface Toast { id: number; text: string; kind: 'ok' | 'error'; action?: { label: string; run: () => void } }

export type Editing = { list: ListName; id: string | null; focus?: string } | { list: 'personalInfo' | 'education' } | null

export interface Studio {
  data: ResumeData
  workspace: Workspace
  version: Version
  selection: Selection
  analysis: Analysis
  saved: boolean
  view: View
  setView: (view: View) => void
  patch: (change: Partial<Selection>) => void
  /** Runs a change on the backend, reloads, and reports problems. Resolves to false on failure. */
  run: (work: () => Promise<unknown>, done?: string, undo?: () => Promise<unknown>) => Promise<boolean>
  toast: (text: string, kind?: Toast['kind'], action?: Toast['action']) => void
  editing: Editing
  edit: (editing: Editing) => void
  result: CompileResult | null
  compiling: boolean
  compileError: string
  fit: () => Promise<void>
  switchVersion: (id: string) => Promise<void>
  createVersion: (name: string, selection: Selection) => Promise<void>
}

export const StudioContext = createContext<Studio | null>(null)

export function useStudio(): Studio {
  const studio = useContext(StudioContext)
  if (!studio) throw new Error('useStudio needs StudioContext')
  return studio
}
