/**
 * Writes src/core/reach/brightStars.json: well-known stars beyond the map of nearby stars. See README.md.
 *
 *   node tools/reach/build_bright_stars.mjs <folder of the hoshi-stars package>
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [folder] = process.argv.slice(2);
// Read as text, and never run.
const source = readFileSync(join(folder, 'dist/data/names-named.js'), 'utf8');
const [, table] = source.match(/NAMED_STAR_ROWS = `([^`]+)`/);
const named = new Map(table.split('\n').map((row) => [row.split('|')[0], row.split('|')]));

const round = (value) => Number(Number(value).toFixed(4));
const rows = readFileSync(new URL('bright-stars.psv', import.meta.url), 'utf8')
  .trim()
  .split('\n')
  .slice(1)
  .map((row) => {
    const [id, away] = row.split('|');
    const star = named.get(id);
    if (!star) throw new Error(`No star is called ${id}`);
    const [, , name, , , , ra, dec, magnitude] = star;
    return [name, round(ra), round(dec), Number(away), Number(magnitude)];
  })
  .sort((a, b) => a[3] - b[3]);

const lines = rows.map((row) => `  ${JSON.stringify(row).replaceAll(',', ', ')}`);
writeFileSync(
  new URL('../../src/core/reach/brightStars.json', import.meta.url),
  `[\n${lines.join(',\n')}\n]\n`,
);
console.log(`${rows.length} stars`);
