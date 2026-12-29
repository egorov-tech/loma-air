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
    title: 'AC Repair in Tucson, AZ | Loma Air Demo',
    description:
      'Explore a Tucson AC repair demo. See inside a 3D air conditioner, compare sample repair prices, check a ZIP code and preview a service request.',
    heading: 'AC repair in Tucson, AZ',
    intro: 'Get a written price before work begins. Your {fee} diagnostic visit counts toward the repair.',
    visitFee: '$89',
    localTitle: 'What Tucson does to an air conditioner',
    localText: [
      'Afternoons above 100°F keep the outdoor unit running for hours without a break. We check the outdoor fan and starting components during the visit.',
      'After a monsoon dust storm, tell us if the house takes longer to cool. We’ll check for debris on the outdoor coil.',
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
