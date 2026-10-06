const accraDateTime = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Accra",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function accraWallTimeToDate(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute = 0,
): Date {
  const wallTime = Date.UTC(year, month - 1, day, hour, minute);
  const parts = Object.fromEntries(
    accraDateTime.formatToParts(new Date(wallTime)).map(({ type, value }) => [type, value]),
  );
  const representedTime = Date.UTC(
    Number(parts["year"]),
    Number(parts["month"]) - 1,
    Number(parts["day"]),
    Number(parts["hour"]),
    Number(parts["minute"]),
    Number(parts["second"]),
  );
  return new Date(wallTime - (representedTime - wallTime));
}

export function getEventSaleCutoff(startsAt: string | Date): Date {
  const parts = Object.fromEntries(
    accraDateTime.formatToParts(new Date(startsAt)).map(({ type, value }) => [type, value]),
  );
  return accraWallTimeToDate(
    Number(parts["year"]),
    Number(parts["month"]),
    Number(parts["day"]) + 1,
    12,
  );
}

export function getScheduleChangeDeadline(originalScheduledDate: string): Date {
  const [year, month, day] = originalScheduledDate.split("-").map(Number);
  if (!year || !month || !day) throw new Error("Invalid original scheduled date");
  return accraWallTimeToDate(year, month, day + 5, 12);
}

export function isEventPast(saleCutoffAt: string | null, now = Date.now()): boolean {
  if (!saleCutoffAt) return false;
  return new Date(saleCutoffAt).getTime() <= now;
}

export function isScheduleChangeLocked(originalScheduledDate: string, now = Date.now()): boolean {
  return now >= getScheduleChangeDeadline(originalScheduledDate).getTime();
}
