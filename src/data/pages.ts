/** One entry is one page. A new city needs a new entry, not a new layout. */
export interface CityPage {
  slug: string;
  city: string;
  state: string;
  title: string;
  description: string;
  heading: string;
  intro: string;
  visitFee: string;
  localTitle: string;
  localText: string[];
  areas: { name: string; zips: string[] }[];
}

export const pages: CityPage[] = [
  {
    slug: 'tucson-az',
    city: 'Tucson',
    state: 'AZ',
    title: 'AC Repair in Tucson, AZ | Loma Air',
    description:
      'AC repair in Tucson with a written price before any work starts. $89 visit, credited toward the repair. Open every day, 6 am to 9 pm.',
    heading: 'AC repair in Tucson, with the price in writing first',
    intro: 'A technician finds the fault, shows it to you and writes down the price. You decide before any work starts.',
    visitFee: '$89',
    localTitle: 'What Tucson does to an air conditioner',
    localText: [
      'Afternoons above 100°F keep the outdoor unit running for hours without a break. Capacitors and fan motors wear out first, so our trucks carry the common sizes.',
      'Monsoon season adds dust and power surges. One storm can pack the outdoor coil and trip the breaker on the same evening.',
      'Many homes here have the equipment on the roof. Tell us when you book, and the technician will bring the right ladder.',
    ],
    areas: [
      { name: 'Downtown and Sam Hughes', zips: ['85701', '85716', '85719'] },
      { name: 'Midtown and East Side', zips: ['85710', '85711', '85712', '85715'] },
      { name: 'Catalina Foothills', zips: ['85718', '85750'] },
      { name: 'Oro Valley and Casas Adobes', zips: ['85704', '85737', '85755'] },
      { name: 'Marana', zips: ['85741', '85742', '85743'] },
      { name: 'South and Southeast', zips: ['85706', '85713', '85730', '85747', '85748'] },
    ],
  },
];
