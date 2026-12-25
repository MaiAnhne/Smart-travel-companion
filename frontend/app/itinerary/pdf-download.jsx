"use client";

import { useState } from "react";
import { request, tokenKey } from "../travel-client";
import { Icon } from "../travel-components";
import { downloadItineraryPdf } from "./itinerary-pdf";

export default function PdfDownload({ itinerary, trip }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!trip && !itinerary?.plan?.days?.length) return null;

  async function download() {
    setBusy(true);
    setError("");
    try {
      const token = sessionStorage.getItem(tokenKey);
      const customer = await request("/auth/me", { headers: { Authorization: `Bearer ${token}` } });
      await downloadItineraryPdf(itinerary ?? trip, customer.full_name);
    } catch {
      setError("Không tải được PDF. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <button type="button" className="icon-button pdf-button" aria-label="Tải lịch trình PDF" title="Tải lịch trình PDF"
      aria-busy={busy} onClick={download} disabled={busy}>
      <Icon name="download" />
    </button>
    {error && <p className="form-error" role="alert">{error}</p>}
  </>;
}
