// The fictional cases. A reading is one number from an original record: one place,
// one thing measured, one period. Stories repeat numbers. Only records have readings.
//
// use: what is being used up (water). output: what was produced (cloth).
// at: the step at which something becomes available. replaces: the reading it corrects.
export const riverloom = {
  id: 'riverloom', company: 'Riverloom', placeWord: 'mill', placesWord: 'mills', length: 'two equal 30-day periods',
  places: [{ id: 'east', name: 'East mill', words: 'east' }, { id: 'west', name: 'West mill', words: 'west' }],
  use: { noun: 'water', unit: 'litres', words: 'water' },
  output: { noun: 'cloth', unit: 'metres', one: 'metre', per: 'metre of cloth', words: 'cloth|fabric|textiles?|metres?|meters?' },
  headline: 'Riverloom cut water use by 40% across its factories.',
  steps: [
    { at: 0, name: '08:50', title: 'First draft', news: 'Five stories say 40%. Only the East mill has sent its records.' },
    { at: 1, name: '08:56', title: 'Late update', news: 'The West mill sends its water log: 15,000 litres, then 10,000. It does not say how much cloth it made.' },
    { at: 2, name: '08:59', title: 'Correction', news: 'West corrects its second reading from 10,000 to 13,000 litres. The old file stays online, and more people cite it.' },
    { at: 3, name: 'After', title: 'Outside expert', news: 'A university team confirms how many metres of cloth East made. A reporter says this proves the 40%.' },
  ],
  readings: [
    { id: 'eu1', place: 'east', what: 'use', period: 0, value: 5000, doc: 'eastmeter', at: 0 },
    { id: 'eu2', place: 'east', what: 'use', period: 1, value: 6000, doc: 'eastmeter', at: 0 },
    { id: 'eo1', place: 'east', what: 'output', period: 0, value: 100, doc: 'ledger', at: 0 },
    { id: 'eo2', place: 'east', what: 'output', period: 1, value: 200, doc: 'ledger', at: 0 },
    { id: 'wu1', place: 'west', what: 'use', period: 0, value: 15000, doc: 'westlog', at: 1 },
    { id: 'wu2', place: 'west', what: 'use', period: 1, value: 10000, doc: 'westlog', at: 1 },
    { id: 'wu2b', place: 'west', what: 'use', period: 1, value: 13000, doc: 'westfix', at: 2, replaces: 'wu2' },
  ],
  docs: [
    { id: 'press', kind: 'story', name: 'Press release', words: 'press release', at: 0, text: 'Riverloom cuts water use by 40%. Notes to editors: the figure comes from the East mill pilot and is measured in litres per metre of cloth.' },
    { id: 'weft', kind: 'story', name: 'The Daily Weft', words: 'daily weft', at: 0, text: 'Riverloom has cut water use by 40% across its factories, the company said in a press release.' },
    { id: 'valley', kind: 'story', name: 'Valley News', words: 'valley news', at: 0, text: "Riverloom's mills now use 40% less water, The Daily Weft reports." },
    { id: 'bulletin', kind: 'story', name: 'Industry bulletin', words: 'bulletin', at: 0, text: 'Member news: Riverloom reduced its water use by 40%, according to its press release.' },
    { id: 'letter', kind: 'story', name: 'Green newsletter', words: 'newsletter', at: 0, text: 'Good news for the river! Riverloom factories are using 40% less water, says the industry bulletin.' },
    { id: 'ledger', kind: 'record', name: 'East production ledger', at: 0, text: 'Cloth produced. Period 1: 100 metres. Period 2: 200 metres.' },
    { id: 'eastmeter', kind: 'record', name: 'East water meter', at: 0, text: 'Water used. Period 1: 5,000 litres. Period 2: 6,000 litres.' },
    { id: 'westlog', kind: 'record', name: 'West water log', at: 1, cited: 12, text: 'Water used. Period 1: 15,000 litres. Period 2: 10,000 litres.' },
    { id: 'westfix', kind: 'record', name: 'West corrected log', at: 2, cited: 1, text: 'Correction. Period 2 water is 13,000 litres. This replaces the earlier figure of 10,000.' },
    { id: 'uni', kind: 'check', name: 'University team', at: 3, text: 'We have verified the number of metres of cloth the East mill produced in both periods.', confirms: { place: 'east', what: 'output' } },
  ],
  origins: [{ id: 'pilot', name: 'East mill pilot', words: 'pilot' }],
  asks: ['Did total water go down?', 'Who started the 40% claim?', 'Which mill used more water?', 'Did the university check the water?', 'What are we still missing?'],
  tries: ['Riverloom cut water use by 40% across its factories.', 'East mill used 40% less water.', 'East mill used 40% less water per metre of cloth.', 'Riverloom used 20% less water.', 'Riverloom used 5% less water in total.', 'Each Riverloom mill used less water.', 'Riverloom used less water per metre of cloth.'],
};

