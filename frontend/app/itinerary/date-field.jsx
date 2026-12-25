import { Fragment, useRef } from "react";
import { Icon } from "../travel-components";
import { utcDayValue } from "../travel-client";

export function parseDateInput(text) {
  const match = /^(\d{2})(\/?)(\d{2})\2(\d{4})$/.exec(text.trim());
  if (!match) return "";
  const [, day, , month, year] = match;
  const iso = `${year}-${month}-${day}`;
  const timestamp = Date.parse(iso);
  return year !== "0000" && Number.isFinite(timestamp) && utcDayValue(timestamp) === iso ? iso : "";
}

export function formatDateInput(iso) {
  return iso ? iso.split("-").reverse().join("/") : "";
}

const segments = [
  { label: "ngày", placeholder: "DD", length: 2 },
  { label: "tháng", placeholder: "MM", length: 2 },
  { label: "năm", placeholder: "YYYY", length: 4 },
];

export default function DateField({ id, label, value, onChange, disabled, min }) {
  const iso = parseDateInput(value);
  const inputs = useRef([]);
  const parts = value.split("/");

  function editPart(index, text) {
    const limit = segments[index].length;
    const digits = text.replace(/\D/g, "").slice(0, limit);
    const nextParts = segments.map((_, partIndex) => partIndex === index ? digits : parts[partIndex] || "");
    onChange(nextParts.some(Boolean) ? nextParts.join("/") : "");

    const previous = parts[index] || "";
    if (previous.length < limit && digits.length === limit && inputs.current[index + 1]) {
      inputs.current[index + 1].focus();
      inputs.current[index + 1].select();
    }
  }

  function pasteDate(event) {
    const match = /^(\d{2})([/.-]?)(\d{2})\2(\d{4})$/.exec(event.clipboardData.getData("text").trim());
    if (!match) return;
    event.preventDefault();
    onChange(`${match[1]}/${match[3]}/${match[4]}`);
  }

  return <div className="planner-date-field">
    <label id={`${id}-label`} htmlFor={id}>{label}</label>
    <div className="planner-date-control" role="group" aria-labelledby={`${id}-label`}>
      {segments.map((segment, index) => <Fragment key={segment.label}>
        {index > 0 && <span className="planner-date-separator" aria-hidden="true">/</span>}
        <input id={index === 0 ? id : `${id}-${index}`} ref={(element) => { inputs.current[index] = element; }}
          className="planner-date-part" aria-label={`${label} – ${segment.label}`} type="text"
          inputMode="numeric" maxLength={segment.length} placeholder={segment.placeholder} autoComplete="off"
          value={parts[index] || ""} required disabled={disabled}
          onChange={(event) => editPart(index, event.currentTarget.value)} onPaste={pasteDate}
          onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }} />
      </Fragment>)}
      <span className="planner-date-picker">
        <Icon name="calendar" />
        <input type="date" aria-label={`Chọn ${label.toLocaleLowerCase("vi")} trên lịch`} value={iso} min={min}
          disabled={disabled} onChange={(event) => onChange(formatDateInput(event.target.value))} />
      </span>
    </div>
  </div>;
}
