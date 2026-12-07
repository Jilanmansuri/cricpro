/**
 * Cricket mathematical helpers (proper base-6 overs conversion, rates, dates, and route ID extraction).
 */

export const toBalls = (overs: number | string | null | undefined): number => {
  const num = Number(overs) || 0;
  if (num <= 0) return 0;
  const full = Math.floor(num);
  const rem = Math.min(5, Math.max(0, Math.round((num - full) * 10)));
  return full * 6 + rem;
};

export const toOvers = (balls: number): number => {
  if (!balls || balls <= 0) return 0;
  const full = Math.floor(balls / 6);
  const rem = balls % 6;
  return parseFloat(`${full}.${rem}`);
};

export const addCricketOvers = (oversA: number | string, oversB: number | string): number => {
  return toOvers(toBalls(oversA) + toBalls(oversB));
};

export const calcStrikeRate = (runs: number, balls: number): string => {
  if (!balls || balls <= 0) return '0.0';
  return ((runs / balls) * 100).toFixed(1);
};

export const calcBattingAvg = (runs: number, innings: number, notOuts: number): string => {
  const outs = Math.max(0, innings - notOuts);
  if (outs === 0) return String(runs || 0);
  return (runs / outs).toFixed(1);
};

export const calcEconomy = (runsConceded: number, overs: number): string => {
  const balls = toBalls(overs);
  if (balls <= 0) return '0.00';
  return ((runsConceded / balls) * 6).toFixed(2);
};

export const formatMatchDate = (
  dateInput: string | Date | null | undefined,
  fallback = 'Recent',
  options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }
): string => {
  if (!dateInput) return fallback;
  const parsed = new Date(dateInput);
  if (Number.isNaN(parsed.getTime())) return fallback;
  return parsed.toLocaleDateString('en-GB', options);
};

export const extractPlayerRouteId = (item: any): string | null => {
  if (!item) return null;
  if (typeof item === 'string') return item;
  const pId =
    item?.playerProfileId ||
    item?.playerId?._id ||
    item?.playerId?.id ||
    (typeof item?.playerId === 'string' ? item.playerId : null) ||
    item?._id ||
    item?.id ||
    null;
  if (pId && typeof pId === 'string') return pId;
  if (pId && typeof pId?.toString === 'function') {
    const str = pId.toString();
    return str && str !== '[object Object]' ? str : null;
  }
  return null;
};
