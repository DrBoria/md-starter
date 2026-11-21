const MS_PER_SECOND = 1000;
const MS_PER_MINUTE = 6e4;
const MS_PER_HOUR = 36e5;
const MS_PER_DAY = 864e5;
const MONTHS_PER_DAY = 4800 / 146097;

const RELATIVE_TIME = {
  future: 'in %s',
  past: '%s ago',
  s: 'a few seconds',
  ss: '%d seconds',
  m: 'a minute',
  mm: '%d minutes',
  h: 'an hour',
  hh: '%d hours',
  d: 'a day',
  dd: '%d days',
  M: 'a month',
  MM: '%d months',
  y: 'a year',
  yy: '%d years',
} as const;

type RelativeTimeKey = keyof typeof RELATIVE_TIME;

const THRESHOLDS = {
  ss: 44,
  s: 45,
  m: 45,
  h: 22,
  d: 26,
  M: 11,
} as const;

interface MonthsAndMilliseconds {
  months: number;
  milliseconds: number;
}

const addMonthsClamped = (date: Date, months: number): Date => {
  const result = new Date(date.getTime());
  const dayOfMonth = result.getDate();
  result.setMonth(result.getMonth() + months);
  if (dayOfMonth !== result.getDate()) {
    result.setDate(0);
  }
  return result;
};

const positiveCalendarDifference = (
  base: Date,
  other: Date
): MonthsAndMilliseconds => {
  let months =
    other.getMonth() -
    base.getMonth() +
    (other.getFullYear() - base.getFullYear()) * 12;
  if (addMonthsClamped(base, months).getTime() > other.getTime()) {
    months -= 1;
  }
  return {
    months,
    milliseconds: other.getTime() - addMonthsClamped(base, months).getTime(),
  };
};

const calendarDifference = (base: Date, other: Date): MonthsAndMilliseconds => {
  if (base.getTime() < other.getTime()) {
    return positiveCalendarDifference(base, other);
  }
  const difference = positiveCalendarDifference(other, base);
  return {
    months: -difference.months,
    milliseconds: -difference.milliseconds,
  };
};

const selectRelativeTime = (
  months: number,
  milliseconds: number
): { key: RelativeTimeKey; value: number } => {
  const days = Math.round((months * 146097) / 4800);
  const monthsWithRemainder =
    months + (milliseconds / MS_PER_DAY) * MONTHS_PER_DAY;
  const seconds = Math.round(days * 86400 + milliseconds / MS_PER_SECOND);
  const minutes = Math.round(days * 1440 + milliseconds / MS_PER_MINUTE);
  const hours = Math.round(days * 24 + milliseconds / MS_PER_HOUR);
  const dayCount = Math.round(days + milliseconds / MS_PER_DAY);
  const monthCount = Math.round(monthsWithRemainder);
  const yearCount = Math.round(monthsWithRemainder / 12);

  if (seconds <= THRESHOLDS.ss) return { key: 's', value: seconds };
  if (seconds < THRESHOLDS.s) return { key: 'ss', value: seconds };
  if (minutes <= 1) return { key: 'm', value: minutes };
  if (minutes < THRESHOLDS.m) return { key: 'mm', value: minutes };
  if (hours <= 1) return { key: 'h', value: hours };
  if (hours < THRESHOLDS.h) return { key: 'hh', value: hours };
  if (dayCount <= 1) return { key: 'd', value: dayCount };
  if (dayCount < THRESHOLDS.d) return { key: 'dd', value: dayCount };
  if (monthCount <= 1) return { key: 'M', value: monthCount };
  if (monthCount < THRESHOLDS.M) return { key: 'MM', value: monthCount };
  if (yearCount <= 1) return { key: 'y', value: yearCount };
  return { key: 'yy', value: yearCount };
};

const getDateFromNow = (date: Date): string => {
  if (Number.isNaN(date.getTime())) {
    return 'Invalid date';
  }

  const now = new Date();
  const { months, milliseconds } = calendarDifference(now, date);
  const { key, value } = selectRelativeTime(
    Math.abs(months),
    Math.abs(milliseconds)
  );
  const phrase = RELATIVE_TIME[key].replace(/%d/i, String(value || 1));

  return date.getTime() > now.getTime()
    ? RELATIVE_TIME.future.replace('%s', phrase)
    : RELATIVE_TIME.past.replace('%s', phrase);
};

export { getDateFromNow };
