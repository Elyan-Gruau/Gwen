import { UnitCard, type RangeType, type UnitsRangeType } from 'gwen-common';

const aUnit = (range: UnitsRangeType) =>
  new UnitCard({ id: 'unit', name: 'Unit', description: '', imageUrl: '', strength: 5, range });

const ROWS: RangeType[] = ['MELEE', 'RANGED', 'SIEGE'];

describe('UnitCard', () => {
  it.each<[UnitsRangeType, RangeType[]]>([
    ['MELEE', ['MELEE']],
    ['RANGED', ['RANGED']],
    ['SIEGE', ['SIEGE']],
    ['AGILE', ['MELEE', 'RANGED']],
  ])('should place a %s unit on %p', (range, expectedRows) => {
    expect(ROWS.filter((row) => aUnit(range).canBePlacedOn(row))).toEqual(expectedRows);
  });
});
