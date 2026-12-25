import { useState } from "react";
import { areas } from "./areas";
import { money } from "./travel-client";

function spanKm(place) {
  const points = place.highlights.map(name=>areas[name]).filter(Boolean);
  if (points.length < 2) return null;
  const rad = Math.PI/180;
  // Great-circle distance between the two most distant highlights.
  const distances = points.flatMap(([lat,lon])=>points.map(([x,y])=>{
    const a = Math.sin((x-lat)*rad/2)**2 + Math.cos(lat*rad)*Math.cos(x*rad)*Math.sin((y-lon)*rad/2)**2;
    return 12742*Math.asin(Math.sqrt(a));
  }));
  return Math.round(Math.max(...distances)*10)/10;
}

function estimate(place,days,people) {
  const rates = place.daily_rates;
  const lodging = rates.lodging*Math.ceil(people/2)*(days-1);
  const meals = rates.meals*people*days;
  const transport = rates.transport*people*days;
  const [min,max=min] = place.days.match(/\d+/g).map(Number);
  const extra = days < min ? days-min : Math.max(0,days-max);
  return {place,lodging,meals,transport,total:lodging+meals+transport,extra,span:spanKm(place)};
}

function summary(rows,priority,days) {
  const names = list=>list.map(r=>r.place.name).join(", ");
  if(priority==="time"){
    const fits = rows.filter(row=>!row.extra);
    if (fits.length) return names(fits)+" phù hợp với lịch "+days+" ngày theo khoảng thời gian gợi ý.";
    return "Không nơi nào khớp trọn khoảng ngày gợi ý. Xem số ngày cần điều chỉnh trong bảng.";
  }
  if(priority==="cost" && rows.some(row=>row.place.daily_rates.general)){
    return "Có nơi dùng mức dự trù chung. Chưa đủ dữ liệu riêng để kết luận nơi nào rẻ hơn.";
  }
  const key = priority==="cost" ? "total" : "span";
  if(rows.some(row=>row[key]===null)) return "Chưa đủ dữ liệu để so sánh.";
  const low = Math.min(...rows.map(r=>r[key]));
  const winners = rows.filter(r=>r[key]===low);
  if(winners.length===rows.length) return priority==="cost" ? "Các nơi có cùng mức dự trù." : "Các nơi có độ phân tán điểm tham quan tương đương.";
  if(priority==="cost") return names(winners)+" có dự trù thấp nhất, ít hơn "+money.format(Math.max(...rows.map(r=>r.total))-low)+" so với mức cao nhất.";
  return names(winners)+" có các điểm tham quan gần nhau nhất. Hai điểm xa nhất cách nhau khoảng "+low.toLocaleString("vi-VN")+" km theo đường thẳng.";
}

export default function Comparison({places,plan}) {
  const [days,setDays] = useState(3);
  const [people,setPeople] = useState(2);
  const [priority,setPriority] = useState("time");
  const rows = places.map(p=>estimate(p,days,people));
  const criteria = [
    ["Trải nghiệm", r=>r.place.description],
    ["Thời gian gợi ý", r=><>{r.place.days} ngày<small>{r.extra===0 ? "Vừa lịch" : r.extra<0 ? "Thiếu "+(-r.extra)+" ngày" : "Dư "+r.extra+" ngày"}</small></>,"time"],
    ["Hai điểm xa nhất", r=>r.span===null ? "Chưa rõ" : "≈ "+r.span.toLocaleString("vi-VN")+" km","distance"],
    ["Tạm tính cả nhóm", r=><><strong>{money.format(r.total)}</strong><small>{r.place.daily_rates.general ? "Mức chung" : "Mức theo điểm đến"}</small></>,"cost"],
    ["Phòng · "+(days-1)+" đêm", r=>money.format(r.lodging)],
    ["Ăn uống", r=>money.format(r.meals)],
    ["Đi lại tại chỗ", r=>money.format(r.transport)],
    ["Điểm nổi bật", r=>r.place.highlights.join(" · ")],
    ["Vui chơi giải trí", r=>r.place.entertainment?.map(v=>v.name).join(" · ") || "Chưa có gợi ý"],
    ["Món nên thử", r=>r.place.specialties.slice(0,3).join(" · ")],
  ];
  return <section className="versus">
    <div className="preferences">
      <label>Thời gian<select value={days} onChange={e=>setDays(+e.target.value)}>
        {Array.from({length:7},(_,i)=><option key={i} value={i+1}>{i+1} ngày</option>)}
      </select></label>
      <label>Quy mô nhóm<select value={people} onChange={e=>setPeople(+e.target.value)}>
        {Array.from({length:100},(_,i)=><option key={i} value={i+1}>{i+1} người</option>)}
      </select></label>
      <label>Ưu tiên<select value={priority} onChange={e=>setPriority(e.target.value)}>
        <option value="time">Vừa thời gian</option><option value="cost">Chi phí thấp</option><option value="distance">Các điểm gần nhau</option>
      </select></label>
    </div>
    <p role="status">{summary(rows,priority,days)}</p>
    <p>Ước tính cho {Math.ceil(people/2)} phòng, tối đa 2 người/phòng. Chưa gồm vé tham quan và khứ hồi. Khoảng cách tính theo đường thẳng giữa các điểm gợi ý.</p>
    <div className="table-scroll" tabIndex={0}>
      <table aria-label="So sánh theo tiêu chí">
        <thead><tr><th scope="col">Tiêu chí</th>{places.map(p=><th key={p.id} scope="col"><img alt="" src={p.photo.url}/>{p.name}</th>)}</tr></thead>
        <tbody>{criteria.map(([label,value,key])=><tr key={label} className={priority===key ? "focus-row" : ""}>
          <th scope="row">{label}</th>{rows.map(r=><td key={r.place.id}>{value(r)}</td>)}
        </tr>)}
        <tr><th scope="row">Lập lịch</th>{places.map(p=><td key={p.id}><button onClick={()=>plan(p.id)}>Chọn {p.name} →</button></td>)}</tr></tbody>
      </table>
    </div>
  </section>;
}
