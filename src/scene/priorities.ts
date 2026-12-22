/** Order of work inside one frame. R3F runs lower numbers first; a positive one replaces its renderer. */
export const FRAME = { simulate: -2, render: 1 } as const;
