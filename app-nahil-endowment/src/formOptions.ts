export const GRADE_OPTIONS = Array.from(
  { length: 13 },
  (_, index) => `Grade ${index + 1}`,
)

export const OTHER_OPTION = 'Other'

export const TRINITY_HOUSE_GROUPS = [
  {
    label: 'Senior school houses',
    options: ['Garrett', 'Lemuel', 'Oorloff', 'Simithraaratchy'],
  },
  {
    label: 'Central Boarding House',
    options: ['Napier', 'Alison', 'Ryde'],
  },
]

export const TRINITY_HOUSES = TRINITY_HOUSE_GROUPS.flatMap(
  (group) => group.options,
)
