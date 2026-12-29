/** Parts of the drawing that can be marked as the cause. */
export type Part = 'capacitor' | 'control' | 'coil' | 'drain' | 'fan' | 'condenser';

export interface Fault {
  id: string;
  symptom: string;
  part: Part;
  cause: string;
  why: string;
  checkFirst: string;
  price: string;
  time: string;
}

export const faults: Fault[] = [
  {
    id: 'warm-air',
    symptom: 'It blows warm air',
    part: 'capacitor',
    cause: 'Failed run capacitor',
    why: 'The indoor fan still runs, but the outdoor unit hums and never starts. Heat wears this part out, so it often fails in June.',
    checkFirst: 'Look at the outdoor unit. If its fan is not spinning, switch the system off and call us.',
    price: '$180 to $290',
    time: 'About 45 minutes',
  },
  {
    id: 'wont-start',
    symptom: 'It won’t turn on',
    part: 'control',
    cause: 'Thermostat or control wiring',
    why: 'The thermostat has lost power or its signal is not reaching the equipment.',
    checkFirst: 'Replace the thermostat batteries and reset a tripped breaker once. If it trips again, leave it off.',
    price: '$140 to $320',
    time: '1 to 2 hours',
  },
  {
    id: 'ice',
    symptom: 'There is ice on the pipe',
    part: 'coil',
    cause: 'Frozen indoor coil',
    why: 'A clogged filter or low refrigerant makes the coil too cold, and moisture freezes on it.',
    checkFirst: 'Turn cooling off, set the fan to On and check the filter. The ice needs a few hours to melt.',
    price: '$160 to $650',
    time: '1 to 3 hours',
  },
  {
    id: 'water',
    symptom: 'Water by the indoor unit',
    part: 'drain',
    cause: 'Clogged drain line',
    why: 'Dust and algae block the line, the pan fills up and water runs over the edge.',
    checkFirst: 'Turn the system off so the pan stops filling, and move anything stored under it.',
    price: '$120 to $210',
    time: 'About 1 hour',
  },
  {
    id: 'noise',
    symptom: 'It grinds or squeals',
    part: 'fan',
    cause: 'Worn outdoor fan motor',
    why: 'Dust gets into the bearings. Once the motor stops, the compressor overheats soon after.',
    checkFirst: 'Turn the system off now. Running it with a failing motor can turn a small repair into a large one.',
    price: '$380 to $620',
    time: '1 to 2 hours',
  },
  {
    id: 'never-cools',
    symptom: 'It runs all day and stays hot',
    part: 'condenser',
    cause: 'Outdoor coil packed with dust',
    why: 'The unit cannot release heat through a dirty coil. After a dust storm this is the first place we look.',
    checkFirst: 'Clear leaves and boxes at least two feet away from the outdoor unit.',
    price: '$150 to $260',
    time: '1 to 2 hours',
  },
];
