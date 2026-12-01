import { CONTACTS, DENSITIES, TEMPLATES, type ContactField, type Density, type Template } from '../../shared/types.ts'
import { useStudio } from '../studio'

const TEMPLATE_TEXT: Record<Template, [string, string]> = { classic: ['Classic', 'Centered, black, traditional'], modern: ['Modern', 'Clean sans-serif, left aligned'], editorial: ['Editorial', 'Serif with small capitals'] }
const DENSITY_TEXT: Record<Density, string> = { roomy: 'Roomy', normal: 'Normal', compact: 'Compact', tight: 'Tight' }
const CONTACT_TEXT: Record<ContactField, string> = { email: 'Email', phone: 'Phone', linkedin: 'LinkedIn', github: 'GitHub', portfolio: 'Portfolio', address: 'Location' }
const COLORS = ['#1f5fd0', '#0f766e', '#9a4c12', '#7c2d92', '#b3202c', '#1f2937']

export function Design() {
  const { data, selection, patch } = useStudio()
  return (
    <>
      <div className="head"><h1>Design</h1></div>
      <fieldset className="group">
        <legend>Template</legend>
        <div className="cards">
          {TEMPLATES.map((template) => (
            <label key={template} className={`choice ${template}`}>
              <input type="radio" name="template" checked={selection.template === template} onChange={() => patch({ template })} />
              <span className="mini" aria-hidden="true" style={{ '--c': template === 'classic' ? '#111' : selection.accent } as React.CSSProperties}><i /><i /><i /><i /><i /><i /></span>
              <b>{TEMPLATE_TEXT[template][0]}</b><span className="muted">{TEMPLATE_TEXT[template][1]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {selection.template !== 'classic' && (
        <fieldset className="group">
          <legend>Color</legend>
          <div className="swatches">
            {COLORS.map((color) => <button key={color} type="button" className="swatch" style={{ background: color }} aria-label={`Use color ${color}`} aria-pressed={selection.accent === color} onClick={() => patch({ accent: color })} />)}
            <label className="swatch-custom">Custom <input type="color" value={selection.accent} onChange={(event) => patch({ accent: event.target.value })} /></label>
          </div>
        </fieldset>
      )}
      <fieldset className="group">
        <legend>Spacing</legend>
        <div className="segments">
          {DENSITIES.map((density) => <label key={density}><input type="radio" name="density" checked={selection.density === density} onChange={() => patch({ density })} /><span>{DENSITY_TEXT[density]}</span></label>)}
        </div>
      </fieldset>
      <fieldset className="group">
        <legend>Contact details to show</legend>
        <div className="checks">
          {CONTACTS.map((field) => (
            <label key={field}>
              <input type="checkbox" checked={selection.contacts.includes(field)} onChange={(event) => patch({ contacts: CONTACTS.filter((item) => (item === field ? event.target.checked : selection.contacts.includes(item))) })} />
              {CONTACT_TEXT[field]}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="group">
        <legend>Headings</legend>
        <div className="fields">
          <div className="field wide"><label htmlFor="title">Title under your name</label><input id="title" placeholder={data.personalInfo.title} value={selection.title} onChange={(event) => patch({ title: event.target.value })} /></div>
          <div className="field"><label htmlFor="exp-title">Experience heading</label><input id="exp-title" value={selection.experiencesSectionTitle} onChange={(event) => patch({ experiencesSectionTitle: event.target.value })} /></div>
          <div className="field"><label htmlFor="proj-title">Projects heading</label><input id="proj-title" value={selection.projectsSectionTitle} onChange={(event) => patch({ projectsSectionTitle: event.target.value })} /></div>
        </div>
      </fieldset>
    </>
  )
}
