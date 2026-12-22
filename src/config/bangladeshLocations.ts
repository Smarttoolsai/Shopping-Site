export interface DivisionData {
  name: string;
  districts: string[];
}

export const BANGLADESH_DIVISIONS: DivisionData[] = [
  {
    name: 'Dhaka',
    districts: [
      'Dhaka',
      'Gazipur',
      'Narayanganj',
      'Tangail',
      'Manikganj',
      'Munshiganj',
      'Narsingdi',
      'Faridpur',
      'Gopalganj',
      'Kishoreganj',
      'Madaripur',
      'Rajbari',
      'Shariatpur',
    ],
  },
  {
    name: 'Chattogram',
    districts: [
      'Chattogram',
      'Cox\'s Bazar',
      'Cumilla',
      'Brahmanbaria',
      'Chandpur',
      'Feni',
      'Lakshmipur',
      'Noakhali',
      'Bandarban',
      'Khagrachhari',
      'Rangamati',
    ],
  },
  {
    name: 'Rajshahi',
    districts: [
      'Rajshahi',
      'Bogura',
      'Pabna',
      'Naogaon',
      'Natore',
      'Joypurhat',
      'Chapainawabganj',
      'Sirajganj',
    ],
  },
  {
    name: 'Khulna',
    districts: [
      'Khulna',
      'Jashore',
      'Kushtia',
      'Satkhira',
      'Bagerhat',
      'Chuadanga',
      'Jhenaidah',
      'Magura',
      'Meherpur',
      'Narail',
    ],
  },
  {
    name: 'Sylhet',
    districts: ['Sylhet', 'Moulvibazar', 'Habiganj', 'Sunamganj'],
  },
  {
    name: 'Barishal',
    districts: ['Barishal', 'Bhola', 'Jhalokati', 'Patuakhali', 'Pirojpur', 'Barguna'],
  },
  {
    name: 'Rangpur',
    districts: [
      'Rangpur',
      'Dinajpur',
      'Gaibandha',
      'Kurigram',
      'Lalmonirhat',
      'Nilphamari',
      'Panchagarh',
      'Thakurgaon',
    ],
  },
  {
    name: 'Mymensingh',
    districts: ['Mymensingh', 'Jamalpur', 'Netrokona', 'Sherpur'],
  },
];

export function isInsideDhaka(division: string, district: string): boolean {
  return (
    division.trim().toLowerCase() === 'dhaka' &&
    district.trim().toLowerCase() === 'dhaka'
  );
}
