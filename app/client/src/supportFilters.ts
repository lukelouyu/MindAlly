/*
 * Find Support filters (deck slides 10–11): who you are, where, cost and your school.
 * Kept on the client because the directory is small (a dozen entries) and filtering
 * instantly as you tap feels better than a round trip to the server.
 */
import type { Cost, SupportService, SupportType } from '../../server/src/protocol.ts';

/** The four Find Support filters. */
export type FilterKey = 'status' | 'area' | 'cost' | 'inst';
/** The chosen value of each filter. */
export type Filters = Record<FilterKey, string>;

/** Filter value meaning "no filter". */
export const ANY = 'any';
/** All filters cleared. */
export const NO_FILTERS: Filters = { status: ANY, area: ANY, cost: ANY, inst: ANY };

/**
 * `chip` is the short name on the filter bar; `label` is the question in its bottom sheet.
 * Each option is [value, text in the sheet, optional shorter text for the chip].
 * The first option of every group is "any", which means the filter is off.
 */
export const FILTER_GROUPS: { key: FilterKey; chip: string; label: string; options: [string, string, string?][] }[] = [
  {
    key: 'status',
    chip: 'Profile',
    label: 'I am a…',
    options: [[ANY, 'Anyone'], ['sec', 'Secondary'], ['jc', 'JC / MI'], ['poly', 'Poly / ITE'], ['uni', 'University'], ['work', 'Working adult', 'Adult']],
  },
  {
    key: 'area',
    chip: 'Location',
    label: 'Where would suit you?',
    options: [[ANY, 'Anywhere'], ['central', 'Central'], ['west', 'West'], ['island', 'Islandwide'], ['online', 'Online / phone', 'Online']],
  },
  {
    key: 'cost',
    chip: 'Cost',
    label: 'Cost',
    options: [[ANY, 'Any cost'], ['free', 'Free only', 'Free'], ['paid', 'Paid or subsidised', 'Paid']],
  },
  {
    key: 'inst',
    chip: 'School',
    label: 'My school',
    options: [[ANY, 'Any school'], ['NUS', 'NUS'], ['NTU', 'NTU'], ['school', 'Another school', 'Other school']],
  },
];

/** Service types. Each card shows a small dot in its type's colour (CSS classes t-urgent etc.). */
export const TYPE_LABEL: Record<SupportType, string> = {
  urgent: 'Urgent help',
  pro: 'Healthcare professional',
  peer: 'Student supporters',
  circle: 'Support circle',
  self: 'Online self-help',
};

/** Display text for each cost band. */
export const COST_LABEL: Record<Cost, string> = {
  free: 'Free',
  paid: 'Paid, subsidies available',
  ask: 'Cost: check with provider',
};

/** True when a service fits every chosen filter. "Any" matches everything. */
export function fitsFilters(s: SupportService, f: Filters): boolean {
  return (
    (f.status === ANY || s.status.includes(f.status as SupportService['status'][number])) &&
    (f.area === ANY || s.area.includes(f.area as SupportService['area'][number])) &&
    (f.cost === ANY || s.cost === f.cost) &&
    // Services open to everyone (inst = null) still show when a school is picked.
    (f.inst === ANY || s.inst === null || s.inst === f.inst)
  );
}
