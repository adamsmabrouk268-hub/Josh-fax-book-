import type { LiveKillzoneStatus, TradingSession } from '../types/trading';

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

export interface UgandaKillzoneInfo {
  status: LiveKillzoneStatus;
  isKillzoneActive: boolean;
  nextKillzoneName: 'London Killzone' | 'New York Killzone';
  countdownText: string; // e.g. "2h 14m"
  minutesUntilNext: number;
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
 * Infers trading session for a trade record from Uganda (EAT / UTC+3) hour & day:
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
 * Live Killzone Status & Next Killzone Countdown in Uganda EAT (UTC+3):
 * - Asian Session:       02:00 - 07:59 EAT (23:00 - 05:00 UTC)
 * - Off-Session:         08:00 - 09:59 EAT (Pre-London dead zone)
 * - London Killzone:     10:00 - 12:59 EAT (07:00 - 10:00 UTC)
 * - Off-Session:         13:00 - 14:59 EAT (London/NY lunch lull)
 * - New York Killzone:   15:00 - 18:59 EAT (12:00 - 16:00 UTC)
 * - Off-Session:         19:00 - 01:59 EAT (NY PM / Rollover)
 */
export function getUgandaKillzoneStatus(date: Date = new Date()): UgandaKillzoneInfo {
  const parts = getUgandaDateParts(date);
  const currentMinutes = parts.hour * 60 + parts.minute;

  let status: LiveKillzoneStatus = 'Off-Session';
  if (parts.hour >= 2 && parts.hour < 8) {
    status = 'Asian';
  } else if (parts.hour >= 10 && parts.hour < 13) {
    status = 'London Killzone';
  } else if (parts.hour >= 15 && parts.hour < 19) {
    status = 'New York Killzone';
  } else {
    status = 'Off-Session';
  }

  // Next Killzone start times in EAT minutes from midnight:
  // London Killzone starts at 10:00 EAT (600 min)
  // New York Killzone starts at 15:00 EAT (900 min)
  const LONDON_START = 10 * 60;
  const NY_START = 15 * 60;
  const DAY_MINUTES = 24 * 60;

  let nextKillzoneName: 'London Killzone' | 'New York Killzone';
  let minutesUntilNext: number;

  if (currentMinutes < LONDON_START) {
    nextKillzoneName = 'London Killzone';
    minutesUntilNext = LONDON_START - currentMinutes;
  } else if (currentMinutes < NY_START) {
    nextKillzoneName = 'New York Killzone';
    minutesUntilNext = NY_START - currentMinutes;
  } else {
    nextKillzoneName = 'London Killzone';
    minutesUntilNext = DAY_MINUTES - currentMinutes + LONDON_START;
  }

  const hrs = Math.floor(minutesUntilNext / 60);
  const mins = minutesUntilNext % 60;
  const countdownText = hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;

  return {
    status,
    isKillzoneActive: status === 'London Killzone' || status === 'New York Killzone',
    nextKillzoneName,
    countdownText,
    minutesUntilNext,
  };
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
