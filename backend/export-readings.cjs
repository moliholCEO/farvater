"use strict";

const { mode, intervalMs, readings, units } = require("./data/station.cjs");

function exportReadings() {
  // Only public fields are written to the browser's data file.
  const publicReadings = readings.map(({
    time, temperature, airTemperature, pressure, currentSpeed, turbidity, turbidityUnit, ph, tds, humidity
  }) => ({
    time, temperature, airTemperature, pressure, currentSpeed, turbidity, turbidityUnit, ph, tds, humidity
  }));
  const publicUnits = typeof units?.turbidity === "string" ? { turbidity: units.turbidity } : undefined;
  return JSON.stringify({ mode, intervalMs, units: publicUnits, readings: publicReadings }, null, 2);
}

module.exports = { exportReadings };
