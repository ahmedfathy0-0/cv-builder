import type { ResumeData } from './types.ts'

/** Small made-up CV used by the tests. */
export function sampleData(): ResumeData {
  return {
    personalInfo: {
      name: 'Sara Ali', title: 'Engineer', email: 'sara@example.com', phone: '+20 100 000 0000',
      linkedin: 'https://linkedin.com/in/sara', github: 'https://github.com/sara', portfolio: 'https://sara.example.com', address: 'Cairo, Egypt',
    },
    education: { university: 'Cairo University', location: 'Giza, Egypt', degree: 'B.Sc. in Computer Engineering', gpa: '3.5', startYear: '2022', endYear: '2027' },
    summaries: [
      { id: 'sum-web', variant: 'Web', content: 'Engineer building React and Node.js applications with PostgreSQL.' },
      { id: 'sum-hw', variant: 'Hardware', content: 'Engineer designing RTL in Verilog for FPGA and ASIC targets.' },
    ],
    experiences: [
      { id: 'exp-1', variant: 'web', company: 'Acme', location: 'Cairo', role: 'Developer', dates: 'June 2022 -- 2024', items: [{ title: 'ERP', description: 'Built an ERP in React used by 12 staff across 3 branches.' }] },
    ],
    projects: [
      { id: 'shop', name: 'Shop', technologies: 'React, TypeScript, Docker', year: '2025', category: 'web', sourceCodeUrl: 'https://github.com/sara/shop', items: [{ title: 'Store', description: 'Built a store with React, REST APIs and PostgreSQL serving 500 users.' }] },
      { id: 'cpu', name: 'CPU', technologies: 'VHDL, QuestaSim', year: '2024', category: 'hardware', sourceCodeUrl: 'https://github.com/sara/cpu', items: [{ title: 'Core', description: 'Designed a 32-bit pipelined processor with hazard detection.' }] },
      { id: 'vision', name: 'Vision', technologies: 'Python, OpenCV', year: '2024', category: 'ai', sourceCodeUrl: 'https://github.com/sara/vision', items: [{ title: 'Model', description: 'Trained a detector with PyTorch reaching 91% accuracy.' }] },
    ],
    activities: [
      { id: 'act-1', organization: 'IEEE', location: 'Cairo', role: 'Webmaster', dates: 'Oct 2025 -- Present', items: [{ title: 'Site', description: 'Maintained the branch website for 4 chapters.' }] },
    ],
    skills: [
      { id: 'sk-web', variant: 'web', label: 'Web', categories: [{ label: 'Web', items: 'React, TypeScript, Node.js, PostgreSQL' }] },
      { id: 'sk-hw', variant: 'hardware', label: 'Hardware', categories: [{ label: 'HDL', items: 'Verilog, VHDL, FPGA' }] },
    ],
  }
}
