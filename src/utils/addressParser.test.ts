import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBangladeshPlaceAddress } from './addressParser';

test('parseBangladeshPlaceAddress maps Dhaka urban address components correctly', () => {
  const result = parseBangladeshPlaceAddress({
    displayName: 'Mirpur 10 Circle',
    formattedAddress: 'House 12, Road 4, Mirpur 10, Dhaka 1216, Bangladesh',
    addressComponents: [
      { longText: '12', types: ['street_number'] },
      { longText: 'Road 4', types: ['route'] },
      { longText: 'Mirpur 10', types: ['sublocality_level_2'] },
      { longText: 'Mirpur', types: ['sublocality_level_1'] },
      { longText: 'Dhaka', types: ['locality'] },
      { longText: 'Dhaka District', types: ['administrative_area_level_2'] },
      { longText: 'Dhaka Division', types: ['administrative_area_level_1'] },
    ],
  });

  assert.equal(result.division, 'Dhaka');
  assert.equal(result.district, 'Dhaka');
  assert.equal(result.upazila, 'Mirpur');
  assert.equal(result.areaVillage, 'Mirpur 10');
  assert.ok(result.fullAddress.includes('Mirpur 10'));
  assert.ok(!result.fullAddress.endsWith('Bangladesh'));
});

test('parseBangladeshPlaceAddress normalizes legacy English spellings (Chittagong/Comilla/Jessore/Bogra)', () => {
  const ctg = parseBangladeshPlaceAddress({
    formattedAddress: 'Agrabad, Chittagong, Bangladesh',
    addressComponents: [
      { longText: 'Agrabad', types: ['neighborhood'] },
      { longText: 'Double Mooring', types: ['administrative_area_level_3'] },
      { longText: 'Chittagong District', types: ['administrative_area_level_2'] },
      { longText: 'Chittagong Division', types: ['administrative_area_level_1'] },
    ],
  });
  assert.equal(ctg.division, 'Chattogram');
  assert.equal(ctg.district, 'Chattogram');
  assert.equal(ctg.upazila, 'Double Mooring');
  assert.equal(ctg.areaVillage, 'Agrabad');

  const cum = parseBangladeshPlaceAddress({
    formattedAddress: 'Kandirpar, Comilla, Bangladesh',
    addressComponents: [
      { longText: 'Comilla', types: ['locality'] },
      { longText: 'Chittagong Division', types: ['administrative_area_level_1'] },
    ],
  });
  assert.equal(cum.division, 'Chattogram');
  assert.equal(cum.district, 'Cumilla');

  const bog = parseBangladeshPlaceAddress({
    formattedAddress: 'Satmatha, Bogra, Bangladesh',
    addressComponents: [
      { longText: 'Bogra', types: ['administrative_area_level_2'] },
      { longText: 'Rajshahi Division', types: ['administrative_area_level_1'] },
    ],
  });
  assert.equal(bog.division, 'Rajshahi');
  assert.equal(bog.district, 'Bogura');
});

test('parseBangladeshPlaceAddress handles rural/Bangla names and captures landmark without overflow', () => {
  const result = parseBangladeshPlaceAddress({
    displayName: 'বড় বাজার জামে মসজিদ',
    formattedAddress: 'Savar, Dhaka 1340, Bangladesh',
    addressComponents: [
      { longText: 'Savar', types: ['administrative_area_level_3'] },
      { longText: 'ঢাকা', types: ['administrative_area_level_2'] },
      { longText: 'ঢাকা', types: ['administrative_area_level_1'] },
    ],
  });

  assert.equal(result.division, 'Dhaka');
  assert.equal(result.district, 'Dhaka');
  assert.equal(result.upazila, 'Savar');
  assert.equal(result.landmark, 'বড় বাজার জামে মসজিদ');
  assert.ok(result.fullAddress.length <= 280);
});

test('parseBangladeshPlaceAddress falls back safely when components are empty', () => {
  const result = parseBangladeshPlaceAddress({
    formattedAddress: 'Some Village Road, Sylhet, Bangladesh',
    fallbackDivision: 'Dhaka',
    fallbackDistrict: 'Dhaka',
  });
  assert.equal(result.division, 'Sylhet');
  assert.equal(result.district, 'Sylhet');
  assert.equal(result.fullAddress, 'Some Village Road, Sylhet');
});
