import { AllocationResult, Specialty } from '../types/allocation';

export interface SpecialtySeatItem {
  specialtyId: string;
  order: number;
  name: string;
  totalSeats: number;
  filledSeats: number;
  heldSeats: number;
  remainingSeats: number;
}

export interface SeatsSummaryBreakdown {
  totalSeats: number;
  filledSeats: number;
  heldSeats: number;
  remainingSeats: number;
  vacantSpecialties: SpecialtySeatItem[];
  fullSpecialties: SpecialtySeatItem[];
  zeroSeatSpecialties: SpecialtySeatItem[];
}

/**
 * Classifies all specialties into vacant (remaining > 0), full (seats > 0 & remaining === 0),
 * and zero-seat (seats === 0) buckets for the interactive Seats Summary modal.
 */
export const buildSeatsSummaryBreakdown = (
  specialties: Specialty[],
  allocation: AllocationResult
): SeatsSummaryBreakdown => {
  const vacantSpecialties: SpecialtySeatItem[] = [];
  const fullSpecialties: SpecialtySeatItem[] = [];
  const zeroSeatSpecialties: SpecialtySeatItem[] = [];

  for (const spec of specialties) {
    const filledSeats = (allocation.bySpecialtyId[spec.id] ?? []).length;
    const heldSeats = allocation.heldSeatsBySpecialty[spec.id] ?? 0;
    const remainingSeats =
      allocation.remainingSeatsBySpecialty[spec.id] ??
      Math.max(0, spec.seats - filledSeats - heldSeats);

    const item: SpecialtySeatItem = {
      specialtyId: spec.id,
      order: spec.order,
      name: spec.name,
      totalSeats: spec.seats,
      filledSeats,
      heldSeats,
      remainingSeats,
    };

    if (spec.seats <= 0) {
      zeroSeatSpecialties.push(item);
    } else if (remainingSeats > 0) {
      vacantSpecialties.push(item);
    } else {
      fullSpecialties.push(item);
    }
  }

  // Sort vacant specialties by most remaining seats first, then official order
  vacantSpecialties.sort((a, b) => {
    if (b.remainingSeats !== a.remainingSeats) {
      return b.remainingSeats - a.remainingSeats;
    }
    return a.order - b.order;
  });

  fullSpecialties.sort((a, b) => a.order - b.order);
  zeroSeatSpecialties.sort((a, b) => a.order - b.order);

  const remainingSeats = Math.max(
    0,
    allocation.totalSeats - allocation.filledSeats - allocation.heldSeats
  );

  return {
    totalSeats: allocation.totalSeats,
    filledSeats: allocation.filledSeats,
    heldSeats: allocation.heldSeats,
    remainingSeats,
    vacantSpecialties,
    fullSpecialties,
    zeroSeatSpecialties,
  };
};
