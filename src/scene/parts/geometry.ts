import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Float32BufferAttribute } from 'three';

/** Numbers for all points in a row, and how many of them belong to one point. */
type Attribute = readonly [values: number[] | Float32Array, size: number];

/** A shape that stays as it is. `index` lists the corners of its triangles or the ends of its lines. */
export function geometryOf(
  attributes: Readonly<Record<string, Attribute>>,
  index?: number[],
): BufferGeometry {
  const geometry = new BufferGeometry();
  for (const [name, [values, size]] of Object.entries(attributes)) {
    geometry.setAttribute(name, new Float32BufferAttribute(values, size));
  }
  if (index) geometry.setIndex(index);
  return geometry;
}

/** The pairs of points to join for lines of equal length that follow each other. */
export function joinLines(lines: number, points: number): number[] {
  const pairs: number[] = [];
  for (let line = 0; line < lines; line++) {
    for (let i = 1; i < points; i++) pairs.push(line * points + i - 1, line * points + i);
  }
  return pairs;
}

/** A shape whose points move all the time. */
export class LiveGeometry<Name extends string> extends BufferGeometry<
  Record<Name, BufferAttribute>
> {
  constructor(attributes: Readonly<Record<Name, Attribute>>, index?: number[]) {
    super();
    for (const name in attributes) {
      const [values, size] = attributes[name];
      const array = values instanceof Float32Array ? values : new Float32Array(values);
      this.setAttribute(name, new BufferAttribute(array, size).setUsage(DynamicDrawUsage));
    }
    if (index) this.setIndex(index);
  }

  /** Room for a number of points. `sizes` says how many numbers each of them has. */
  static ofSize<Name extends string>(
    count: number,
    sizes: Readonly<Record<Name, number>>,
    index?: number[],
  ): LiveGeometry<Name> {
    const attributes = {} as Record<Name, Attribute>;
    for (const name in sizes)
      attributes[name] = [new Float32Array(count * sizes[name]), sizes[name]];
    return new LiveGeometry(attributes, index);
  }

  /** Sends what changes to the graphics card, not attributes that were added later. With `count`, only the first ones, and only draws those. */
  send(count?: number): void {
    if (count !== undefined) this.setDrawRange(0, count);
    for (const name in this.attributes) {
      const attribute = this.attributes[name];
      if (attribute.usage !== DynamicDrawUsage) continue;
      attribute.clearUpdateRanges();
      if (count !== undefined) attribute.addUpdateRange(0, count * attribute.itemSize);
      attribute.needsUpdate = true;
    }
  }
}
