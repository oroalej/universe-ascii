const float = new Float32Array(1);
const bits = new Uint32Array(float.buffer);

/** The 16 bits of a half-precision number, for textures. Digits beyond its precision are cut off. */
export function toHalfFloat(value: number): number {
  float[0] = value;
  const sign = (bits[0] >>> 16) & 0x8000;
  const exponent = ((bits[0] >>> 23) & 0xff) - 127;
  const digits = bits[0] & 0x7fffff;
  if (exponent > 15) return sign | 0x7bff;
  if (exponent >= -14) return sign | ((exponent + 15) << 10) | (digits >>> 13);
  // Too small for the usual form: leading zeros take the place of a smaller exponent.
  if (exponent >= -24) return sign | ((digits | 0x800000) >>> (-exponent - 1));
  return sign;
}

export const halfFloats = (values: Float32Array): Uint16Array<ArrayBuffer> => {
  const halves = new Uint16Array(values.length);
  for (let i = 0; i < values.length; i++) halves[i] = toHalfFloat(values[i]);
  return halves;
};
