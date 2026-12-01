import type { ResumeData, Selection } from './types.ts'

/** Skill name, then other ways people write it. Names that are also ordinary words are listed in CASE_SENSITIVE. */
const SKILLS: Record<string, string[]> = {
  JavaScript: ['js', 'ecmascript'], TypeScript: ['ts'], Python: [], Java: [], 'C++': ['cpp', 'c plus plus'], 'C#': ['csharp', 'c sharp'], C: [], Go: ['golang'], Rust: [], PHP: [], SQL: [], Bash: ['shell scripting'], Kotlin: [], Swift: [], Ruby: [],
  React: ['react.js', 'reactjs'], 'Next.js': ['nextjs'], Angular: ['angularjs'], 'Vue.js': ['vue', 'vuejs'], Redux: ['redux toolkit'], 'Tailwind CSS': ['tailwind', 'tailwindcss'], 'Three.js': ['threejs'], HTML: ['html5'], CSS: ['css3'], 'Material UI': ['mui', 'material-ui'], Figma: [], Electron: [],
  'Node.js': ['nodejs', 'node'], Express: ['express.js', 'expressjs'], NestJS: ['nest.js'], Laravel: [], Django: [], Flask: [], FastAPI: [], 'Spring Boot': ['spring'], '.NET': ['dotnet', 'asp.net'], GraphQL: [], 'REST APIs': ['rest api', 'restful', 'restful apis', 'restful api', 'rest'], WebSockets: ['websocket'], Microservices: ['microservice'], gRPC: [],
  PostgreSQL: ['postgres'], MySQL: [], MongoDB: ['mongo'], Redis: [], Prisma: [], Firebase: [], Elasticsearch: [], SQLite: [],
  Docker: ['docker containers'], Kubernetes: ['k8s'], AWS: ['amazon web services'], Azure: [], 'Google Cloud': ['gcp'], 'CI/CD': ['cicd', 'continuous integration', 'continuous delivery'], Git: [], GitHub: [], GitLab: [], Linux: ['unix'], Terraform: [], Jenkins: [], Agile: ['scrum'],
  PyTorch: [], TensorFlow: [], Keras: [], OpenCV: [], YOLO: ['yolov5', 'yolov8'], NumPy: [], Pandas: [], 'scikit-learn': ['sklearn', 'scikit learn'], 'Machine learning': [], 'Deep learning': [], 'Computer vision': [], NLP: ['natural language processing'], CNN: ['cnns', 'convolutional neural networks', 'convolutional neural network'], LLM: ['llms', 'large language models'], 'Image processing': [],
  Verilog: ['verilog hdl'], SystemVerilog: ['system verilog'], VHDL: [], FPGA: ['fpgas'], ASIC: ['asics'], RTL: ['rtl design'], UVM: [], 'Static timing analysis': ['sta', 'timing analysis'], Synthesis: ['logic synthesis'], 'RTL-to-GDSII': ['rtl to gdsii', 'gdsii'], OpenLane: ['openlane2', 'openlane 2'], QuestaSim: ['questa'], ModelSim: [], Quartus: ['intel quartus', 'quartus prime'], Vivado: [], 'DRC/LVS': ['drc', 'lvs'], VLSI: [], 'RISC-V': ['riscv'], MIPS: [], 'Computer architecture': [], 'Functional verification': ['verification'],
  STM32: [], ESP32: [], Arduino: ['avr'], ARM: ['arm cortex'], RTOS: ['freertos'], 'Embedded systems': ['embedded'], Firmware: [], ROS: ['ros2', 'ros noetic'], Robotics: [], I2C: [], SPI: [], UART: [], CAN: ['can bus'], PID: [],
  OpenGL: [], GLSL: [], Vulkan: [], Qt: [], GTK: ['gtkmm'], CMake: [], 'Computer graphics': [], Assembly: ['x86 assembly'],
  'Data structures': [], Algorithms: ['algorithm'], OOP: ['object-oriented programming', 'object oriented programming', 'object-oriented'], 'Design patterns': [], 'Operating systems': [], Multithreading: ['concurrency'], Networking: ['socket programming', 'network socket programming'], 'Unit testing': ['unit tests'], Jest: [], Playwright: [], Cypress: [],
}

/** Names that would match ordinary words, so their exact spelling is required. "C" also needs a list around it. */
const CASE_SENSITIVE = new Set(['Go', 'CAN', 'ARM', 'REST', 'Rust', 'Swift', 'Express', 'Agile', 'Synthesis', 'Electron', 'ROS', 'PID', 'Spring', 'RTL', 'SPI', 'Assembly', 'Ruby', 'Flask'])
const EXTRA_CASE: Record<string, string[]> = { Express: ['Express.js', 'ExpressJS', 'express.js', 'expressjs', 'Express'], 'REST APIs': ['REST'], 'Spring Boot': ['Spring Boot'], 'Static timing analysis': ['STA'], 'Vue.js': ['Vue'], 'Node.js': ['Node'] }
const ORDINARY = new Set(['rest', 'node', 'spring', 'sta', 'vue', 'go'])

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const EDGE_START = '(?<![A-Za-z0-9_+#.-])'
const EDGE_END = '(?![A-Za-z0-9_+#-]|\\.[A-Za-z0-9])'
const build = (names: string[], flags: string) => new RegExp(EDGE_START + '(?:' + names.map(escape).join('|') + ')' + EDGE_END, flags)

