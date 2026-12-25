import { useEffect, useRef } from "react";
import { money } from "../travel-client";
import { Icon } from "../travel-components";

const costFields = [
  ["lodging", "Chỗ ở · cả nhóm/đêm"],
  ["meals", "Ăn uống · mỗi người/ngày"],
  ["transport", "Đi lại tại điểm đến · mỗi người"],
  ["activities", "Vé và hoạt động · mỗi người/cả chuyến"],
  ["limit", "Ngân sách tối đa · cả nhóm"],
];

const transportModes = {
  flight: "Máy bay",
  car: "Ô tô riêng",
  coach: "Xe khách / limousine",
  train: "Tàu hỏa",
};

export function readDestinationBudget(destination) {
  try {
    const saved = new Map(JSON.parse(localStorage.getItem("smart-travel-destination-budgets") || "[]"));
    return saved.get(destination) || {};
  } catch {
    return {};
  }
}

export function budgetInputs(values = {}) {
  const costs = Object.fromEntries(costFields
    .filter(([key]) => values[key] != null && values[key] !== "")
    .map(([key]) => [key, Number(values[key])]));
  const people = Number(values.people ?? 1);
  if (values.intercity != null && values.intercity !== "") costs.intercity = Number(values.intercity);
  if (values.origin?.trim()) costs.origin = values.origin.trim();
  if (values.transport_mode) costs.transport_mode = values.transport_mode;
  return people !== 1 || Object.keys(costs).length > 0 ? { people, ...costs } : null;
}

export function editableBudget(budget) {
  if (!budget) return {};
  return {
    people: budget.people,
    ...Object.fromEntries([...costFields.map(([key]) => key), "origin", "transport_mode", "intercity"].flatMap((key) =>
      budget.estimated_fields?.includes(key) || (key === "limit" && !budget.limit) ? [] : [[key, budget[key]]])),
  };
}

export function BudgetSummary({ budget, days, destination }) {
  const hasDays = Number.isInteger(days) && days > 0;
  const estimated = budget.estimated_fields || [];
  const mode = transportModes[budget.transport_mode];
  const hasReturnFare = budget.intercity != null;
  const rows = hasDays ? [
    ["lodging", "Chỗ ở", `${days - 1} đêm × ${money.format(budget.lodging)}/đêm`, (days - 1) * budget.lodging],
    ["meals", "Ăn uống", `${budget.people} người × ${days} ngày × ${money.format(budget.meals)}`, days * budget.people * budget.meals],
    ["transport", "Đi lại tại điểm đến", `${budget.people} người × ${money.format(budget.transport)}/chuyến`, budget.people * budget.transport],
    ["activities", "Vé và hoạt động", `${budget.people} người × ${money.format(budget.activities)}/chuyến`, budget.people * budget.activities],
  ] : [];
  if (hasDays && budget.intercity != null) {
    rows.push(["intercity", "Khứ hồi", `${budget.people} người × ${money.format(budget.intercity)}`, budget.people * budget.intercity]);
  }
  return <div className="planner-budget-summary">
    {(budget.origin || mode) && <p className="planner-budget-route">
      {budget.origin && destination ? `${budget.origin} → ${destination}` : budget.origin}
      {mode && <> · {mode}{estimated.includes("transport_mode") ? " (đề xuất)" : ""}</>}
    </p>}
    {budget.total > 0 && <dl className="planner-budget-totals">
      <div><dt>{hasReturnFare ? "Tổng dự trù cả chuyến" : "Tạm tính · chưa có giá khứ hồi riêng"}</dt><dd>{money.format(budget.total)}</dd></div>
      <div><dt>Mỗi người</dt><dd>{money.format(budget.per_person)}</dd></div>
    </dl>}
    {rows.length > 0 && budget.total > 0 && <dl className="planner-budget-breakdown">{rows.map(([key, label, calculation, total]) =>
      <div key={key}>
        <dt>{label}<small>{calculation} · {estimated.includes(key) ? "Tham khảo" : "Bạn nhập"}</small></dt>
        <dd>{money.format(total)}</dd>
      </div>)}</dl>}
    {budget.air_sources?.map(s=><p key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.label} ↗</a> · {s.note}</p>)}
    {budget.air_sources?.length>0 && <p>Giá phổ thông tham khảo, có thể thay đổi khi đặt. Chưa tính hành lý mua thêm và đưa đón sân bay.</p>}
    {!hasReturnFare && <p>{budget.origin ? "Thêm giá vé khứ hồi hoặc chi phí ô tô để tính đủ cả chặng đi và về."
      : "Thêm nơi khởi hành để tra mức khứ hồi tham khảo nếu tuyến có dữ liệu."}</p>}
    {budget.limit > 0 && <p data-over={budget.total > budget.limit}>
      {budget.total === 0 ? `Mức dự trù ${money.format(budget.limit)}`
        : budget.total > budget.limit ? `Vượt dự trù ${money.format(budget.total - budget.limit)}`
          : !hasReturnFare ? `Còn ${money.format(budget.limit - budget.total)} trước khi cộng khứ hồi`
            : budget.total < budget.limit ? `Còn dư ${money.format(budget.limit - budget.total)}` : "Vừa đủ mức dự trù"}
    </p>}
    {budget.sources?.length > 0 && <details className="planner-budget-sources">
      <summary>Nguồn và cách tính</summary>
      <ul>{budget.sources.map(({ label, note, source, url }) => <li key={label}>
        <strong>{label}</strong>
        <p>{note}</p>
        {url && <a href={url} target="_blank" rel="noreferrer">{source}</a>}
      </li>)}</ul>
    </details>}
  </div>;
}

