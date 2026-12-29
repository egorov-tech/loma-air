/** Parts of the drawing that can be marked as the cause. */
export type Part = 'capacitor' | 'control' | 'coil' | 'drain' | 'fan' | 'condenser';

export interface Fault {
  id: string;
  symptom: string;
  part: Part;
  cause: string;
  why: string;
  observation: string;
  price: string;
  time: string;
}

export const faults: Fault[] = [
  {
    id: 'warm-air',
    symptom: 'Blows warm air',
    part: 'capacitor',
    cause: 'Failed run capacitor',
    why: 'The indoor fan still runs, but the outdoor unit hums and never starts. A weak capacitor can keep the outdoor motor from starting.',
    observation: 'Can you hear a hum outside when the indoor fan runs?',
    price: '$180 to $290',
    time: 'About 45 minutes',
  },
  {
    id: 'wont-start',
    symptom: 'Won’t start',
    part: 'control',
    cause: 'Thermostat or control wiring',
    why: 'The thermostat has lost power or its signal is not reaching the equipment.',
    observation: 'Is the thermostat display blank or showing an error code?',
    price: '$140 to $320',
    time: '1 to 2 hours',
  },
  {
    id: 'ice',
    symptom: 'Ice on the pipe',
    part: 'coil',
    cause: 'Frozen indoor coil',
    why: 'A clogged filter or low refrigerant makes the coil too cold, and moisture freezes on it.',
    observation: 'When did you first notice ice or weaker airflow?',
    price: '$160 to $650',
    time: '1 to 3 hours',
  },
  {
    id: 'water',
    symptom: 'Water indoors',
    part: 'drain',
    cause: 'Clogged drain line',
    why: 'Dust and algae block the line, the pan fills up and water runs over the edge.',
    observation: 'Where did you first see water?',
    price: '$120 to $210',
    time: 'About 1 hour',
  },
  {
    id: 'noise',
    symptom: 'Grinding noise',
    part: 'fan',
    cause: 'Worn outdoor fan motor',
    why: 'Dust gets into the bearings. Once the motor stops, the compressor overheats soon after.',
    observation: 'Does the noise start when the outdoor fan comes on?',
    price: '$380 to $620',
    time: '1 to 2 hours',
  },
  {
    id: 'never-cools',
    symptom: 'Runs constantly',
    part: 'condenser',
    cause: 'Outdoor coil packed with dust',
    why: 'The unit cannot release heat through a dirty coil. After a dust storm this is the first place we look.',
    observation: 'Did cooling slow down after a dust storm?',
    price: '$150 to $260',
    time: '1 to 2 hours',
  },
];
