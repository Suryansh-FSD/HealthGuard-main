import { describe, expect, it } from 'vitest'
import {
  buildChartData,
  buildVitalSignsCsv,
  filterAndSortVitalSigns,
  formatBloodPressureValue,
  formatDashboardStatValue,
  getLatestDashboardReading,
  type VitalSignRecord,
} from './healthStats'

const NOW = new Date('2026-06-30T12:00:00.000Z')

const SYNTHETIC_READINGS: VitalSignRecord[] = [
  {
    id: 'hr-3',
    user_id: 'user-1',
    type: 'heart_rate',
    value: 78,
    diastolic: null,
    unit: 'bpm',
    timestamp: '2026-06-28T09:00:00.000Z',
    status: 'normal',
    created_at: '2026-06-28T09:00:00.000Z',
  },
  {
    id: 'hr-1',
    user_id: 'user-1',
    type: 'heart_rate',
    value: 72,
    diastolic: null,
    unit: 'bpm',
    timestamp: '2026-05-15T09:00:00.000Z', // older than 30d
    status: 'normal',
    created_at: '2026-05-15T09:00:00.000Z',
  },
  {
    id: 'hr-2',
    user_id: 'user-1',
    type: 'heart_rate',
    value: 84,
    diastolic: null,
    unit: 'bpm',
    timestamp: '2026-06-20T09:00:00.000Z',
    status: 'normal',
    created_at: '2026-06-20T09:00:00.000Z',
  },
  {
    id: 'bp-1',
    user_id: 'user-1',
    type: 'blood_pressure',
    value: 118,
    diastolic: 76,
    unit: 'mmHg',
    timestamp: '2026-06-25T08:00:00.000Z',
    status: 'normal',
    created_at: '2026-06-25T08:00:00.000Z',
  },
  {
    id: 'bp-2',
    user_id: 'user-1',
    type: 'blood_pressure',
    value: 132,
    diastolic: null, // legacy/incomplete reading without diastolic
    unit: 'mmHg',
    timestamp: '2026-06-29T08:00:00.000Z',
    status: 'normal',
    created_at: '2026-06-29T08:00:00.000Z',
  },
  {
    id: 'w-1',
    user_id: 'user-1',
    type: 'weight',
    value: 68.4,
    diastolic: null,
    unit: 'kg',
    timestamp: '2026-06-27T07:30:00.000Z',
    status: 'normal',
    created_at: '2026-06-27T07:30:00.000Z',
  },
  {
    id: 'o2-1',
    user_id: 'user-1',
    type: 'oxygen_saturation',
    value: 98,
    diastolic: null,
    unit: '%',
    timestamp: '2026-06-29T10:00:00.000Z',
    status: 'normal',
    created_at: '2026-06-29T10:00:00.000Z',
  },
]

describe('filterAndSortVitalSigns', () => {
  it('filters by stat type and 30d timeframe and sorts chronologically ascending by default', () => {
    const result = filterAndSortVitalSigns(SYNTHETIC_READINGS, 'heart-rate', {
      timeframe: '30d',
      order: 'asc',
      now: NOW,
    })

    expect(result.map((r) => r.id)).toEqual(['hr-2', 'hr-3'])
    expect(result.map((r) => r.value)).toEqual([84, 78])
  })

  it('respects 7d and all timeframe filters and descending order', () => {
    const last7d = filterAndSortVitalSigns(SYNTHETIC_READINGS, 'heart-rate', {
      timeframe: '7d',
      order: 'asc',
      now: NOW,
    })
    expect(last7d.map((r) => r.id)).toEqual(['hr-3'])

    const allDesc = filterAndSortVitalSigns(SYNTHETIC_READINGS, 'heart-rate', {
      timeframe: 'all',
      order: 'desc',
      now: NOW,
    })
    expect(allDesc.map((r) => r.id)).toEqual(['hr-3', 'hr-2', 'hr-1'])
  })

  it('ignores readings with invalid timestamps', () => {
    const withInvalid: VitalSignRecord[] = [
      ...SYNTHETIC_READINGS,
      {
        id: 'hr-bad',
        user_id: 'user-1',
        type: 'heart_rate',
        value: 90,
        diastolic: null,
        unit: 'bpm',
        timestamp: 'not-a-date',
        status: 'normal',
        created_at: '2026-06-29T00:00:00.000Z',
      },
    ]

    const result = filterAndSortVitalSigns(withInvalid, 'heart-rate', {
      timeframe: 'all',
      now: NOW,
    })
    expect(result.find((r) => r.id === 'hr-bad')).toBeUndefined()
  })
})

describe('buildChartData and buildVitalSignsCsv parity', () => {
  it('produces matching chart points and CSV rows for heart rate', () => {
    const filtered = filterAndSortVitalSigns(SYNTHETIC_READINGS, 'heart-rate', {
      timeframe: '30d',
      order: 'asc',
      now: NOW,
    })
    const chart = buildChartData(filtered)
    const csv = buildVitalSignsCsv(filtered, 'heart-rate')

    expect(chart).toEqual([
      {
        id: 'hr-2',
        date: 'Jun 20',
        timestamp: '2026-06-20T09:00:00.000Z',
        value: 84,
        diastolic: null,
        unit: 'bpm',
        status: 'normal',
      },
      {
        id: 'hr-3',
        date: 'Jun 28',
        timestamp: '2026-06-28T09:00:00.000Z',
        value: 78,
        diastolic: null,
        unit: 'bpm',
        status: 'normal',
      },
    ])

    expect(csv).toBe(
      [
        'Date,Timestamp,Value,Unit,Status',
        'Jun 20,2026-06-20T09:00:00.000Z,84,bpm,normal',
        'Jun 28,2026-06-28T09:00:00.000Z,78,bpm,normal',
      ].join('\n')
    )
  })

  it('handles diastolic: null cleanly in both chart data and CSV export', () => {
    const filtered = filterAndSortVitalSigns(SYNTHETIC_READINGS, 'blood-pressure', {
      timeframe: '30d',
      order: 'asc',
      now: NOW,
    })
    const chart = buildChartData(filtered)
    const csv = buildVitalSignsCsv(filtered, 'blood-pressure')

    expect(chart.map((p) => ({ value: p.value, diastolic: p.diastolic }))).toEqual([
      { value: 118, diastolic: 76 },
      { value: 132, diastolic: null },
    ])

    expect(csv).toBe(
      [
        'Date,Timestamp,Systolic,Diastolic,Unit,Status',
        'Jun 25,2026-06-25T08:00:00.000Z,118,76,mmHg,normal',
        'Jun 29,2026-06-29T08:00:00.000Z,132,,mmHg,normal',
      ].join('\n')
    )
    expect(csv).not.toContain('null')
    expect(csv).not.toContain('undefined')
  })

  it('returns an empty CSV string when there are no matching readings', () => {
    expect(buildVitalSignsCsv([], 'weight')).toBe('')
  })
})

describe('formatting and latest reading helpers', () => {
  it('picks the latest reading regardless of input array order', () => {
    const latest = getLatestDashboardReading(SYNTHETIC_READINGS, 'heart-rate')
    expect(latest?.id).toBe('hr-3')
    expect(latest?.value).toBe(78)
  })

  it('formats blood pressure with null diastolic using an em dash', () => {
    expect(formatBloodPressureValue(120, 80)).toBe('120/80')
    expect(formatBloodPressureValue(132, null)).toBe('132/—')
    expect(formatDashboardStatValue('blood-pressure', { value: 132, diastolic: null })).toBe('132/—')
    expect(formatDashboardStatValue('weight', { value: 68.4, diastolic: null })).toBe('68.4')
  })
})
