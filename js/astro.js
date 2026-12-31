// Where the Sun is, so the globe can show real day and night.
//
// This is the standard low-precision formula for the Sun's position (the one printed in the
// Astronomical Almanac). It is accurate to about 0.01 degrees, far finer than a screen can show.
// Nothing here is estimated or tuned by hand: give it a date and it returns a direction.

const RAD = Math.PI / 180;
const DAY_MS = 86400000;

/** Days since noon on January 1, 2000 (the astronomers' reference moment, "J2000"). */
export const daysSinceJ2000 = (date) => date.getTime() / DAY_MS + 2440587.5 - 2451545.0;

/**
 * Direction from Earth's center to the Sun, as a unit vector [x, y, z] in the same non-rotating
 * frame the satellite orbits use: x points at the March equinox, z at the north pole.
 */
export function sunDirection(date) {
  const n = daysSinceJ2000(date);
  const meanLongitude = (280.460 + 0.9856474 * n) * RAD;
  const meanAnomaly = (357.528 + 0.9856003 * n) * RAD;
  const longitude = meanLongitude + (1.915 * Math.sin(meanAnomaly) + 0.020 * Math.sin(2 * meanAnomaly)) * RAD;
  const tilt = (23.439 - 0.0000004 * n) * RAD; // tilt of Earth's axis
  return [Math.cos(longitude), Math.cos(tilt) * Math.sin(longitude), Math.sin(tilt) * Math.sin(longitude)];
}

/** How far Earth has turned (radians): the angle between the March equinox and the Greenwich meridian. */
export function earthRotation(date) {
  const turns = (280.46061837 + 360.98564736629 * daysSinceJ2000(date)) / 360;
  return (turns - Math.floor(turns)) * 2 * Math.PI;
}

/** The point on Earth where the Sun is directly overhead, in degrees. */
export function subsolarPoint(date) {
  const [x, y, z] = sunDirection(date);
  let lon = (Math.atan2(y, x) - earthRotation(date)) / RAD;
  lon = ((lon + 540) % 360) - 180;
  return { lat: Math.asin(z) / RAD, lon };
}
