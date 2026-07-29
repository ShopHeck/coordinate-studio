export type CoordinateFormat =
  | "decimal_degrees"
  | "degrees_decimal_minutes"
  | "degrees_minutes_seconds"
  | "compact"
  | "cardinal"
  | "signed";

function cardinal(value: number, positive: "N" | "E", negative: "S" | "W") {
  return value >= 0 ? positive : negative;
}

function decimalMinutes(value: number) {
  const absolute = Math.abs(value);
  let degrees = Math.floor(absolute);
  let minutes = Number(((absolute - degrees) * 60).toFixed(3));
  if (minutes === 60) {
    degrees += 1;
    minutes = 0;
  }
  return { degrees, minutes };
}

function degreesMinutesSeconds(value: number) {
  const hundredths = Math.round(Math.abs(value) * 60 * 60 * 100);
  const degrees = Math.floor(hundredths / 360_000);
  const remainder = hundredths - degrees * 360_000;
  const minutes = Math.floor(remainder / 6_000);
  return { degrees, minutes, seconds: (remainder - minutes * 6_000) / 100 };
}

function signedDecimal(value: number) {
  const prefix = value > 0 ? "+" : "";
  return `${prefix}${value.toFixed(6)}`;
}

export function formatCoordinates(latitude: number, longitude: number, format: CoordinateFormat) {
  if (latitude < -90 || latitude > 90) throw new RangeError("Latitude must be between -90 and 90.");
  if (longitude < -180 || longitude > 180) throw new RangeError("Longitude must be between -180 and 180.");

  const latCardinal = cardinal(latitude, "N", "S");
  const lngCardinal = cardinal(longitude, "E", "W");

  switch (format) {
    case "decimal_degrees":
      return `${latitude.toFixed(6)}°, ${longitude.toFixed(6)}°`;
    case "signed":
      return `${signedDecimal(latitude)}, ${signedDecimal(longitude)}`;
    case "compact":
      return `${Math.abs(latitude).toFixed(4)}${latCardinal} ${Math.abs(longitude).toFixed(4)}${lngCardinal}`;
    case "degrees_decimal_minutes": {
      const lat = decimalMinutes(latitude);
      const lng = decimalMinutes(longitude);
      return `${lat.degrees}° ${lat.minutes.toFixed(3)}′ ${latCardinal}, ${lng.degrees}° ${lng.minutes.toFixed(3)}′ ${lngCardinal}`;
    }
    case "degrees_minutes_seconds": {
      const lat = degreesMinutesSeconds(latitude);
      const lng = degreesMinutesSeconds(longitude);
      return `${lat.degrees}° ${lat.minutes}′ ${lat.seconds.toFixed(2)}″ ${latCardinal}, ${lng.degrees}° ${lng.minutes}′ ${lng.seconds.toFixed(2)}″ ${lngCardinal}`;
    }
    case "cardinal":
      return `${Math.abs(latitude).toFixed(6)}° ${latCardinal}, ${Math.abs(longitude).toFixed(6)}° ${lngCardinal}`;
  }
}
