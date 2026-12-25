"use client";

import { useEffect, useRef, useState } from "react";
import { dateAt, dayValue, money, request, searchText, shortDate, statuses, tripCalendarLink, tripStatus, useScheduledTrips, useTrips } from "../travel-client";
import { GuestAction, Icon } from "../travel-components";
import CalendarViews, { tripListHref } from "./calendar-views";

export default function TripList({ editId, places }) {
  const { token, trips, setTrips, loading, error } = useTrips();
  const scheduled = useScheduledTrips(token);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [action, setAction] = useState(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const dialog = useRef(null);
  const openedEdit = useRef(null);
  const today = dayValue(new Date());
  const allTrips = [...trips, ...scheduled.trips];
  const next = allTrips.filter((trip) => tripStatus(trip, today) === "upcoming").sort((a, b) => a.start_date.localeCompare(b.start_date))[0];
  const cover = places[next?.itinerary?.destination] || Object.values(places).find(p=>p.name===next?.destination);
  const totalBudget = allTrips.reduce((sum, trip) => sum + (trip.itinerary?.budget?.total ?? trip.budget ?? 0), 0);
  const hits = allTrips.filter((trip) => (!filter || tripStatus(trip, today) === filter)
    && searchText(`${trip.name} ${trip.destination}`).includes(searchText(query.trim())));

  useEffect(() => {
    if (action && !dialog.current.open) dialog.current.showModal();
  }, [action]);

  useEffect(() => {
    if (!editId || loading || scheduled.loading || editId === openedEdit.current) return;
    const trip = trips.find((item) => String(item.id) === editId);
    if (!trip) return;
    openedEdit.current = editId;
    setAction({ kind: "edit", trip });
  }, [editId, loading, scheduled.loading, trips]);

  function open(kind, trip = null) {
    setActionError("");
    setAction({ kind, trip });
  }

  async function save(event) {
    event.preventDefault();
    const trip = action.trip;
    const removing = action.kind === "delete";
    const payload = removing ? undefined : Object.fromEntries(new FormData(event.currentTarget));
    if (payload) {
      payload.budget = Number(payload.budget);
      if (payload.end_date < payload.start_date || !Number.isFinite(payload.budget) || payload.budget <= 0) {
        setActionError("Kiểm tra lại khoảng ngày và nhập ngân sách lớn hơn 0.");
        return;
      }
    }
    setBusy(true);
    setActionError("");
    try {
      const changed = await request(`/trips/${trip.id}`, {
        method: removing ? "DELETE" : "PUT",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: payload ? JSON.stringify(payload) : undefined,
      });
      setTrips((current) => removing ? current.filter((item) => item.id !== trip.id)
        : current.map((item) => item.id === trip.id ? changed : item));
      dialog.current.close();
    } catch (failure) {
      setActionError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  const selected = action?.trip;
  return <main className="section-page journeys-page">
    <header className="section-heading">
      <div><h1>Lịch chuyến đi</h1></div>
      {token && <a className="button button-primary" href="/?panel=plan"><Icon name="plus" />Lập lịch trình bằng AI</a>}
    </header>
    <CalendarViews view="trips" />

    {loading || scheduled.loading ? <p role="status">Đang tải chuyến đi…</p>
      : !token ? <div className="journeys-guest"><GuestAction next={tripListHref}>Đăng nhập để quản lý các chuyến đi của bạn.</GuestAction></div> : <>
      {error && <p role="alert" className="section-alert">{error}</p>}
      {scheduled.error && <p role="alert" className="section-alert">Không tải được lịch trình đã lưu. {scheduled.error}</p>}
      <section className="journey-focus" aria-label="Tóm tắt chuyến đi">
        <div className="journey-next">
          {cover && <img src={cover.photo.url} alt=""/>}
          <span><Icon name="calendar" /> Khởi hành tiếp theo</span>
          <h2>{next?.name || "Chưa lên lịch khởi hành"}</h2>
          {next ? <><p>{next.destination} · {shortDate.format(dateAt(next.start_date))}</p>
            <a href={tripCalendarLink(next)}>Xem lịch chuyến đi <Icon name="arrow" /></a></> : <a href="/#regions">Khám phá điểm đến <Icon name="arrow" /></a>}
        </div>
        <dl className="journey-metrics">
          <div><dt><Icon name="case" />Tất cả chuyến đi</dt><dd>{allTrips.length}</dd></div>
          <div><dt><Icon name="wallet" />Dự trù đã tính</dt><dd>{totalBudget > 0 ? money.format(totalBudget) : "—"}</dd></div>
        </dl>
      </section>
      <section className="journey-list" aria-labelledby="journey-list-title">
        <h2 id="journey-list-title">Danh sách chuyến đi</h2>
        <div className="journey-toolbar"><div className="filter-chips" aria-label="Trạng thái chuyến đi">
          {[["", "Tất cả"], ...Object.entries(statuses)].map(([status, label]) => <button type="button" key={label} aria-pressed={filter === status} onClick={() => setFilter(status)}>{label}</button>)}
        </div><label className="section-search"><Icon name="search" /><input type="search" aria-label="Tìm chuyến đi" placeholder="Tìm chuyến đi" value={query} onChange={(event) => setQuery(event.target.value)} /></label></div>
        {hits.length === 0 && !error && !scheduled.error && <div className="section-empty"><Icon name="case" /><p>{allTrips.length ? "Không tìm thấy chuyến phù hợp." : "Bạn chưa có chuyến đi nào."}</p></div>}
        <div className="journey-cards">{hits.map((trip) => {
          const status = tripStatus(trip, today);
          const start = dateAt(trip.start_date);
          return <article key={trip.id} className="journey-row">
            <div className="journey-card-heading">
              <time className="journey-date" dateTime={trip.start_date}><strong>{start.getDate()}</strong><small>THÁNG {start.getMonth() + 1}</small></time>
              <span className="trip-status" data-status={status}>{statuses[status]}</span>
            </div>
            <div className="journey-copy">
              <h3>{trip.itinerary
                ? <a href={`/?panel=plan&itinerary=${encodeURIComponent(trip.itinerary.id)}`}>{trip.name}</a>
                : trip.name}</h3>
              {!trip.itinerary && <p><Icon name="pin" />{trip.origin ? `${trip.origin} → ` : ""}{trip.destination}</p>}
              <p><Icon name="calendar" />{shortDate.format(start)} – {shortDate.format(dateAt(trip.end_date))}</p>
              {trip.note && <p className="journey-note">{trip.note}</p>}
            </div>
            <footer className="journey-card-footer">
              {trip.itinerary ? <>
                <div className="journey-budget"><span>{trip.itinerary.budget?.intercity != null ? "Chi phí cả chuyến" : "Tạm tính · chưa có khứ hồi riêng"}</span>
                  <strong>{trip.itinerary.budget?.total > 0 ? money.format(trip.itinerary.budget.total) : "Chưa có ước tính"}</strong>
                </div>
                <div className="journey-buttons">
                  <a className="icon-button" href={`/?panel=plan&itinerary=${encodeURIComponent(trip.itinerary.id)}#trip-budget`} aria-label={`Chỉnh chi phí cho ${trip.name}`} title="Chỉnh chi phí"><Icon name="wallet" /></a>
                  <a className="icon-button" href={tripCalendarLink(trip)} aria-label={`Xem ${trip.destination} trên lịch chuyến đi`}><Icon name="calendar" /></a>
                </div>
              </> : <>
                <div className="journey-budget"><span>Ngân sách</span><strong>{money.format(trip.budget)}</strong></div>
                <div className="journey-buttons">
                  <a className="icon-button" href={tripCalendarLink(trip)} aria-label={`Xem ${trip.name} trên lịch chuyến đi`}><Icon name="calendar" /></a>
                  <button type="button" className="icon-button" aria-label={`Sửa ${trip.name}`} onClick={() => open("edit", trip)}><Icon name="edit" /></button>
                  <button type="button" className="icon-button journey-delete" aria-label={`Xóa ${trip.name}`} onClick={() => open("delete", trip)}><Icon name="trash" /></button></div>
              </>}
            </footer>
          </article>;
        })}</div>
      </section>
    </>}

    <dialog ref={dialog} aria-labelledby="journey-dialog-title" onClose={() => setAction(null)} onCancel={(event) => { if (busy) event.preventDefault(); }}>
      {action && <form key={`${action.kind}-${selected.id}`} onSubmit={save}>
        <div className="dialog-heading"><h2 id="journey-dialog-title">{action.kind === "delete" ? "Xóa chuyến đi" : "Sửa chuyến đi"}</h2><button className="icon-button" type="button" aria-label="Đóng" disabled={busy} onClick={() => dialog.current.close()}><Icon name="close" /></button></div>
        {action.kind === "delete" ? <p>Xóa chuyến <strong>{selected.name}</strong>?</p> : <>
          <label>Tên chuyến đi<input name="name" required minLength={3} maxLength={100} defaultValue={selected?.name} /></label>
          <div className="date-fields"><label>Nơi khởi hành<input name="origin" maxLength={120} defaultValue={selected?.origin} /></label><label>Điểm đến<input name="destination" required maxLength={120} defaultValue={selected?.destination} /></label></div>
          <div className="date-fields"><label>Khởi hành<input name="start_date" type="date" required defaultValue={selected?.start_date || today} /></label><label>Kết thúc<input name="end_date" type="date" required defaultValue={selected?.end_date || today} /></label></div>
          <label>Ngân sách (VND)<input name="budget" type="number" min="0.01" step="any" required defaultValue={selected?.budget} /></label>
          <label>Ghi chú<textarea name="note" rows={2} maxLength={500} defaultValue={selected?.note} /></label>
        </>}
        {actionError && <p className="form-error" role="alert">{actionError}</p>}
        <div className="dialog-actions"><button className="button button-outline" type="button" disabled={busy} onClick={() => dialog.current.close()}>Hủy</button><button className={`button ${action.kind === "delete" ? "button-danger" : "button-primary"}`} disabled={busy}>{action.kind === "delete" ? "Xóa" : "Lưu chuyến đi"}</button></div>
      </form>}
    </dialog>
  </main>;
}
