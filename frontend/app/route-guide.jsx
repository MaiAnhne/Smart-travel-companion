"use client";

import { useEffect, useRef, useState } from "react";
import { CurrentWeather, useWeather, weatherLocation } from "./weather";
import { areas } from "./areas";
import { formatDateInput } from "./itinerary/date-field";
import "./route-guide.css";

const dayMs = 86400000;
const iso = time => new Date(time).toISOString().slice(0,10);
const today = () => iso(Date.now()+7*3600000);

function Forecast({location,date}) {
  const {data:weather,retry}=useWeather(location);
  return <>
    <div className="weather-now">
      <span>Hiện tại · {location}</span>
      <CurrentWeather data={weather}/>
      {weather?.failed && <button type="button" onClick={retry}>Thử lại</button>}
    </div>
    <DailyForecast weather={weather} date={date} retry={retry}/>
  </>;
}

function DailyForecast({weather,date,retry}) {
  const offset = (Date.parse(date)-Date.parse(today()))/dayMs;
  const available = offset>=0 && offset<16;
  if (!date) return <p>Chọn ngày khởi hành để xem dự báo.</p>;
  if (offset<0) return <p>Ngày khởi hành đã qua. Hãy chọn hôm nay hoặc ngày tới.</p>;
  if (!available) return <p>Dự báo có trước tối đa 15 ngày. Xem lại từ {formatDateInput(iso(Date.parse(date)-15*dayMs))}.</p>;
  if (!weather) return <p>Đang tải dự báo…</p>;
  const data=weather.daily;
  const i=data?.time.indexOf(date) ?? -1;
  if (i<0) return <p>Chưa tải được dự báo. <button type="button" onClick={retry}>Thử lại</button></p>;
  const read = (name,unit) => Number.isFinite(data[name]?.[i]) ? Math.round(data[name][i])+unit : "—";
  return <div className="forecast">
    <p>Dự báo cả ngày · {formatDateInput(date)}</p>
    <strong>{read("temperature_2m_min","°")} – {read("temperature_2m_max","°C")}</strong>
    <p>Khả năng mưa cao nhất　{read("precipitation_probability_max","%")}</p>
    <p>Gió mạnh nhất　{read("wind_speed_10m_max"," km/h")}</p>
    <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Dự báo từ Open-Meteo ↗</a>
  </div>;
}

let loading;
function leaflet() {
  if (!loading) loading = new Promise((resolve,reject)=>{
    const css=document.createElement("link");
    css.rel="stylesheet";
    css.href="/dashboard/assets/leaflet.css";
    document.head.append(css);
    const script=document.createElement("script");
    script.src="/dashboard/assets/leaflet.js";
    script.onload=()=>resolve(window.L);
    script.onerror=()=>{loading=null;reject(Error());};
    document.head.append(script);
  });
  return loading;
}

// These stops need separate access, not a continuous driving route.
const separateStops=new Set([
  "Vịnh Nha Trang","Hòn Mun","VinWonders Nha Trang","Vinpearl Harbour Nha Trang",
  "Vịnh Hạ Long","Hang Sửng Sốt","Đảo Ti Tốp","Vịnh Lan Hạ","Cù Lao Xanh",
  "Đảo Bé","Quần đảo An Thới","Sun World Hòn Thơm",
]);

function mapLabel(name,place) {
  const parts=[name];
  for(const part of [place.name,place.province,"Việt Nam"]){
    if(part && !parts.some(text=>text.toLowerCase().includes(part.toLowerCase()))) parts.push(part);
  }
  return parts.join(", ");
}

