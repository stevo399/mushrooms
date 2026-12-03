// Changelog shown in the game. Newest version first. The first entry is the current version.
// When you publish an update: add a new version at the top, and set "version" in package.json to match.
const CHANGELOG = [
  {
    version: '0.11', date: 'December 2, 2026', entries: [
      'The next mushroom to die on the Overview now skips deaths that your workers prevent. On a farm with a worker that waters, mushrooms there are not listed for thirst. On a farm with a worker that harvests, they are not listed for old age.',
    ],
  },
  {
    version: '0.10', date: 'December 1, 2026', entries: [
      'Production on the Overview now tells you the next mushroom to die on this planet, how long it has, and whether it dies from thirst or old age.',
      'A button next to it, such as "Take me to Farm 3, plot D1", takes you to the farm grid with focus on that mushroom.',
    ],
  },
  {
    version: '0.9', date: 'December 1, 2026', entries: [
      'Mushrooms no longer lose quality before they die. Once a mushroom is Exceptional, it stays Exceptional until it dies of old age.',
      'An Exceptional mushroom now makes spores at the Exceptional rate for its whole life, so mushrooms you leave growing make more spores.',
    ],
  },
  {
    version: '0.8', date: 'December 1, 2026', entries: [
      'New Overview screen. Press O, or use the Overview button. It has headings for Needs attention, Planet inventory, Production, Worker overview, Farms and Prices, and it updates while you read it.',
      'Production on the Overview tells you when workers will next harvest each quality, and which qualities they will not harvest with their current settings.',
      'I says your spores. Shift+I opens the Exchange. Shift+O opens Workers.',
      'Shift+C, Shift+F, Shift+S and Shift+E harvest every Common, Fine, Superior or Exceptional mushroom on the farm, and say how many.',
      'A Skip to grid button and a Keyboard commands button are at the top of the page. Question mark also opens the keyboard commands.',
      'The line above the buttons now shows only the planet and farm. The other numbers moved to the Overview.',
      'If the same message comes twice in a row, your screen reader now says it again.',
      'Workers harvest a mushroom that has gone past Exceptional, so a missed harvest does not become a dead mushroom.',
      'Workers share the watering plan and water the most urgent mushroom first, so busy farms no longer lose mushrooms to thirst or old age.',
      'Fixed: after an update, the browser could run an old copy of the game.',
    ],
  },
  {
    version: '0.7', date: 'November 30, 2026', entries: [
      'First version on the web.',
      'Hungry workers harvest their own food, and automatic selling keeps 30 minutes of food for them.',
      'A watering mushroom plot keeps the price it first cost when you replant it.',
      'Standard farms allow 20 seconds without water. New workers start with 8 minutes of fuel and harvesting on.',
      'Meals give fuel and XP by quality. Each worker costs 33% more than the one before.',
    ],
  },
];
if (typeof module !== 'undefined') module.exports = CHANGELOG;
