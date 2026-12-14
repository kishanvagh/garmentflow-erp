import { describe, expect, it } from 'vitest';
import {
  computeOrderMetrics,
  formatDateDisplay,
  formatDurationHHMM,
  getProgressColorScheme,
  parseDDMMYYYYToISO,
  validateStageSequenceAndDates,
} from '@garment/shared';

describe('Order Workflow & Progress Logic', () => {
  it('formats and parses DD/MM/YYYY dates and HH:MM durations accurately', () => {
    expect(formatDateDisplay('2026-12-11T00:00:00.000Z')).toBe('11/12/2026');
    expect(formatDateDisplay(null)).toBe('—');
    expect(parseDDMMYYYYToISO('11/12/2026')).toBe('2026-12-11');
    expect(parseDDMMYYYYToISO('31/02/2026')).toBeNull();
    expect(formatDurationHHMM(8.5)).toBe('08:30');
    expect(formatDurationHHMM(8.25)).toBe('08:15');
    expect(formatDurationHHMM(45.5)).toBe('45:30');
    expect(formatDurationHHMM(0)).toBe('00:00');
  });
  it('computes progress colors cleanly across thresholds', () => {
    expect(getProgressColorScheme(15).barClass).toContain('red');
    expect(getProgressColorScheme(55).barClass).toContain('orange');
    expect(getProgressColorScheme(85).barClass).toContain('blue');
    expect(getProgressColorScheme(100).barClass).toContain('emerald');
  });

  it('prevents completing later stages before earlier stages or with earlier dates', () => {
    const missingPrev = validateStageSequenceAndDates(
      {
        orderReceivedDate: '2026-11-01',
        machineStartDate: '2026-11-05',
      },
      1,
      true
    );
    expect(missingPrev.valid).toBe(false);

    const partialCloth = validateStageSequenceAndDates(
      {
        orderReceivedDate: '2026-11-01',
        clothReceivedDate: '2026-11-03',
      },
      2,
      false
    );
    expect(partialCloth.valid).toBe(false);

    const invalidChronology = validateStageSequenceAndDates(
      {
        orderReceivedDate: '2026-11-05',
        clothReceivedDate: '2026-11-02',
      },
      1,
      true
    );
    expect(invalidChronology.valid).toBe(false);
  });

  it('marks order Completed at 100% when Final Delivery Date is set', () => {
    const metrics = computeOrderMetrics(
      {
        orderReceivedDate: '2026-11-01',
        clothReceivedDate: '2026-11-03',
        machineStartDate: '2026-11-04',
        machineCompletionDate: '2026-11-06',
        alterCompletionDate: '2026-11-07',
        sentToStitchingDate: '2026-11-08',
        receivedFromStitchingDate: '2026-11-10',
        finalDeliveryDate: '2026-11-12',
      },
      [{ isReceived: true, meters: 200 }]
    );
    expect(metrics.status).toBe('Completed');
    expect(metrics.currentStage).toBe('Completed');
    expect(metrics.progressPercentage).toBe(100);
  });
});
