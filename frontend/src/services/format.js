const dateTime = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' });
const shortDate = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' });
const clock = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' });

export const formatDate = value => value ? dateTime.format(new Date(value)) : '—';
export const formatDay = value => shortDate.format(new Date(value));
export const formatClock = value => clock.format(new Date(value));
const decimals = new Map();
export function numeric(value, digits = 1) {
  if (!decimals.has(digits)) decimals.set(digits, new Intl.NumberFormat('ru-RU', { maximumFractionDigits: digits }));
  return decimals.get(digits).format(value);
}

// The archive and API preserve hectopascals. The station display uses mm Hg.
export const displayUnit = type => type?.code === 'pressure' ? 'мм рт. ст.' : type?.unit;
export const displayValue = (type, value) => type?.code === 'pressure' ? value * 0.750061683 : value;

const waterSensors = new Set(['water_temperature', 'current_speed', 'turbidity', 'ph', 'tds']);
const airSensors = new Set(['air_temperature', 'pressure', 'humidity']);

export function sensorMedium(type) {
  if (waterSensors.has(type.code)) return 'water';
  if (airSensors.has(type.code)) return 'air';
  return 'neutral';
}

export function sensorTone(type) {
  if (type.code === 'air_temperature') return 'air';
  return waterSensors.has(type.code) ? 'water' : 'neutral';
}

export function localInputDate(value = new Date()) {
  const offset = value.getTimezoneOffset() * 60000;
  return new Date(value.getTime() - offset).toISOString().slice(0, 16);
}
