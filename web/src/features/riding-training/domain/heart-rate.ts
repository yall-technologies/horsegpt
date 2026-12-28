// Reads the standard Bluetooth heart_rate_measurement value. The first byte holds flags:
// bit 0 off means the rate is one byte, on means two bytes (little end first). Extra fields after it are ignored.
const WIDE_FLAG = 0x01;
const NARROW_BYTES = 2;
const WIDE_BYTES = 3;

/** Beats a minute, or null when the value is cut short or the strap has no reading (0). */
export function parseHeartRate(v: DataView): number | null {
  if (v.byteLength < NARROW_BYTES) return null;
  const wide = (v.getUint8(0) & WIDE_FLAG) !== 0;
  if (wide && v.byteLength < WIDE_BYTES) return null;
  const bpm = wide ? v.getUint16(1, true) : v.getUint8(1);
  return bpm > 0 ? bpm : null;
}