// "Beyond this case": the same engine with other words and other numbers.
export const swiftlane = {
  id: 'swiftlane', company: 'Swiftlane', placeWord: 'route', placesWord: 'routes', length: 'two equal four-week periods',
  places: [{ id: 'north', name: 'North route', words: 'north' }, { id: 'south', name: 'South route', words: 'south' }],
  use: { noun: 'CO2', unit: 'kg', made: true, words: 'emissions?|carbon|co2|pollution' },
  output: { noun: 'parcels', unit: 'parcels', one: 'parcel', per: 'parcel', words: 'parcels?|deliveries|packages?', count: true },
  headline: 'Swiftlane cut delivery emissions by 25%.',
  steps: [
    { at: 0, name: '14:00', title: 'First draft', news: 'Three stories say 25%. Only the North route has sent its records.' },
    { at: 1, name: '14:10', title: 'Second route', news: 'The South route sends its full records: emissions and parcels.' },
  ],
  readings: [
    { id: 'nu1', place: 'north', what: 'use', period: 0, value: 900, doc: 'nfuel', at: 0 }, { id: 'nu2', place: 'north', what: 'use', period: 1, value: 900, doc: 'nfuel', at: 0 },
    { id: 'no1', place: 'north', what: 'output', period: 0, value: 300, doc: 'nparcels', at: 0 }, { id: 'no2', place: 'north', what: 'output', period: 1, value: 400, doc: 'nparcels', at: 0 },
    { id: 'su1', place: 'south', what: 'use', period: 0, value: 600, doc: 'slog', at: 1 }, { id: 'su2', place: 'south', what: 'use', period: 1, value: 750, doc: 'slog', at: 1 },
    { id: 'so1', place: 'south', what: 'output', period: 0, value: 200, doc: 'slog', at: 1 }, { id: 'so2', place: 'south', what: 'output', period: 1, value: 300, doc: 'slog', at: 1 },
  ],
  docs: [
    { id: 'blog', kind: 'story', name: 'Company blog', words: 'company blog', at: 0, text: 'Swiftlane cuts delivery emissions by 25%. The figure is per parcel, from the North route trial.' },
    { id: 'city', kind: 'story', name: 'City Post', words: 'city post', at: 0, text: 'Swiftlane has cut its delivery emissions by 25%, the company blog says.' },
    { id: 'trade', kind: 'story', name: 'Trade weekly', words: 'trade weekly', at: 0, text: 'Swiftlane now produces 25% less carbon, according to the City Post.' },
    { id: 'nfuel', kind: 'record', name: 'North fuel log', at: 0, text: 'Emissions. Period 1: 900 kg. Period 2: 900 kg.' },
    { id: 'nparcels', kind: 'record', name: 'North parcel count', at: 0, text: 'Parcels. Period 1: 300. Period 2: 400.' },
    { id: 'slog', kind: 'record', name: 'South route log', at: 1, text: 'Emissions: 600 kg, then 750 kg. Parcels: 200, then 300.' },
  ],
  origins: [{ id: 'trial', name: 'North route trial', words: 'trial' }],
  asks: ['Did total emissions go down?', 'Who started the 25% claim?', 'Which route delivered more parcels?', 'What can we safely print?'],
  tries: ['Swiftlane cut delivery emissions by 25%.', 'North route emissions fell 25%.', 'North route emissions per parcel fell 25%.', 'Swiftlane emissions rose by 10%.', 'Swiftlane emissions per parcel fell 21%.'],
};
export const CASES = { riverloom, swiftlane };
