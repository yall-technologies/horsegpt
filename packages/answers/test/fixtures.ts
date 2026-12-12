import type { Evidence } from '../src/index.ts';

// TEST DATA ONLY. Made-up horses, riders and events. Not real results. Never shown to customers.
export const FIXTURE: Evidence[] = [
  {
    id: 'fx-1',
    source: 'TEST fixture',
    title: 'Test Classic 2025 open 1D results',
    text: 'Test Classic 2025, Open 1D. Winner: Test Horse Alpha ridden by Rider One, time 15.412 seconds. Second: Test Horse Bravo, 15.498. Entries: 212.',
    dataDate: '2025-06-30',
  },
  {
    id: 'fx-2',
    source: 'TEST fixture',
    title: 'Test Horse Alpha lifetime earnings',
    text: 'Test Horse Alpha, foaled 2018, by Test Sire One. Lifetime earnings $48,250 across 31 runs.',
    dataDate: '2025-12-01',
  },
  {
    id: 'fx-3',
    source: 'TEST fixture',
    title: 'Test Futurity 2024 average',
    text: 'Test Futurity 2024 average champion: Test Horse Charlie, ridden by Rider Two, 2-run aggregate 30.901.',
    dataDate: '2024-11-15',
  },
];
