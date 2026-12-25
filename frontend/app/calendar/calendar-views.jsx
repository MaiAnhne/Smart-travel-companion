import { Icon } from "../travel-components";

export const tripListHref = "/?panel=trips";

export default function CalendarViews({ view }) {
  return <nav className="calendar-views" aria-label="Chế độ xem lịch chuyến đi">
    <a href="/?panel=calendar" aria-current={view === "week" ? "page" : undefined}><Icon name="calendar" />Lịch tuần</a>
    <a href={tripListHref} aria-current={view === "trips" ? "page" : undefined}><Icon name="case" />Danh sách chuyến đi</a>
  </nav>;
}
