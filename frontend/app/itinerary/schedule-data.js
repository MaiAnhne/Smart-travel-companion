const dayPeriods = [
  { label: "Sáng", times: ["08:30", "10:00", "11:30"] },
  { label: "Chiều", times: ["13:30", "15:00", "16:30"] },
  { label: "Tối", times: ["18:00", "19:30", "21:00"] },
];

export function scheduleDate(startDate, dayNumber) {
  return new Date(Date.parse(startDate) + (dayNumber - 1) * 86_400_000).toISOString().split("T")[0];
}

export function minuteOfDay(time) {
  if (!time) return null;
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

export function timedActivities(day) {
  const periodOffsets = new Map();
  return day.activities.map((activity) => {
    const offset = periodOffsets.get(activity.period) || 0;
    periodOffsets.set(activity.period, offset + 1);
    const period = dayPeriods.find(({ label }) => label === activity.period);
    return { ...activity, time: activity.time || period?.times[offset] };
  }).sort((a, b) => (a.time || "24:00").localeCompare(b.time || "24:00"));
}

export function mealLabel(activity) {
  if (activity.kind !== "meal") return null;
  if (activity.meal_type === "dessert" || /^(chè|sữa chua mộc châu|mứt hạt bàng)(\s|$)/iu.test(activity.place)) {
    return "Tráng miệng";
  }
  if (activity.meal_type === "lunch" || (activity.time >= "11:00" && activity.time < "15:00")) return "Ăn trưa";
  if (activity.meal_type === "dinner" || (activity.time >= "17:00" && activity.time < "22:00")) return "Ăn tối";
  return "Ăn uống";
}

