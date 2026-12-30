/** Plain, grammatical count copy for the English experience UI. */
export function countLabel(count: number, singular: string, plural = singular + 's'): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