function RouteMap({names,pointsByName,place}) {
  const canvas=useRef(null);
  const markers=useRef([]);
  const [status,setStatus]=useState("");
  const [offline,setOffline]=useState(false);
  const key=JSON.stringify(names.map(name=>[name,pointsByName[name]]));
  useEffect(()=>{
    let map,observer;
    const controller=new AbortController();
    const signal=controller.signal;
    const entries=JSON.parse(key);
    const stops=entries.map(([name])=>name);
    const points=entries.map(([,point])=>point);
    setOffline(false);
    setStatus(points.length>1 ? "Nét đứt nối các điểm theo thứ tự tham quan." : "");
    leaflet().then(async L=>{
      if(signal.aborted) return;
      map=L.map(canvas.current,{scrollWheelZoom:false});
      observer=new ResizeObserver(()=>map.invalidateSize());
      observer.observe(canvas.current);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{
        maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      }).on("tileerror",()=>setOffline(true)).addTo(map);
      const fit=line=>map.fitBounds(line.getBounds(),{padding:[32,32],maxZoom:14});
      const line=L.polyline(points,{color:"#184b42",weight:4,dashArray:"6 9"}).addTo(map);
      fit(line);
      markers.current=points.map((point,i)=>{
        const icon=L.divIcon({className:"stop-number",html:String(i+1),iconSize:[30,30]});
        const label=document.createElement("span");
        label.textContent=stops[i];
        return L.marker(point,{icon,title:stops[i]}).bindPopup(label).addTo(map);
      });
      if(points.length<2 || stops.some(name=>separateStops.has(name))) return;
      const coords=points.map(([lat,lng])=>lng+","+lat).join(";");
      try {
        const response=await fetch("https://router.project-osrm.org/route/v1/driving/"+coords+"?overview=full&geometries=geojson",{signal});
        const {routes,waypoints}=await response.json();
        const route=routes?.[0];
        if (!route || waypoints.some(w=>w.distance>400)) throw Error();
        if (signal.aborted) return;
        line.setLatLngs(route.geometry.coordinates.map(([lng,lat])=>[lat,lng]));
        line.setStyle({dashArray:null});
        fit(line);
        setStatus("Tuyến ô tô tham khảo · "+(route.distance/1000).toFixed(1)+" km · khoảng "+Math.ceil(route.duration/60)+" phút (OSRM)");
      } catch {
        if (!signal.aborted) setStatus("Chưa có tuyến ô tô phù hợp. Nét đứt chỉ minh họa thứ tự các điểm.");
      }
    }).catch(()=>{if(!signal.aborted)setOffline(true);});
    return ()=>{controller.abort();observer?.disconnect();map?.remove();markers.current=[];};
  },[key]);
  const pins=names.map(name=>mapLabel(name,place));
  const separate=names.some(name=>separateStops.has(name));
  // Keep at most three intermediate stops per link on mobile browsers.
  const legs=[];
  for(let i=0;i<pins.length-1;){
    if(separateStops.has(names[i]) || separateStops.has(names[i+1])) { i++; continue; }
    let end=i+1;
    while(end+1<pins.length && end-i<4 && !separateStops.has(names[end+1])) end++;
    const stops=pins.slice(i,end+1);
    const params=new URLSearchParams({api:1,origin:stops[0],destination:stops.at(-1)});
    if(stops.length>2) params.set("waypoints",stops.slice(1,-1).join("|"));
    legs.push({href:"https://www.google.com/maps/dir/?"+params,start:i+1,end:end+1});
    i=end;
  }
  const searches=names.map((name,i)=><li key={name}>
    <a target="_blank" rel="noreferrer" href={"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(pins[i])}>{name} ↗</a>
  </li>);
  return <>
    <div className="route-map" ref={canvas} aria-label="Bản đồ điểm tham quan"/>
    {offline && <p>Không tải được đầy đủ nền bản đồ. Kiểm tra kết nối hoặc mở Google Maps.</p>}
    <p aria-live="polite">{status}</p>
    <div className="stop-list">{names.map((name,i)=><button type="button" key={name} onClick={()=>markers.current[i]?.openPopup()}>{i+1}. {name}</button>)}</div>
    <p>Vị trí gần đúng. Kiểm tra lối vào và phương tiện trước khi đi.</p>
    {separate && <p>Tuyến có điểm trên vịnh hoặc đảo. Mở từng địa danh để kiểm tra bến tàu hoặc ga cáp treo trước khi đi.</p>}
    {legs.map(({href,start,end})=><div key={href}><a target="_blank" rel="noreferrer" href={href}>Mở Google Maps{(separate || legs.length>1) && ` · Điểm ${start}–${end}`} ↗</a></div>)}
    <details key={key} open={separate || !legs.length}>
      <summary>Mở từng điểm trên Google Maps</summary>
      <ol>{searches}</ol>
    </details>
  </>;
}

export default function Guide({place,places,initialTab="",date,days,plan}) {
  const [id,setId]=useState(place.id);
  const [departure,setDeparture]=useState(today);
  const [tab,setTab]=useState(initialTab);
  const selected=places?.[id] || place;
  const parks=Object.fromEntries((selected.entertainment||[]).map(v=>[v.name,v.point]));
  const pointsByName={...areas,...parks};
  const highlights=selected.highlights.filter(name=>Array.isArray(areas[name]));
  const visits=[...new Set((days||[]).flatMap(day=>day.activities.filter(a=>a.kind==="visit").map(a=>a.place)))];
  const matched=visits.filter(name=>Array.isArray(pointsByName[name]));
  if(!highlights.length && !days) return null;
  return <section className="route-guide">
    {places && <div className="route-fields">
      <label>Điểm đến<select value={id} onChange={e=>setId(e.target.value)}>{Object.values(places).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label>Ngày khởi hành<input type="date" value={departure} min={today()} onChange={e=>setDeparture(e.target.value)}/></label>
    </div>}
    <div className="route-tabs">{[["map","Bản đồ"],["weather","Thời tiết"]].map(([value,label])=>
      <button type="button" key={value} aria-pressed={tab===value} onClick={()=>setTab(!places && tab===value ? "" : value)}>{label}</button>)}</div>
    {tab==="map" && <>
      <p>{days ? "Theo lịch trình · "+matched.length+"/"+visits.length+" điểm tham quan có tọa độ" : "Điểm tham quan gợi ý tại "+selected.name}</p>
      {(!days || matched.length>0) && <RouteMap place={selected} names={days ? matched : [...highlights,...Object.keys(parks)]} pointsByName={pointsByName}/>}
    </>}
    {tab==="weather" && <>
      
      <Forecast location={weatherLocation(selected.id,highlights[0])} date={places ? departure : date}/>
    </>}
    {plan && <button type="button" className="use-route" disabled={departure<today()} onClick={()=>plan(id,departure)}>Lập lịch đi {selected.name} →</button>}
  </section>;
}