export default function TripBudget({ days, values, estimate, onChange, disabled }) {
  const details = useRef(null);
  const budgetSection = useRef(null);
  useEffect(() => {
    if (window.location.hash !== "#trip-budget") return;
    details.current.open = true;
    budgetSection.current.scrollIntoView({ block: "nearest" });
  }, []);
  const costs = budgetInputs(values);
  const validDays = Number.isInteger(days) && days >= 1 && days <= 7;
  const complete = costs && costFields.slice(0, -1).every(([key]) => key in costs);
  const total = complete && validDays
    ? (days - 1) * costs.lodging + costs.people * (days * costs.meals + costs.transport + costs.activities + (costs.intercity || 0))
    : 0;
  return <div id="trip-budget" className="planner-budget-section" ref={budgetSection}>
    <label>Nơi khởi hành
      <input type="text" maxLength={120} placeholder="Ví dụ Hà Nội" value={values.origin ?? ""} disabled={disabled}
        onChange={(event) => onChange("origin", event.target.value)} />
    </label>
    <details ref={details} className="planner-budget">
    <summary><Icon name="wallet" />Ngân sách chuyến đi
      {(total > 0 || (!complete && estimate?.total > 0)) && <strong>{money.format(complete ? total : estimate.total)}</strong>}
    </summary>
    <p>Để trống các khoản cần tự dự trù. Chỗ ở tính theo {validDays ? `${days - 1} đêm` : "số đêm giữa ngày đi và ngày về"}.</p>
    <div className="planner-budget-fields">
      <label>Số người
        <input type="number" min="1" max="100" required value={values.people ?? 1} disabled={disabled}
          onChange={(event) => onChange("people", event.target.value)} />
      </label>
      {costFields.map(([key, label]) => <label key={key}>{label}
        <input type="number" min="0" max="1000000000"
          placeholder={estimate?.[key] ? String(estimate[key]) : key === "limit" ? "Tùy chọn" : "Tự dự trù"}
          inputMode="numeric" disabled={disabled}
          value={values[key] ?? ""} onChange={(event) => onChange(key, event.target.value)} />
      </label>)}
    </div>
    <fieldset className="planner-transport-fields" disabled={disabled}>
      <legend>Phương tiện đến điểm đến</legend>
      {values.transport_mode==="flight" && <p>Nhập nơi khởi hành và để trống giá khứ hồi để tra Vietnam Airlines khi lập lịch. Chỉ cộng giá khi có đủ hai chiều đúng ngày. Chưa gồm hành lý mua thêm và đưa đón sân bay.</p>}
      <div className="planner-budget-fields">
        <label>Phương tiện
          <select value={values.transport_mode ?? ""} onChange={(event) => onChange("transport_mode", event.target.value)}>
            <option value="">Tự đề xuất theo tuyến</option>
            {Object.entries(transportModes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label>Chi phí khứ hồi · mỗi người
          <input type="number" min="0" max="1000000000" inputMode="numeric" placeholder={estimate?.intercity ? String(estimate.intercity) : "Nhập nếu đã biết giá"}
            value={values.intercity ?? ""} onChange={(event) => onChange("intercity", event.target.value)} />
        </label>
      </div>
    </fieldset>
    {complete && validDays && costs.people > 0 && (total > 0 || costs.limit > 0) && <BudgetSummary days={days} budget={{
      ...costs, total, per_person: Math.round(total / costs.people),
    }} />}
    </details>
  </div>;
}
