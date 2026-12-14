// The fields the reader knows. This list is the whole of what it reads.
//
// A line is read only when its whole label is one of the labels below, case aside. Any other label is
// not read, whatever it says: "Included testing", "Previous build", "Testing (est.)".

export type Kind = 'money' | 'date' | 'count' | 'owner'

export interface Field {
  /** What the page calls the field. */
  name: string
  kind: Kind
  /**
   * cost: added into the budget.
   * total: a stated total, compared with the sum of the costs and never added.
   * page date: when the page was written. Not a fact of the plan.
   */
  role?: 'cost' | 'total' | 'page date'
  /** Every label read as this field, the name first. Case is ignored. */
  labels: string[]
}

export const FIELDS: Field[] = [
  { name: 'Design', kind: 'money', role: 'cost', labels: ['Design'] },
  { name: 'Build', kind: 'money', role: 'cost', labels: ['Build', 'Development'] },
  { name: 'Testing', kind: 'money', role: 'cost', labels: ['Testing', 'QA'] },
  { name: 'Training', kind: 'money', role: 'cost', labels: ['Training'] },
  { name: 'Hosting', kind: 'money', role: 'cost', labels: ['Hosting'] },
  { name: 'Total', kind: 'money', role: 'total', labels: ['Total', 'Total budget'] },
  { name: 'Kickoff date', kind: 'date', labels: ['Kickoff date', 'Kick-off date', 'Start date'] },
  { name: 'Go-live', kind: 'date', labels: ['Go-live', 'Go live', 'Go-live date'] },
  { name: 'Clinics', kind: 'count', labels: ['Clinics'] },
  { name: 'Owner', kind: 'owner', labels: ['Owner', 'Project owner'] },
  { name: 'Lead', kind: 'owner', labels: ['Lead', 'Project lead'] },
  { name: 'Signed', kind: 'date', role: 'page date', labels: ['Signed', 'Held', 'Dated'] },
]

/** The field a label names, or undefined when the label is not on the list. */
export const fieldFor = (label: string) => {
  const wanted = label.trim().toLowerCase().replace(/\s+/g, ' ')
  return FIELDS.find((f) => f.labels.some((l) => l.toLowerCase() === wanted))
}
