"use client";

import { useEffect, useState } from "react";

export const tokenKey = "smart-travel-token";
export const favoritesKey = "smart-travel-favorites";
export const money = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 2 });
export const shortDate = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short" });
export const statuses = { upcoming: "Sắp tới", ongoing: "Đang đi", past: "Đã kết thúc" };

export const dayValue = (date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()]
  .map((part, index) => String(part).padStart(index ? 2 : 4, "0")).join("-");
export const dateAt = (day) => new Date(`${day}T12:00:00`);
export const calendarDayMs = 86_400_000;
export const utcDayValue = (timestamp) => new Date(timestamp).toISOString().split("T")[0];

export function tripStatus(trip, day = dayValue(new Date())) {
  if (trip.start_date > day) return "upcoming";
  return trip.end_date < day ? "past" : "ongoing";
}

export function searchText(value) {
  return value.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").replaceAll("đ", "d");
}

function withoutRepeatedStops(turn) {
  if (!turn?.plan?.days) return turn;
  const seen = new Set();
  const days = turn.plan.days.map((day) => ({
    ...day,
    activities: day.activities.filter(({ place }) => {
      const key = place.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("vi");
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }),
  }));
  return { ...turn, plan: { ...turn.plan, days } };
}

export async function request(path, options = {}) {
  const response = await fetch(path, { cache: "no-store", ...options });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    const detail = typeof data?.detail === "string" ? data.detail : "Không tải được dữ liệu. Vui lòng thử lại.";
    throw new Error(response.status === 401 && path !== "/auth/login" ? "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." : detail);
  }
  if (path === "/itineraries" || path.startsWith("/itineraries?")) {
    return Array.isArray(data.turns) ? { ...data, turns: data.turns.map(withoutRepeatedStops) } : withoutRepeatedStops(data);
  }
  return data;
}

export function tripCalendarLink(trip) {
  const params = new URLSearchParams({ date: trip.start_date });
  if (trip.itinerary) params.set("itinerary", trip.itinerary.id);
  else if (trip.id != null) params.set("trip", trip.id);
  return `/?panel=calendar&${params}`;
}

export function useScheduledTrips(token, weekStart) {
  const [result, setResult] = useState(null);
  const query = weekStart === undefined ? "scheduled=true" : weekStart && `week_start=${encodeURIComponent(weekStart)}`;

  useEffect(() => {
    if (!token || !query) return;
    const controller = new AbortController();
    request(`/itineraries?${query}`, {
      headers: { Authorization: `Bearer ${token}` }, signal: controller.signal,
    }).then(({ turns }) => {
      if (!controller.signal.aborted) {
        setResult({ query, trips: turns.map((turn) => ({
          id: `itinerary:${turn.id}`, name: turn.destination_name, destination: turn.destination_name,
          start_date: turn.start_date, end_date: turn.end_date, itinerary: turn,
        })) });
      }
    }).catch((failure) => {
      if (!controller.signal.aborted) setResult({ query, error: failure.message });
    });
    return () => controller.abort();
  }, [token, query]);

  const current = result?.query === query ? result : null;
  return { trips: current?.trips || [], loading: Boolean(token && query && !current), error: current?.error };
}

export function useTrips() {
  const [token, setToken] = useState(null);
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const stored = sessionStorage.getItem(tokenKey) || "";
    setToken(stored);
    const controller = new AbortController();
    async function load() {
      if (!stored) { setLoading(false); return; }
      const loaded = [];
      try {
        for (let skip = 0; ; skip += 100) {
          const page = await request(`/trips?skip=${skip}&limit=100`, {
            headers: { Authorization: `Bearer ${stored}` }, signal: controller.signal,
          });
          loaded.push(...page);
          if (page.length < 100) break;
        }
        if (!controller.signal.aborted) setTrips(loaded);
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, []);

  return { token, trips, setTrips, loading, error };
}
