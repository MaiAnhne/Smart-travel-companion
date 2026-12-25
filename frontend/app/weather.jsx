"use client";

import { useEffect, useState } from "react";
import { areas } from "./areas";

const landmarks = {
  "nha-trang": "Vịnh Nha Trang",
  "ha-long": "Vịnh Hạ Long",
  "ta-xua": "Đỉnh Gió",
  "ninh-binh": "Hang Múa",
  "phu-quoc": "Bãi Sao",
  "cao-bang": "Thác Bản Giốc",
  "hoi-an": "Chùa Cầu",
};

export function weatherLocation(id, fallback) {
  return landmarks[id] || fallback;
}

const cache = new Map();
const pending = new Map();
const interval = 15 * 60 * 1000;

function condition(code, day) {
  if (code === 0) return day ? "Trời nắng" : "Trời quang";
  if (code === 1) return "Ít mây";
  if (code === 2) return "Có mây";
  if (code === 3) return "Nhiều mây";
  if ([45,48].includes(code)) return "Sương mù";
  if ([51,53,55,56,57].includes(code)) return "Mưa phùn";
  if ([61,66].includes(code)) return "Mưa nhẹ";
  if (code === 63) return "Mưa vừa";
  if ([65,67].includes(code)) return "Mưa to";
  if ([71,73,75,77,85,86].includes(code)) return "Có tuyết";
  if ([80,81,82].includes(code)) return "Mưa rào";
  if (code === 95) return "Mưa dông";
  if ([96,99].includes(code)) return "Dông kèm mưa đá";
  return "";
}

function readWeather(key) {
  if (pending.has(key)) return pending.get(key);
  const [latitude,longitude] = key.split(",");
  const query = new URLSearchParams({
    latitude,longitude,timezone:"Asia/Ho_Chi_Minh",forecast_days:16,
    current:"temperature_2m,weather_code,is_day",
    daily:"temperature_2m_min,temperature_2m_max,precipitation_probability_max,wind_speed_10m_max"
  });
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),12000);
  const task = fetch("https://api.open-meteo.com/v1/forecast?"+query, {
    signal:controller.signal,cache:"no-store",
  }).then(async response=>{
    if (!response.ok) throw Error();
    const {current,daily,current_units} = await response.json();
    const time = Date.parse(current?.time + ":00+07:00");
    const age = Date.now()-time;
    const valid = Number.isFinite(current?.temperature_2m) && current_units?.temperature_2m==="°C"
      && age >= -60000 && age < 2*interval;
    const data = {
      key, daily, current:valid ? current : null,
      expires: valid && age < interval ? time+interval+5000 : Date.now()+60000,
      failed: !valid
    };
    cache.set(key,data);
    return data;
  }).catch(()=>{
    const data = {key,failed:true,expires:Date.now()+60000};
    cache.set(key,data);
    return data;
  }).finally(()=>{
    clearTimeout(timer);
    pending.delete(key);
  });
  pending.set(key,task);
  return task;
}

export function useWeather(location, enabled=true) {
  const key = areas[location]?.join(",");
  const [result,setResult] = useState(null);
  const [attempt,setAttempt] = useState(0);
  useEffect(()=>{
    if (!enabled || !key) return;
    let active=true, timer;
    async function sync() {
      clearTimeout(timer);
      if (document.hidden) return;
      let data=cache.get(key);
      if (!data || data.expires<=Date.now()) {
        setResult(null);
        data=await readWeather(key);
      }
      if (!active) return;
      setResult(data);
      clearTimeout(timer);
      timer=setTimeout(sync,Math.max(1000,data.expires-Date.now()));
    }
    sync();
    document.addEventListener("visibilitychange",sync);
    window.addEventListener("online",sync);
    return ()=>{
      active=false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange",sync);
      window.removeEventListener("online",sync);
    };
  },[key,enabled,attempt]);
  const data = result?.key===key && result.expires>Date.now() ? result : null;
  return {data,retry:()=>{cache.delete(key);setAttempt(n=>n+1);}};
}

export function CurrentWeather({data}) {
  const current=data?.current;
  if (!current) return <span>{data?.failed ? "Chưa có thời tiết hiện tại" : "Đang cập nhật thời tiết…"}</span>;
  const label=condition(current.weather_code,current.is_day);
  return <>
    <span><b>{current.temperature_2m.toLocaleString("vi-VN")} °C</b>{label && " · "+label}</span>
    <time dateTime={current.time+":00+07:00"}>{current.time.slice(11)} GMT+7 · Open-Meteo</time>
  </>;
}
