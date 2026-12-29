/** Parts of the 3D unit that can turn red. */
export type Part = 'capacitor' | 'contactor' | 'line' | 'compressor' | 'fan' | 'coil';

export interface Fault {
  part: Part;
  symptom: string;
  /** Short name for the price list and the labels on the open unit. */
  name: string;
  title: string;
  why: string;
  price: string;
  time: string;
}

export const faults: Fault[] = [
  {
    part: 'capacitor',
    symptom: 'Blows warm air',
    name: 'Run capacitor',
    title: 'It could be the capacitor',
    why: 'The fan indoors still runs. Outside, the unit hums and never starts. This part gives the motors their push, and heat wears it out.',
    price: '$180 to $290',
    time: 'About 45 minutes',
  },
  {
    part: 'contactor',
    symptom: 'Won’t start',
    name: 'Contactor',
    title: 'It could be the contactor',
    why: 'This switch closes when the thermostat asks for cooling. Its contacts burn over the years, and ants like to nest in it.',
    price: '$190 to $340',
    time: 'About 1 hour',
  },
  {
    part: 'line',
    symptom: 'Ice on the pipe',
    name: 'Refrigerant leak',
    title: 'It could be low refrigerant',
    why: 'The large copper pipe should feel cold, not frozen. Ice means too little refrigerant or too little air. Turn cooling off and let it thaw.',
    price: '$320 to $980',
    time: '1 to 3 hours',
  },
  {
    part: 'compressor',
    symptom: 'Trips the breaker',
    name: 'Compressor',
    title: 'It could be the compressor',
    why: 'It draws the most power in the system. If the breaker trips twice, leave it off. We test the wiring first because it costs far less.',
    price: '$240 to $2,900',
    time: '1 to 5 hours',
  },
  {
    part: 'fan',
    symptom: 'Grinding noise',
    name: 'Fan motor',
    title: 'It could be the fan motor',
    why: 'Dust gets into the bearings and they start to grind. Once the fan stops, the compressor overheats soon after.',
    price: '$380 to $620',
    time: '1 to 2 hours',
  },
  {
    part: 'coil',
    symptom: 'Never stops',
    name: 'Coil cleaning',
    title: 'It could be a clogged coil',
    why: 'The coil gives off the heat from your house. Packed with dust it can’t, so the unit runs all day and the rooms stay warm.',
    price: '$150 to $260',
    time: '1 to 2 hours',
  },
];
