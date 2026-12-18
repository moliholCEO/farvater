"use strict";

const pageSize = 6;

// The original journal opens with the newest six records, expands by six,
// and collapses back to its first six after the last page.
function journalPage(readings, requested = pageSize) {
  const newestFirst = [...readings].sort((a, b) => b.time - a.time);
  const total = newestFirst.length;
  const shown = Math.min(total, Math.max(pageSize, requested));
  return {
    records: newestFirst.slice(0, shown),
    shown, total,
    nextCount: Math.min(total, shown === total ? pageSize : shown + pageSize)
  };
}

function batterySummary(readings) {
  const latest = readings.reduce((newest, row) => !newest || row.time > newest.time ? row : newest, null);
  const since = latest?.time - 24 * 3600000;
  const voltages = readings.filter((r) => r.time >= since && Number.isFinite(r.voltage)).map((r) => r.voltage);
  return {
    current: Number.isFinite(latest?.voltage) ? latest.voltage : null,
    min: voltages.length ? Math.min(...voltages) : null,
    max: voltages.length ? Math.max(...voltages) : null
  };
}

module.exports = { journalPage, batterySummary };
