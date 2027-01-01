// Headlines with the meaning a careful reader would give them. Written by hand
// before either reader was run on them. [case, headline, [measure, place, way, percent]...]
export const SET = [
  ['r', 'Riverloom slashes water use by 40%', ['use', 'all', 'down', 40]],
  ['r', '40% less water: how Riverloom did it', ['use', 'all', 'down', 40]],
  ['r', 'Every metre of cloth at East mill now takes 40% less water', ['rate', 'east', 'down', 40]],
  ['r', 'East mill gets 40% more water-efficient', ['rate', 'east', 'down', 40]],
  ['r', 'East mill doubled its cloth output', ['output', 'east', 'up', 100]],
  ['r', "West mill's water bill of litres shrinks by a third", ['use', 'west', 'down', 33]],
  ['r', 'Riverloom used about 5% less water overall', ['use', 'all', 'down', 5]],
  ['r', 'Water use at both Riverloom mills is down 5 per cent', ['use', 'all', 'down', 5]],
  ['r', 'East mill used 40% less water per metre, but 20% more in total', ['rate', 'east', 'down', 40], ['use', 'east', 'up', 20]],
  ['r', 'East mill water use up 20% while West falls 13%', ['use', 'east', 'up', 20], ['use', 'west', 'down', 13]],
  ['r', "Riverloom's water footprint shrinks", ['use', 'all', 'down', null]],
  ['r', 'Riverloom is drinking less', ['use', 'all', 'down', null]],
  ['r', 'East mill made twice as much cloth', ['output', 'east', 'up', 100]],
  ['r', 'Less water for more cloth at East mill', ['rate', 'east', 'down', null]],
  ['r', "No drop in East mill's total water use", ['use', 'east', 'down', null, 'not']],
  ['r', "Riverloom's 40% water saving is real", ['use', 'all', 'down', 40]],
  ['r', 'Litres per metre fell 40% at the East mill', ['rate', 'east', 'down', 40]],
  ['r', 'Riverloom has not cut its water use by 40%', ['use', 'all', 'down', 40, 'not']],
  ['s', 'Swiftlane emissions tumble 25%', ['use', 'all', 'down', 25]],
  ['s', 'Each Swiftlane parcel now causes 21% less carbon', ['rate', 'all', 'down', 21]],
  ['s', 'South route emissions climb by a quarter', ['use', 'south', 'up', 25]],
  ['s', 'Swiftlane delivered 40% more parcels', ['output', 'all', 'up', 40]],
  ['s', 'North route pollution is unchanged', ['use', 'north', 'same', null]],
  ['s', 'Swiftlane cuts carbon per parcel, yet total emissions rise 10%', ['rate', 'all', 'down', null], ['use', 'all', 'up', 10]],
];
export const same = (got, want) => got.length === want.length && want.every(([m, p, w, pc, not]) => got.some(g => g.measure === m && g.place === p && g.way === w && (pc === null ? g.percent === null : Math.abs(g.percent - pc) < 0.5) && !!g.not === (not === 'not')));
// A second set, written after the word rules were last changed, so that it tests
// them on headlines they were not built around.
export const FRESH = [
  ['r', 'Riverloom trims water by a twentieth', ['use', 'all', 'down', 5]],
  ['r', 'Mills at Riverloom get through 5% less water than before', ['use', 'all', 'down', 5]],
  ['r', 'Water needed per metre falls two fifths at East', ['rate', 'east', 'down', 40]],
  ['r', 'East mill thirstier than ever: water up a fifth', ['use', 'east', 'up', 20]],
  ['r', 'West mill reins in its water by 13%', ['use', 'west', 'down', 13]],
  ['r', "Riverloom's water use barely moved, down just 5%", ['use', 'all', 'down', 5]],
  ['r', 'Cloth output at the East mill rose 100%', ['output', 'east', 'up', 100]],
  ['r', "It takes 40% less water to make a metre of East mill's cloth", ['rate', 'east', 'down', 40]],
  ['r', 'Total water use at East did not fall', ['use', 'east', 'down', null, 'not']],
  ['r', 'Riverloom used 1,000 fewer litres of water', ['use', 'all', 'down', null]],
  ['s', 'Swiftlane vans emit 10% more carbon', ['use', 'all', 'up', 10]],
  ['s', 'Carbon cost of a Swiftlane parcel drops 21%', ['rate', 'all', 'down', 21]],
  ['s', 'North route handled a third more parcels', ['output', 'north', 'up', 33]],
  ['s', 'Swiftlane emissions flat on North route, up 25% on South route', ['use', 'north', 'same', null], ['use', 'south', 'up', 25]],
  ['s', 'Parcels up 40%, emissions up 10% at Swiftlane', ['output', 'all', 'up', 40], ['use', 'all', 'up', 10]],
  ['s', 'South route emits 17% less for each parcel', ['rate', 'south', 'down', 17]],
];
