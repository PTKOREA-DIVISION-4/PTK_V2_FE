/**
 * 백엔드는 시각을 시간대 표시 없는 UTC 문자열("2026-11-30T05:08:23")로 내려준다.
 * 그대로 잘라 쓰면 한국 시간 00~09시에 날짜가 하루 전으로 보이므로, UTC 로 읽어 한국 시간으로 바꾼다.
 */
export function toKstDate(utcIso: string): string {
  const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(utcIso);
  const d = new Date(hasZone ? utcIso : `${utcIso}Z`);
  if (Number.isNaN(d.getTime())) return utcIso.slice(0, 10);
  // en-CA 는 YYYY-MM-DD 형식
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}
