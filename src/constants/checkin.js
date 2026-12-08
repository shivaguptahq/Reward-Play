export const CHECKIN_WINDOW_DAYS = 7;
export const CHECKIN_REWARDS = [10, 15, 20, 25, 30, 50, 100];

export function getLocalCalendarDay(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCheckInSummary(checkIn) {
  const safeCheckIn = checkIn && typeof checkIn === 'object' ? checkIn : {};
  const claimedDays = Array.isArray(safeCheckIn.claimedDays) ? safeCheckIn.claimedDays : [];
  const today = getLocalCalendarDay();
  const alreadyClaimedToday = safeCheckIn.lastDate === today;

  let nextUnclaimedDay = null;
  for (let d = 1; d <= CHECKIN_REWARDS.length; d++) {
    if (!claimedDays.includes(d)) {
      nextUnclaimedDay = d;
      break;
    }
  }

  const allClaimed = nextUnclaimedDay === null;
  const activeReward =
    nextUnclaimedDay !== null ? CHECKIN_REWARDS[nextUnclaimedDay - 1] : null;
  const lastClaimedDay = claimedDays.length > 0 ? claimedDays[claimedDays.length - 1] : null;
  const displayReward = allClaimed
    ? CHECKIN_REWARDS[CHECKIN_REWARDS.length - 1]
    : alreadyClaimedToday && lastClaimedDay !== null
    ? CHECKIN_REWARDS[lastClaimedDay - 1]
    : activeReward;

  return {
    claimedDays,
    today,
    alreadyClaimedToday,
    nextUnclaimedDay,
    allClaimed,
    activeReward,
    displayReward,
  };
}
