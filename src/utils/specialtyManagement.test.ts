import test from 'node:test';
import assert from 'node:assert/strict';
import { Specialty } from '../types/allocation';
import {
  buildNewSpecialtyRecord,
  normalizeSpecialtyName,
  validateSpecialtyInput,
} from './specialtyManagement';

const SAMPLE_SPECS: Specialty[] = [
  { id: 'spec_1', order: 1, name: 'الطب الباطني', seats: 10, tags: ['MAJOR'] },
  { id: 'spec_2', order: 2, name: 'طب الأطفال', seats: 8, tags: ['MAJOR'] },
];

test('normalizeSpecialtyName strips leading الـ, collapses spaces, and normalizes Arabic letters', () => {
  assert.equal(normalizeSpecialtyName('  طب   الأطفال '), 'طب اطفال');
  assert.equal(normalizeSpecialtyName('طب الاطفال'), 'طب اطفال');
  assert.equal(normalizeSpecialtyName('الباطنية'), normalizeSpecialtyName('باطنيه'));
  assert.equal(normalizeSpecialtyName('العيون'), normalizeSpecialtyName('عيون'));
});

test('validateSpecialtyInput rejects empty, duplicate, and negative/non-integer seats', () => {
  const emptyRes = validateSpecialtyInput({ name: '   ', seats: 2 }, SAMPLE_SPECS);
  assert.equal(emptyRes.valid, false);

  const dupRes = validateSpecialtyInput({ name: 'طب الاطفال', seats: 3 }, SAMPLE_SPECS);
  assert.equal(dupRes.valid, false);

  const negRes = validateSpecialtyInput({ name: 'طب الأسرة', seats: -1 }, SAMPLE_SPECS);
  assert.equal(negRes.valid, false);

  const floatRes = validateSpecialtyInput({ name: 'طب الأسرة', seats: 2.5 }, SAMPLE_SPECS);
  assert.equal(floatRes.valid, false);
});

test('validateSpecialtyInput allows zero seats and allows keeping own name when editing', () => {
  const zeroRes = validateSpecialtyInput({ name: 'طب الأسرة', seats: 0 }, SAMPLE_SPECS);
  assert.deepEqual(zeroRes, { valid: true, name: 'طب الأسرة', seats: 0 });

  const editSelfRes = validateSpecialtyInput(
    { name: 'الطب الباطني', seats: 0 },
    SAMPLE_SPECS,
    'spec_1'
  );
  assert.deepEqual(editSelfRes, { valid: true, name: 'الطب الباطني', seats: 0 });
});

test('buildNewSpecialtyRecord assigns unique ID and next sequential order', () => {
  const created = buildNewSpecialtyRecord('طب الأسرة', 4, SAMPLE_SPECS);
  assert.ok(created.id.startsWith('spec_'));
  assert.equal(created.order, 3);
  assert.equal(created.name, 'طب الأسرة');
  assert.equal(created.seats, 4);
  assert.deepEqual(created.tags, []);
});