const PATTERNS: { name: string; tests: RegExp[] }[] = Object.entries(SKILLS).map(([name, aliases]) => {
  if (name === 'C') return { name, tests: [/(?:^|[,;:(/]\s*)C(?=\s*(?:[,;)/]|$| and C\+\+|\/C\+\+))|(?<![A-Za-z])C\/C\+\+/gm] }
  const loose = aliases.filter((alias) => !ORDINARY.has(alias))
  const exact = EXTRA_CASE[name] ?? []
  if (!CASE_SENSITIVE.has(name)) loose.push(name)
  else if (exact.length === 0) exact.push(name)
  const tests: RegExp[] = []
  if (loose.length) tests.push(build(loose.sort((a, b) => b.length - a.length), 'gi'))
  if (exact.length) tests.push(build([...exact].sort((a, b) => b.length - a.length), 'g'))
  return { name, tests }
})

/** Skills mentioned in a text, with how often. */
export function findSkills(text: string): Map<string, number> {
  const found = new Map<string, number>()
  for (const { name, tests } of PATTERNS) {
    let count = 0
    for (const test of tests) count += text.match(test)?.length ?? 0
    if (count) found.set(name, count)
  }
  return found
}

const itemsText = (items: { title: string; description: string }[]) => items.map((item) => `${item.title}: ${item.description}`).join('\n')
export const projectText = (p: ResumeData['projects'][number]) => `${p.name}\n${p.technologies}\n${itemsText(p.items)}`
export const experienceText = (e: ResumeData['experiences'][number]) => `${e.role}\n${itemsText(e.items)}`
export const skillsText = (s: ResumeData['skills'][number]) => s.categories.map((c) => `${c.label}, ${c.items}`).join('\n')

export interface Keyword { name: string; count: number; covered: boolean; places: string[] }
export interface Ranked { id: string; name: string; matched: string[]; score: number; included: boolean }
export interface JobMatch {
  keywords: Keyword[]
  /** Percent of the job's keywords that this CV mentions. Null when the job names none. */
  coverage: number | null
  projects: Ranked[]
  suggested: Selection
  suggestedCoverage: number | null
}

const MAX_PROJECTS = 4

export function matchJob(data: ResumeData, selection: Selection, jobText: string): JobMatch {
  const wanted = findSkills(jobText)
  const weight = (text: string) => {
    const has = findSkills(text)
    const matched = [...wanted.keys()].filter((name) => has.has(name))
    return { matched, score: matched.reduce((sum, name) => sum + 1 + Math.min(2, (wanted.get(name) ?? 1) - 1) * 0.5, 0) }
  }
  const coverageOf = (chosen: Selection) => {
    const places = new Map<string, string[]>()
    const note = (place: string, text: string) => {
      for (const name of findSkills(text).keys()) places.set(name, [...(places.get(name) ?? []), place])
    }
    for (const summary of data.summaries) if (summary.id === chosen.summaryId) note('Summary', summary.content)
    for (const item of data.experiences) if (chosen.experienceIds.includes(item.id)) note(item.company, experienceText(item))
    for (const item of data.projects) if (chosen.projectIds.includes(item.id)) note(item.name, projectText(item))
    for (const item of data.activities) if (chosen.activityIds.includes(item.id)) note(item.organization, itemsText(item.items))
    for (const set of data.skills) if (set.id === chosen.skillsId) note('Skills', skillsText(set))
    const keywords = [...wanted].map(([name, count]): Keyword => ({ name, count, covered: places.has(name), places: places.get(name) ?? [] }))
      .sort((a, b) => Number(a.covered) - Number(b.covered) || b.count - a.count || a.name.localeCompare(b.name))
    const coverage = keywords.length ? Math.round((keywords.filter((k) => k.covered).length / keywords.length) * 100) : null
    return { keywords, coverage }
  }
  const best = <T extends { id: string }>(list: T[], text: (item: T) => string, current: string | null) => {
    const ranked = list.map((item) => ({ id: item.id, score: weight(text(item)).score })).sort((a, b) => b.score - a.score)
    const top = ranked[0]
    const now = ranked.find((item) => item.id === current)
    return top && top.score > (now?.score ?? 0) ? top.id : current
  }

  const projects = data.projects
    .map((project): Ranked => ({ id: project.id, name: project.name, ...weight(projectText(project)), included: selection.projectIds.includes(project.id) }))
    .sort((a, b) => b.score - a.score || Number(b.included) - Number(a.included))

  const suggested: Selection = wanted.size === 0 ? { ...selection } : {
    ...selection,
    projectIds: projects.filter((p) => p.score > 0 || p.included).slice(0, Math.max(MAX_PROJECTS, 1)).map((p) => p.id),
    summaryId: best(data.summaries, (s) => s.content, selection.summaryId),
    skillsId: best(data.skills, skillsText, selection.skillsId),
  }
  return { ...coverageOf(selection), projects, suggested, suggestedCoverage: coverageOf(suggested).coverage }
}
