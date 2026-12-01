import { projectLink } from '../shared/selection.ts'
import type { ResumeData } from '../shared/types.ts'

export interface LinkResult { where: string; url: string; ok: boolean; note: string }

async function check(url: string): Promise<{ ok: boolean; note: string }> {
  try {
    for (const method of ['HEAD', 'GET']) {
      const response = await fetch(url, { method, redirect: 'follow', signal: AbortSignal.timeout(10_000), headers: { 'User-Agent': 'Mozilla/5.0 (link check)' } })
      await response.body?.cancel()
      if (response.ok) return { ok: true, note: 'Works' }
      // These sites answer robots with their own codes, so the link can still be fine.
      if ([401, 403, 429, 999].includes(response.status)) return { ok: true, note: 'Blocks automatic checks' }
      if (method === 'GET') return { ok: false, note: response.status === 404 ? 'Not found, or private' : `Answers ${response.status}` }
    }
  } catch (error) {
    return { ok: false, note: (error as Error).name === 'TimeoutError' ? 'Took too long' : 'Can’t be reached' }
  }
  return { ok: false, note: 'Can’t be reached' }
}

export async function checkLinks(data: ResumeData): Promise<LinkResult[]> {
  const { linkedin, github, portfolio } = data.personalInfo
  const all = [
    { where: 'LinkedIn', url: linkedin }, { where: 'GitHub', url: github }, { where: 'Portfolio', url: portfolio },
    ...data.projects.map((project) => ({ where: project.name, url: projectLink(project) })),
  ].filter(({ url }) => /^https?:\/\//i.test(url ?? ''))
  const answers = new Map<string, Promise<{ ok: boolean; note: string }>>()
  return Promise.all(all.map(async ({ where, url }) => {
    if (!answers.has(url)) answers.set(url, check(url))
    return { where, url, ...(await answers.get(url)!) }
  }))
}
