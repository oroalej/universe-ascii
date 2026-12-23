/** What a body is known for, told in a few words. Shown in folded chapters of its card. */
export interface BodyNotes {
  /** Who saw it first, and when. For spacecraft this follows from the launch. */
  found?: string;
  /** Where the name comes from. */
  named?: string;
  /** What people sent there: the craft, and what it did when. Flybys in `flybys.ts` come on top. */
  visits?: readonly (readonly [craft: string, what: string])[];
  stories: readonly (readonly [title: string, text: string])[];
  /** The articles in the English Wikipedia that all this comes from. */
  pages: readonly string[];
  /** Other places it comes from. */
  others?: readonly string[];
}
