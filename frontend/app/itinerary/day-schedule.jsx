import { Fragment } from "react";
import { dateAt, shortDate } from "../travel-client";
import { mealLabel, minuteOfDay, scheduleDate, timedActivities } from "./schedule-data";

export { mealLabel, minuteOfDay, scheduleDate, timedActivities } from "./schedule-data";

export function ActivityTime({ activity, className }) {
  return <span className={className}>
    {activity.time ? <time dateTime={activity.time}>{activity.time}</time> : activity.period}
    {activity.time && activity.end_time && <>–<time dateTime={activity.end_time}>{activity.end_time}</time></>}
  </span>;
}

export default function DaySchedule({ day, startDate, showBreaks = false }) {
  const schedule = timedActivities(day);
  const date = startDate ? scheduleDate(startDate, day.day) : null;
  return <article className="planner-day">
    <h3>Ngày {day.day}{date && <> · <time dateTime={date}>{shortDate.format(dateAt(date))}</time></>}</h3>
    {schedule.length ? <ol className="planner-schedule">{schedule.map((activity, index) => {
      const nextTime = schedule[index + 1]?.time;
      const breakStart = activity.end_time;
      const hasBreak = showBreaks && nextTime && breakStart && minuteOfDay(nextTime) - minuteOfDay(breakStart) >= 45;
      return <Fragment key={index}>
        <li>
          <ActivityTime className="planner-time-range" activity={activity} />
          <div>
            {activity.kind && <span className="planner-activity-kind" data-kind={activity.kind}>{mealLabel(activity) || "Tham quan"}</span>}
            <strong>{activity.place}</strong>
            {activity.suggestion && <p>{activity.suggestion}</p>}
          </div>
        </li>
        {hasBreak && <li className="planner-break">
          <ActivityTime activity={{ time: breakStart, end_time: nextTime }} />
          <span>Nghỉ ngơi hoặc di chuyển</span>
        </li>}
      </Fragment>;
    })}</ol> : <p>Thời gian tự do để nghỉ ngơi hoặc tự khám phá.</p>}
  </article>;
}
