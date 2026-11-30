import type { TradingSession } from '../types/trading';

export const UGANDA_TIMEZONE = 'Africa/Kampala';
export const UGANDA_UTC_OFFSET = '+03:00';

export interface UgandaDateParts {
  year: number;
  month: number; // 1-12
  monthZeroIndexed: number; // 0-11
  day: number; // 1-31
  hour: number; // 0-23
  minute: number; // 0-59
  second: number; // 0-59
  weekday: string; // Sun..Sat
  isWeekend: boolean;
  dateKey: string; // YYYY-MM-DD
  dateTimeInput: string; // YYYY-MM-DDTHH:mm
  time24: string; // HH:mm:ss
  timeShort: string; // HH:mm
  displayDate: string; // e.g. Mon, 30 Nov 2026
}

const kampalaPartsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: UGANDA_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  weekday: 'short',
  hour12: false,
});

const kampalaDisplayDateFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: UGANDA_TIMEZONE,
  weekday: 'short',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

export function getUgandaDateParts(date: Date = new Date()): UgandaDateParts {
  const parts = kampalaPartsFormatter.formatToParts(date);
  const lookup: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      lookup[part.type] = part.value;
    }
  }

  const rawHour = lookup.hour === '24' ? '00' : lookup.hour ?? '00';
  const yearStr = lookup.year ?? '2026';
  const monthStr = (lookup.month ?? '01').padStart(2, '0');
  const dayStr = (lookup.day ?? '01').padStart(2, '0');
  const hourStr = rawHour.padStart(2, '0');
  const minuteStr = (lookup.minute ?? '00').padStart(2, '0');
  const secondStr = (lookup.second ?? '00').padStart(2, '0');
  const weekday = lookup.weekday ?? 'Mon';

  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const hour = Number(hourStr);
  const minute = Number(minuteStr);
  const second = Number(secondStr);

  return {
    year,
    month,
    monthZeroIndexed: month - 1,
    day,
    hour,
    minute,
    second,
    weekday,
    isWeekend: weekday === 'Sat' || weekday === 'Sun',
    dateKey: `${yearStr}-${monthStr}-${dayStr}`,
    dateTimeInput: `${yearStr}-${monthStr}-${dayStr}T${hourStr}:${minuteStr}`,
    time24: `${hourStr}:${minuteStr}:${secondStr}`,
    timeShort: `${hourStr}:${minuteStr}`,
    displayDate: kampalaDisplayDateFormatter.format(date),
  };
}

export function getUgandaDateTimeInput(date: Date = new Date()): string {
  return getUgandaDateParts(date).dateTimeInput;
}

export function getUgandaDateKey(date: Date = new Date()): string {
  return getUgandaDateParts(date).dateKey;
}

/**
 * Infers trading session from Uganda (EAT / UTC+3) hour & day:
 * - London Killzone: 10:00 - 14:59 EAT (07:00 - 12:00 UTC)
 * - New York Killzone: 15:00 - 20:59 EAT (12:00 - 18:00 UTC)
 * - Asian: 21:00 - 09:59 EAT (18:00 - 07:00 UTC)
 * - Weekend/Crypto: Saturday & Sunday EAT for Crypto pairs
 */
export function getSessionFromUgandaHourAndDay(
  hour: number,
  isWeekend: boolean,
  isCryptoPair: boolean
): TradingSession {
  if (isCryptoPair && isWeekend) {
    return 'Weekend/Crypto';
  }
  if (hour >= 10 && hour < 15) {
    return 'London Killzone';
  }
  if (hour >= 15 && hour < 21) {
    return 'New York Killzone';
  }
  return 'Asian';
}

export function getCurrentUgandaSession(
  date: Date = new Date(),
  pair = 'XAUUSD'
): TradingSession {
  const parts = getUgandaDateParts(date);
  const normalized = pair.trim().toUpperCase();
  const isCrypto = normalized === 'BTC' || normalized.includes('BTC') || normalized.includes('ETH');
  return getSessionFromUgandaHourAndDay(parts.hour, parts.isWeekend, isCrypto);
}

/**
 * Parses a YYYY-MM-DDTHH:mm string as Uganda EAT (+03:00), or converts an ISO
 * timestamp with offset/Z into Uganda EAT parts without relying on host TZ.
 */
export function parseToUgandaDateParts(dateTime: string): UgandaDateParts | null {
  const trimmed = dateTime.trim();
  if (!trimmed) return null;

  const localEatMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (localEatMatch) {
    const [, y, m, d, hh, mm, ss = '00'] = localEatMatch;
    const eatDate = new Date(`${y}-${m}-${d}T${hh}:${mm}:${ss}${UGANDA_UTC_OFFSET}`);
    if (!Number.isNaN(eatDate.getTime())) {
      return getUgandaDateParts(eatDate);
    }
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return getUgandaDateParts(parsed);
  }
  return null;
}
