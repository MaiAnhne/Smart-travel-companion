"use client";

import { useEffect, useRef, useState } from "react";
import { calendarDayMs as dayMs, dayValue, money, request, searchText, statuses, tripStatus, useScheduledTrips, useTrips, utcDayValue } from "../travel-client";
import { GuestAction, Icon, PhotoCredit } from "../travel-components";
import DaySchedule, { ActivityTime, mealLabel, minuteOfDay, scheduleDate, timedActivities } from "../itinerary/day-schedule";
import PdfDownload from "../itinerary/pdf-download";
import { BudgetSummary } from "../itinerary/trip-budget";
import CalendarViews, { tripListHref } from "./calendar-views";

const weekdays = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const weekMs = weekdays.length * dayMs;
const dateFormat = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeZone: "UTC" });
const dayFormat = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", timeZone: "UTC" });

function mondayOf(timestamp) {
  const weekday = new Date(timestamp).getUTCDay();
  return timestamp - ((weekday + 6) % weekdays.length) * dayMs;
}

function dateLabel(trip) {
  const start = dateFormat.format(new Date(trip.start_date));
  const end = dateFormat.format(new Date(trip.end_date));
  return start === end ? start : `${start} – ${end}`;
}

function coversDate(trip, date) {
  return trip.start_date <= date && date <= trip.end_date;
}

function activityColumns(entries) {
  const groups = [];
  for (const entry of [...entries].sort((a, b) => a.from - b.from || b.to - a.to)) {
    let group = groups.at(-1);
    if (!group || entry.from >= group.until) {
      group = { until: entry.to, items: [], lanes: [] };
      groups.push(group);
    }
    const available = group.lanes.findIndex((until) => until <= entry.from);
    const lane = available === -1 ? group.lanes.length : available;
    group.lanes[lane] = entry.to;
    group.until = Math.max(group.until, entry.to);
    group.items.push({ ...entry, lane });
  }
  return groups;
}

function WeekActivities({ days, agenda, columnsByDate, activeDate, onSelect }) {
  const entries = [...agenda.values()].flat();
  const firstHour = Math.min(7, ...entries.map(({ from }) => Math.floor(from / 60)));
  const lastHour = Math.max(21, ...entries.map(({ to }) => Math.ceil(to / 60)));
  const hours = Array.from({ length: lastHour - firstHour + 1 }, (_, index) => firstHour + index);
  return <section className="timeline-agenda" aria-label="Hoạt động theo giờ"
    style={{ "--visible-hours": lastHour - firstHour }}>
    <div className="timeline-clock" aria-hidden="true">{hours.map((hour, index) =>
      <span key={hour} style={{ "--hour-offset": index }}>{String(hour).padStart(2, "0")}:00</span>)}
    </div>
    {days.map(({ iso, date }) => <div key={iso} role="group" aria-label={dateFormat.format(date)}
      className="timeline-agenda-day" data-selected={iso === activeDate}>
      {columnsByDate.get(iso).flatMap(({ items, lanes }) => items.map(({ trip, activity, index, from, to, lane }) => {
        const range = activity.end_time ? `${activity.time} – ${activity.end_time}` : activity.time;
        const description = [range, mealLabel(activity), activity.place, trip.destination].filter(Boolean);
        return <button key={`${trip.id}:${index}`} type="button" className="timeline-activity"
          data-kind={activity.kind} data-start-only={!activity.end_time} data-compact={to - from <= 45}
          aria-label={description.join(", ")}
          title={description.join(" · ")}
          style={{ "--offset": (from - firstHour * 60) / 60, "--duration": (to - from) / 60,
            "--lane": lane, "--lanes": lanes.length }}
          onClick={() => onSelect({ date: iso, tripId: trip.id })}>
          <strong>{activity.place}</strong>
          <ActivityTime className="timeline-activity-time" activity={activity} />
        </button>;
      }))}
    </div>)}
  </section>;
}

function DestinationImage({ photo }) {
  return <span className="timeline-landscape">
    <Icon name="pin" />
    {photo && <img src={photo.url} alt={photo.alt} loading="lazy"
      referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.hidden = true; }} />}
  </span>;
}

