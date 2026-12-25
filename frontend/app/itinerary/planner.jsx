"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { calendarDayMs, request, tokenKey } from "../travel-client";
import { Icon, Landscape, PhotoCredit } from "../travel-components";
import Guide from "../route-guide";

import DaySchedule from "./day-schedule";
import DateField, { formatDateInput, parseDateInput } from "./date-field";
import { destinationTaglines } from "./destination-taglines";
import PdfDownload from "./pdf-download";
import TripBudget, { BudgetSummary, budgetInputs, editableBudget, readDestinationBudget } from "./trip-budget";

function historyDates(turn) {
  if (!turn.start_date) return "Chưa chọn ngày đi";
  const start = formatDateInput(turn.start_date);
  return turn.end_date && turn.end_date !== turn.start_date
    ? `${start} – ${formatDateInput(turn.end_date)}`
    : start;
}

export default function Planner({ initialDestination, initialDate }) {
  const [suggestions, setSuggestions] = useState([]);
  const [place, setPlace] = useState(null);
  const [query, setQuery] = useState("");
  const [suggesting, setSuggesting] = useState(false);
  const [highlighted, setHighlighted] = useState(-1);
  const [token, setToken] = useState("");
  const [history, setHistory] = useState([]);
  const [active, setActive] = useState(null);
  const [startText, setStartText] = useState(formatDateInput(initialDate));
  const [endText, setEndText] = useState("");
  const [preferences, setPreferences] = useState("");
  const [budgetValues, setBudgetValues] = useState({});
  const [error, setError] = useState("");
  const [searchError, setSearchError] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [searching, setSearching] = useState(false);
  const [pendingAction, setPendingAction] = useState("");
  const working = Boolean(pendingAction);
  const searchController = useRef(null);
  const popupOpen = suggesting && suggestions.length > 0;
  const destination = place?.id;
  const startDate = parseDateInput(startText);
  const endDate = parseDateInput(endText);
  const days = (Date.parse(endDate) - Date.parse(startDate)) / calendarDayMs + 1;
  const sameDestination = active && (destination ? active.destination === destination : query === active.destination_name);
  const samePreferences = active && preferences.trim() === (active.preferences || "");
  const sameDates = active && (startDate || startText.trim()) === (active.start_date || "")
    && (endDate || endText.trim()) === (active.end_date || "");
  const visiblePlan = !working && sameDestination && samePreferences && sameDates ? active : null;
  const canReschedule = sameDestination && samePreferences && startDate && days === active.requested_days && active.start_date !== startDate;
  const budget = budgetInputs(budgetValues);
  const budgetChanged = JSON.stringify(budget) !== JSON.stringify(budgetInputs(editableBudget(active?.budget)));
  const hasTimeRanges = visiblePlan?.plan.days.some((day) => day.activities.some((activity) => activity.end_time));
  const plannerPath = destination ? `/?panel=plan&destination=${encodeURIComponent(destination)}`
    : typeof window !== "undefined" && new URLSearchParams(window.location.search).has("itinerary")
      ? "/" + window.location.search + window.location.hash : "/?panel=plan";

  useEffect(() => {
    const controller = new AbortController();
    const storedToken = sessionStorage.getItem(tokenKey) || "";
    setToken(storedToken);
    if (storedToken) {
      request("/itineraries", { headers: { Authorization: `Bearer ${storedToken}` }, signal: controller.signal })
        .then(({ turns }) => setHistory(turns))
        .catch((failure) => { if (!controller.signal.aborted) setHistoryError(failure.message); });
    }
    return () => {
      controller.abort();
      searchController.current?.abort();
    };
  }, []);

  const loadPlaces = useCallback(async (value, preferred, prefillBudget = false) => {
    searchController.current?.abort();
    const controller = new AbortController();
    searchController.current = controller;
    setSearchError("");
    setSearching(true);
    try {
      const { places: results } = await request(`/destinations?q=${encodeURIComponent(value.trim())}`, { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (preferred) {
        const previous = results.find((item) => item.id === preferred);
        if (previous) {
          setPlace(previous);
          setQuery(previous.name);
          if (prefillBudget) setBudgetValues(readDestinationBudget(preferred));
        }
        else setSearchError("Điểm đến này đã thay đổi. Hãy tìm lại trong danh mục.");
      } else {
        setSuggestions(results);
        setHighlighted(-1);
      }
    } catch (failure) {
      if (!controller.signal.aborted) {
        setSuggestions([]);
        setSearchError(failure.message);
      }
    } finally {
      if (!controller.signal.aborted) setSearching(false);
    }
  }, []);

  const openTurn = useCallback((turn) => {
    setActive(turn);
    setSuggesting(false);
    setHighlighted(-1);
    setQuery(turn.destination_name);
    setPlace(null);
    setStartText(formatDateInput(turn.start_date));
    setEndText(formatDateInput(turn.end_date));
    setPreferences(turn.preferences || "");
    setBudgetValues(editableBudget(turn.budget));
    setError("");
    loadPlaces(turn.destination_name, turn.destination);
  }, [loadPlaces]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requested = params.get("itinerary");
    const preferred = initialDestination || params.get("destination");
    if (!requested) {
      if (preferred) loadPlaces("", preferred, true);
      return;
    }
    if (!token) return;
    const controller = new AbortController();
    request(`/itineraries?itinerary_id=${encodeURIComponent(requested)}`, {
      headers: { Authorization: `Bearer ${token}` }, signal: controller.signal,
    }).then(({ turns }) => {
      if (!controller.signal.aborted && turns.length) openTurn(turns[0]);
    }).catch((failure) => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, [loadPlaces, openTurn, token, initialDestination]);

  useEffect(() => {
    if (!suggesting || !query.trim()) return;
    const timer = setTimeout(() => loadPlaces(query), 180);
    return () => clearTimeout(timer);
  }, [suggesting, query, loadPlaces]);

  function closeSuggestions() {
    setSuggesting(false);
    setHighlighted(-1);
    searchController.current?.abort();
    setSearching(false);
  }

  function updateQuery(value) {
    closeSuggestions();
    setQuery(value);
    setPlace(null);
    setSuggestions([]);
    setError("");
    setSearchError("");
    if (value.trim()) {
      setSuggesting(true);
      setSearching(true);
    }
  }

  function choosePlace(selected) {
    closeSuggestions();
    setQuery(selected.name);
    setPlace(selected);
    setBudgetValues(readDestinationBudget(selected.id));
    setError("");
  }

  function startNewPlan() {
    closeSuggestions();
    setActive(null);
    setPlace(null);
    setQuery("");
    setStartText("");
    setEndText("");
    setPreferences("");
    setBudgetValues({});
    setError("");
    setSearchError("");
  }

  function onSearchKey(event) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape" && suggesting) {
      event.preventDefault();
      closeSuggestions();
    }
    if (!popupOpen) return;
    if (event.key === "Enter") {
      event.preventDefault();
      choosePlace(suggestions[Math.max(highlighted, 0)]);
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const last = suggestions.length - 1;
      const index = event.key === "ArrowDown" ? (highlighted >= last ? 0 : highlighted + 1)
        : (highlighted <= 0 ? last : highlighted - 1);
      setHighlighted(index);
      document.getElementById(`suggestion-${suggestions[index].id}`)?.scrollIntoView({ block: "nearest" });
    }
  }

  async function saveItinerary(method, payload) {
    const action = method === "PATCH" ? "schedule" : "ai";
    setPendingAction(action);
    setError("");
    try {
      const result = await request("/itineraries", {
        method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });
      setActive(result);
      setBudgetValues(editableBudget(result.budget));
      setHistory((turns) => method === "PATCH" ? turns.map((turn) => turn.id === result.id ? result : turn)
        : [result, ...turns].slice(0, 20));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setPendingAction("");
    }
  }

  function plan(event) {
    event.preventDefault();
    if (!token || !destination || working || searching) return;
    if (!startDate || !endDate) {
      const label = !startDate ? "Ngày khởi hành" : "Ngày kết thúc";
      const value = !startDate ? startText : endText;
      setError(value.length === 10 ? `${label} không tồn tại. Hãy kiểm tra lại ngày, tháng và năm.`
        : `${label} cần đủ 8 chữ số, ví dụ 28022027.`);
      return;
    }
    if (days < 1 || days > 7) {
      setError("Ngày kết thúc phải từ ngày khởi hành trở đi. Lịch trình hỗ trợ từ 1 đến 7 ngày.");
      return;
    }
    saveItinerary("POST", { destination, days, preferences, start_date: startDate, budget,
      thread_id: active?.destination === destination ? active.thread_id : null });
  }

  return (
    <main className="planner" id="planner">
      <header className="planner-banner">
        <div><h1>Lập lịch trình</h1><p>Chọn điểm đến, khoảng ngày và sở thích để lên lịch tham quan, vui chơi và ăn uống.</p></div>
        <div className="planner-banner-icon"><Icon name="calendar" /></div>
      </header>
      <div className="planner-grid">
        <section className="planner-panel planner-settings" aria-label="Thiết lập chuyến đi">
          <h2><Icon name="pin" />Thiết lập chuyến đi</h2>
          <div className="destination-combobox" onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget) && suggesting) closeSuggestions();
          }}>
            <label htmlFor="destination-search">Tìm điểm đến</label>
            <div className="planner-search">
              <Icon name="search" />
              <input id="destination-search" role="combobox" aria-autocomplete="list" aria-controls="destination-suggestions"
                aria-expanded={popupOpen} aria-activedescendant={popupOpen && highlighted >= 0 ? `suggestion-${suggestions[highlighted].id}` : undefined}
                value={query} autoComplete="off" placeholder="Ví dụ Hà Nội" maxLength={100} disabled={working}
                onChange={(event) => updateQuery(event.target.value)} onKeyDown={onSearchKey}
                onFocus={() => { if (!place && query.trim() && !suggesting) { setSearching(true); setSuggesting(true); } }} />
            </div>
            <ul id="destination-suggestions" role="listbox" aria-label="Điểm đến gợi ý" hidden={!popupOpen}
              onMouseDown={(event) => event.preventDefault()}>
              {suggestions.map((item, index) => <li key={item.id} id={`suggestion-${item.id}`} role="option"
                aria-selected={index === highlighted} onClick={() => choosePlace(item)}>
                <strong>{item.name}</strong><span>{item.province} · {item.category}</span>
              </li>)}
            </ul>
            {searchError && <p role="status" className="planner-error">{searchError}</p>}
            {suggesting && !searching && !suggestions.length && !searchError && <p role="status">Không tìm thấy điểm đến phù hợp.</p>}
          </div>
          <form noValidate onSubmit={plan}>
            <div className="planner-date-fields">
              <DateField id="departure-date" label="Ngày khởi hành" value={startText}
                onChange={(value) => { setStartText(value); setError(""); }} disabled={working} />
              <DateField id="return-date" label="Ngày kết thúc" value={endText}
                onChange={(value) => { setEndText(value); setError(""); }} disabled={working} min={startDate || undefined} />
            </div>
            {place && <figure data-original={place.id===initialDestination}>
              <Landscape photo={place.photo} eager />
              <figcaption>
                <strong>{place.name}</strong>
                <p>{place.description}</p>
                <PhotoCredit photo={place.photo} />
                <a className="planner-guide" href={place.guide_url} target="_blank" rel="noreferrer">Cẩm nang Vietnam.travel <Icon name="arrow" /></a>
              </figcaption>
            </figure>}
            {place && <Guide key={place.id} place={place} date={startDate} days={visiblePlan?.plan.days}/>}
            {!!place?.entertainment?.length && <fieldset className="park-options" disabled={working}>
              <legend>Ưu tiên khu vui chơi</legend>
              {place.entertainment.map(({name})=>{
                const parts=preferences.split(",").map(item=>item.trim()).filter(Boolean);
                const checked=parts.includes(name);
                const next=(checked ? parts.filter(item=>item!==name) : [...parts,name]).join(", ");
                return <button type="button" key={name} aria-pressed={checked} disabled={next.length>400}
                  onClick={()=>setPreferences(next)}>{checked ? "✓ " : "+ "}{name}</button>;
              })}
              <p>Chọn để thêm vào sở thích. Kiểm tra giá vé và giờ hoạt động trước khi đi.</p>
            </fieldset>}
            <label>Sở thích<textarea value={preferences} maxLength={400} rows={3} placeholder="Ví dụ ngắm cảnh, đi bộ nhẹ, khởi hành lúc 9 giờ" disabled={working} onChange={(event) => setPreferences(event.target.value)} /></label>
            <TripBudget days={days} values={budgetValues} estimate={visiblePlan?.budget} disabled={working}
              onChange={(key, value) => setBudgetValues((values) => ({ ...values, [key]: value }))} />
            {token && visiblePlan && budgetChanged && <button type="button" className="button button-outline"
              onClick={(event) => {
                if (event.currentTarget.form.reportValidity()) saveItinerary("PATCH", { id: visiblePlan.id, budget: budget || {} });
              }}>Lưu ngân sách</button>}
            {active && <button className="text-action" type="button" disabled={working} onClick={startNewPlan}>Bắt đầu lịch trình mới</button>}
            {token && canReschedule && <button type="button" className="button button-outline" disabled={working}
              onClick={(event) => {
                if (event.currentTarget.form.reportValidity()) saveItinerary("PATCH", { id: active.id, start_date: startDate, ...(budgetChanged && { budget: budget || {} }) });
              }}>
              {active.start_date ? "Cập nhật ngày trên lịch" : "Thêm vào lịch chuyến đi"}
            </button>}
            {token ? <button type="submit" className="planner-submit" disabled={working || searching || !place}>
                {pendingAction === "ai" ? "Đang lập lịch trình…" : "Lập lịch trình bằng AI"}<Icon name="arrow" />
              </button>
              : <a className="button button-primary planner-login" href={`/?panel=login&next=${encodeURIComponent(plannerPath)}`}>Đăng nhập để lập lịch trình</a>}
          </form>
          {error && <p role="alert" className="planner-error">{error}</p>}
        </section>
        <section className="planner-panel planner-result" aria-labelledby="itinerary-title" aria-live="polite">
          <header className="planner-result-heading">
            <h2 id="itinerary-title">{visiblePlan ? `Lịch trình ${visiblePlan.destination_name}` : "Lịch trình của bạn"}</h2>
            {visiblePlan && <span><Icon name="calendar" />{visiblePlan.requested_days} ngày</span>}
          </header>
          {visiblePlan ? <>
            <p className="planner-status">{destinationTaglines[visiblePlan.destination] || place?.description || `Khám phá ${visiblePlan.destination_name} theo nhịp của bạn.`}</p>
            {visiblePlan.engine === "catalog" && hasTimeRanges && <p className="planner-time-note">Đang hiển thị gợi ý từ danh mục địa phương.</p>}
            {visiblePlan.budget && (visiblePlan.budget.total > 0 || visiblePlan.budget.limit > 0) &&
              <BudgetSummary budget={visiblePlan.budget} days={visiblePlan.requested_days} destination={visiblePlan.destination_name} />}
            {!hasTimeRanges && <p className="planner-status">Đây là lịch trình đã lưu trước đó. Bấm Lập lịch trình để cập nhật khung giờ tham quan và ăn uống.</p>}
            <div className="planner-calendar-actions">
              <PdfDownload itinerary={visiblePlan} />
              {visiblePlan.start_date && <a className="button button-outline" href={`/?panel=calendar&date=${encodeURIComponent(visiblePlan.start_date)}&itinerary=${encodeURIComponent(visiblePlan.id)}`}><Icon name="calendar" />Xem trên lịch chuyến đi</a>}
            </div>
            {!visiblePlan.start_date && <p className="planner-time-note">Chọn khoảng ngày dài {visiblePlan.requested_days} ngày để đưa lịch trình đã lưu vào lịch chuyến đi.</p>}
            <a href={visiblePlan.guide_url} target="_blank" rel="noreferrer">Cẩm nang của điểm đến</a>
            <p className="planner-time-note">Giờ dưới đây là giờ gợi ý để lên kế hoạch. Xem cẩm nang để kiểm tra giờ mở cửa.</p>
            {visiblePlan.plan.days.map((day) => <DaySchedule key={day.day} day={day} startDate={visiblePlan.start_date} />)}
          </> : <div className="planner-empty"><Icon name="pin" /><p>{pendingAction === "ai"
            ? "AI đang xử lý. Nếu chờ quá lâu, lịch trình từ danh mục sẽ tự hiển thị."
            : working ? "Đang xử lý lịch trình…" : "Bấm Lập lịch trình bằng AI để xem kết quả."}</p></div>}
        </section>
        <section className="planner-panel planner-history-panel" aria-labelledby="history-title">
          <h2 id="history-title"><Icon name="clock" />Lịch sử lập kế hoạch</h2>
          {historyError && <p role="status">{historyError}</p>}
          {history.length ? <ul className="planner-history">{history.map((turn) => <li key={turn.id}>
            <button type="button" className="text-action" disabled={working} onClick={() => openTurn(turn)}
              aria-current={visiblePlan?.id === turn.id ? "true" : undefined}>
              <span><strong>{turn.destination_name}</strong><small>{turn.requested_days} ngày · {historyDates(turn)}</small></span>
              <Icon name="chevron-right" />
            </button>
          </li>)}</ul> : !historyError && <p>{token ? "Chưa có lịch trình đã lưu." : "Lịch sử hiển thị sau khi đăng nhập."}</p>}
        </section>
      </div>
    </main>
  );
}
