import test from 'node:test';
import assert from 'node:assert/strict';
import { AllocationResult, Specialty } from '../types/allocation';
import { buildSeatsSummaryBreakdown } from './seatsSummary';

const makeSpec = (id: string, order: number, name: string, seats: number): Specialty => ({
  id,
  order,
  name,
  seats,
  tags: [],
});

test('buildSeatsSummaryBreakdown partitions vacant, full, and zero-seat specialties accurately', () => {
  const specialties = [
    makeSpec('s1', 1, 'الباطنية', 10),
    makeSpec('s2', 2, 'الجلدية', 2),
    makeSpec('s3', 3, 'الأطفال', 8),
    makeSpec('s4', 4, 'الطب النووي', 0),
    makeSpec('s5', 5, 'الأشعة', 3),
  ];

  const allocation: AllocationResult = {
    byDoctorId: {},
    bySpecialtyId: {
      s1: ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'd9'], // 1 remaining
      s2: ['d10', 'd11'], // full
      s3: ['d12', 'd13', 'd14', 'd15'], // 4 remaining
      s4: [], // zero-seat
      s5: ['d16', 'd17'], // 1 held by tie -> 0 remaining
    },
    waitlistDoctorIds: [],
    tiePendingDoctorIds: [],
    conflicts: [],
    remainingSeatsBySpecialty: {
      s1: 1,
      s2: 0,
      s3: 4,
      s4: 0,
      s5: 0,
    },
    heldSeatsBySpecialty: {
      s1: 0,
      s2: 0,
      s3: 0,
      s4: 0,
      s5: 1,
    },
    totalSeats: 23,
    filledSeats: 17,
    heldSeats: 1,
  };

  const summary = buildSeatsSummaryBreakdown(specialties, allocation);

  assert.equal(summary.totalSeats, 23);
  assert.equal(summary.filledSeats, 17);
  assert.equal(summary.heldSeats, 1);
  assert.equal(summary.remainingSeats, 5);

  // Vacant sorted by remainingSeats descending (s3 has 4, s1 has 1)
  assert.deepEqual(
    summary.vacantSpecialties.map((s) => ({
      id: s.specialtyId,
      remaining: s.remainingSeats,
      total: s.totalSeats,
    })),
    [
      { id: 's3', remaining: 4, total: 8 },
      { id: 's1', remaining: 1, total: 10 },
    ]
  );

  // Full specialties (s2 and tie-held s5)
  assert.deepEqual(
    summary.fullSpecialties.map((s) => s.specialtyId),
    ['s2', 's5']
  );
  assert.equal(summary.fullSpecialties[1].heldSeats, 1);

  // Zero-seat specialty
  assert.deepEqual(
    summary.zeroSeatSpecialties.map((s) => s.specialtyId),
    ['s4']
  );
});