function TripCosts({ trip }) {
  const estimate = trip.itinerary?.budget;
  const hasEstimate = estimate && (estimate.total > 0 || estimate.limit > 0);
  const editHref = trip.itinerary
    ? `/?panel=plan&itinerary=${encodeURIComponent(trip.itinerary.id)}#trip-budget`
    : `${tripListHref}&edit=${encodeURIComponent(trip.id)}`;
  return <section className="timeline-costs" aria-label="Chi phí chuyến đi">
    <div className="timeline-costs-heading">
      <h3><Icon name="wallet" />Chi phí chuyến đi</h3>
      <a href={editHref} className="button button-outline">{hasEstimate || !trip.itinerary ? "Chỉnh chi phí" : "Thêm dự trù"}</a>
    </div>
    {hasEstimate ? <BudgetSummary budget={estimate} days={trip.itinerary.requested_days} destination={trip.destination} />
      : <p>{trip.itinerary ? "Chưa có dự trù." : money.format(trip.budget)}</p>}
  </section>;
}

function TripDetail({ trip, place, today }) {
  const status = tripStatus(trip, today);
  return <>
    <div className="timeline-detail-heading">
      <div>
        <span className="timeline-destination"><Icon name="pin" />{trip.destination}</span>
        <h2>{trip.name}</h2>
      </div>
      <a href={`${tripListHref}&edit=${encodeURIComponent(trip.id)}`} className="icon-button" aria-label="Sửa chuyến đi" title="Sửa chuyến đi"><Icon name="edit" /></a>
    </div>
    <p className="timeline-dates">{dateLabel(trip)}</p>
    <div className="planner-calendar-actions"><PdfDownload trip={trip} /></div>
    <TripCosts trip={trip} />
    <div className="timeline-detail-body">
      <dl className="timeline-facts">
        <div><dt><Icon name="clock" />Trạng thái</dt><dd>{statuses[status]}</dd></div>
      </dl>
      {place && <figure className="timeline-photo">
        <DestinationImage key={place.id} photo={place.photo} />
        <figcaption><PhotoCredit photo={place.photo} /></figcaption>
      </figure>}
    </div>
    {trip.note && <p className="timeline-note">{trip.note}</p>}
    {place?.highlights.length > 0 && <ul aria-label="Địa danh gợi ý" className="timeline-highlights">
      {place.highlights.slice(0, 3).map((name) => <li key={name}>{name}</li>)}
    </ul>}
  </>;
}

export default function Calendar() {
  const { token, trips, loading, error } = useTrips();
  const [today, setToday] = useState("");
  const [weekOffset, setWeekOffset] = useState(0);
  const [selection, setSelection] = useState(null);
  const [places, setPlaces] = useState([]);
  const timelineScroll = useRef(null);

  useEffect(() => {
    const now = dayValue(new Date());
    const params = new URLSearchParams(window.location.search);
    const target = params.get("date");
    const timestamp = Date.parse(target);
    setToday(now);
    if (Number.isFinite(timestamp) && utcDayValue(timestamp) === target) {
      setWeekOffset((mondayOf(timestamp) - mondayOf(Date.parse(now))) / weekMs);
      setSelection({
        date: target,
        tripId: params.has("itinerary") ? `itinerary:${params.get("itinerary")}` : params.get("trip"),
      });
    }
  }, []);

  const ready = Boolean(today);
  const todayTime = Date.parse(today);
  const start = mondayOf(todayTime) + weekOffset * weekMs;
  const end = start + weekMs;
  const weekStart = ready ? utcDayValue(start) : "";
  const schedule = useScheduledTrips(token, weekStart);
  const hasTrips = trips.length > 0;

  useEffect(() => {
    if (!hasTrips) return;
    const controller = new AbortController();
    request("/destinations", { signal: controller.signal })
      .then((data) => setPlaces(data.places))
      .catch(() => {}); // Trip details remain available without destination photos.
    return () => controller.abort();
  }, [hasTrips]);

  const pending = loading || schedule.loading;
  const days = ready ? weekdays.map((label, index) => {
    const date = start + index * dayMs;
    return { label, date, iso: utcDayValue(date) };
  }) : [];
  const showToday = weekOffset === 0 && ready;
  const visible = ready ? [...trips, ...schedule.trips].filter((trip) => Date.parse(trip.start_date) < end && Date.parse(trip.end_date) >= start)
    .sort((a, b) => a.start_date.localeCompare(b.start_date) || a.name.localeCompare(b.name, "vi")) : [];
  const itineraryDays = new Map();
  const agenda = new Map();
  for (const trip of visible) {
    if (!trip.itinerary) continue;
    for (const day of trip.itinerary.plan.days) {
      const date = scheduleDate(trip.start_date, day.day);
      if (date < weekStart || Date.parse(date) >= end) continue;
      itineraryDays.set(`${trip.id}:${date}`, day);
      timedActivities(day).forEach((activity, index) => {
        const from = minuteOfDay(activity.time);
        if (from === null) return;
        const to = minuteOfDay(activity.end_time) ?? Math.min(from + 30, 24 * 60);
        if (!agenda.has(date)) agenda.set(date, []);
        agenda.get(date).push({ trip, activity, index, from, to });
      });
    }
  }
  const columnsByDate = new Map(days.map(({ iso }) => [iso, activityColumns(agenda.get(iso) || [])]));
  const dayWidths = [...columnsByDate.values()].map((groups) => Math.max(1, ...groups.map(({ lanes }) => lanes.length)));
  const dayColumns = dayWidths.map((lanes) => `minmax(${lanes * 90}px, ${lanes}fr)`).join(" ");
  const minimumDayWidth = dayWidths.reduce((sum, lanes) => sum + lanes * 90, 0);
  const firstEventDate = visible[0] && (visible[0].start_date < weekStart ? weekStart : visible[0].start_date);
  const activeDate = days.some(({ iso }) => iso === selection?.date) ? selection.date
    : ((showToday && visible.some((trip) => coversDate(trip, today))) ? today : firstEventDate)
      || (showToday ? today : weekStart);
  useEffect(() => {
    const scroll = timelineScroll.current;
    const button = scroll?.querySelector('.timeline-weekdays button[aria-pressed="true"]');
    if (!button || scroll.scrollWidth <= scroll.clientWidth) return;
    const view = scroll.getBoundingClientRect();
    const clock = scroll.querySelector(".timeline-clock-heading").offsetWidth;
    const column = button.getBoundingClientRect();
    if (column.left < view.left + clock) scroll.scrollLeft += column.left - view.left - clock;
    if (column.right > view.right) scroll.scrollLeft += column.right - view.right;
  }, [activeDate, dayColumns]);

  const dayTrips = visible.filter((trip) => coversDate(trip, activeDate));
  const selected = dayTrips.find((trip) => String(trip.id) === selection?.tripId)
    || dayTrips.find((trip) => trip.itinerary) || dayTrips[0];
  const selectedDay = selected?.itinerary && itineraryDays.get(`${selected.id}:${activeDate}`);
  const photosByName = new Map(places.map((place) => [searchText(place.name), place]));
  const findPlace = (trip) => photosByName.get(searchText(trip.destination.trim()));

  function selectTrip(trip) {
    setSelection({
      date: coversDate(trip, activeDate) ? activeDate : (trip.start_date < weekStart ? weekStart : trip.start_date),
      tripId: String(trip.id),
    });
  }

  return <main className="section-page calendar-page">
    <header className="section-heading">
      <div><h1>Lịch chuyến đi</h1></div>
      <button className="button button-outline" type="button" onClick={() => {
        setWeekOffset(0);
        setSelection({ date: today });
      }} disabled={!ready}><Icon name="calendar" />Hôm nay</button>
    </header>
    <CalendarViews view="week" />
    <div className="calendar-timeline-layout" style={ready ? { "--minimum-day-width": `${minimumDayWidth}px` } : undefined}>
      <section className="timeline-panel timeline-week-panel" aria-labelledby="timeline-heading">
        <div className="timeline-heading">
          <h2 id="timeline-heading"><Icon name="calendar" />Lịch theo tuần</h2>
        </div>
        <div className="timeline-period">
          <button type="button" className="icon-button" aria-label="Tuần trước" disabled={!ready}
            onClick={() => setWeekOffset((offset) => offset - 1)}><Icon name="chevron-left" /></button>
          <span aria-live="polite">{ready ? `${dateFormat.format(start)} – ${dateFormat.format(end - dayMs)}` : "Đang mở lịch…"}</span>
          <button type="button" className="icon-button" aria-label="Tuần sau" disabled={!ready}
            onClick={() => setWeekOffset((offset) => offset + 1)}><Icon name="chevron-right" /></button>
        </div>
        <div className="timeline-scroll" ref={timelineScroll}><div className="timeline-chart"
          style={ready ? { "--day-columns": dayColumns } : undefined}>
          <div className="timeline-weekdays">
            <span className="timeline-clock-heading">Khung giờ</span>
            {days.map(({ label, date, iso }) =>
            <button type="button" key={iso} aria-pressed={iso === activeDate}
              aria-label={`${label}, ${dateFormat.format(date)}`} aria-current={iso === today ? "date" : undefined}
              onClick={() => setSelection({ date: iso, tripId: selected ? String(selected.id) : null })}>
              <time dateTime={iso}><span>{label}</span><strong>{dayFormat.format(date)}</strong></time>
            </button>)}</div>
          <div className="timeline-track" data-has-agenda={agenda.size > 0}>
            <div className="timeline-rules" aria-hidden="true">
              {days.map(({ date }) => <span key={date} className={showToday && date === todayTime ? "timeline-today" : undefined} />)}
            </div>
            {visible.length ? <ul className="timeline-events" aria-label="Chuyến đi trong tuần">{visible.map((trip) => {
              const from = (Math.max(start, Date.parse(trip.start_date)) - start) / dayMs + 1;
              const to = (Math.min(end, Date.parse(trip.end_date) + dayMs) - start) / dayMs + 1;
              return <li key={trip.id}>
                <button type="button" className="timeline-event" style={{ gridColumn: `${from} / ${to}` }}
                  aria-pressed={trip.id === selected?.id} title={trip.destination}
                  onClick={() => selectTrip(trip)}>
                  <span>{trip.destination}</span>
                </button>
              </li>;
            })}</ul> : <p className="timeline-placeholder" role="status">{pending ? "Đang tải chuyến đi…" :
              error || schedule.error ? "Có dữ liệu lịch chưa tải được." : token ? "Không có chuyến đi trong tuần này." : "Đăng nhập để xem chuyến đi trên lịch."}</p>}
          </div>
          {agenda.size > 0 && <WeekActivities days={days} agenda={agenda} columnsByDate={columnsByDate}
            activeDate={activeDate} onSelect={setSelection} />}
        </div></div>
        {showToday && <p className="timeline-legend">Hôm nay</p>}
        {schedule.error && <p className="section-alert" role="alert">Không tải được lịch trình đã lưu. {schedule.error}</p>}
        {error && <p className="section-alert" role="alert">Không tải được chuyến đi cá nhân. {error}</p>}
      </section>
      <section className="timeline-panel timeline-detail" aria-label="Chi tiết chuyến đi" aria-live="polite">
        {selected?.itinerary ? <>
          <h2>{selected.name}</h2>
          <p className="timeline-dates">{dateLabel(selected)}</p>
          <div className="planner-calendar-actions"><PdfDownload itinerary={selected.itinerary} /></div>
          <TripCosts trip={selected} />
          {selectedDay ? <DaySchedule day={selectedDay} startDate={selected.start_date} showBreaks />
            : <p>Chưa có hoạt động cho ngày đã chọn.</p>}
        </> : selected ? <TripDetail trip={selected} place={findPlace(selected)} today={today} /> : <>
          <h2>Chi tiết chuyến đi</h2>
          {pending ? <p role="status">Đang tải lịch chuyến đi…</p> : error || schedule.error ? <p>Chưa thể hiển thị chi tiết cho tuần này.</p>
            : !token ? <GuestAction next={weekStart ? `/?panel=calendar&date=${weekStart}` : "/?panel=calendar"}>Đăng nhập để xem lịch cá nhân.</GuestAction>
              : <div className="timeline-detail-empty"><Icon name="case" /><p>{visible.length ? "Chưa có chuyến đi trong ngày đã chọn." : "Chưa có chuyến đi trong tuần này."}</p>
                <a className="button button-outline" href={tripListHref}>Mở danh sách chuyến đi<Icon name="arrow" /></a></div>}
        </>}
      </section>
    </div>
  </main>;
}

