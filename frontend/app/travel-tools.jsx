import {AreaFilter, inArea} from "./travel-regions";
import { useState, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { Icon } from "./travel-components";
import { favoritesKey, money, searchText } from "./travel-client";

import Comparison from "./comparison";
import {Packing, GroupExpenses} from "./trip-kit";
import { afterLogin } from "./home-path";
import { introductions } from "./destination-intros";
import "./destination-guide.css";
const LoginForm = dynamic(() => import("./login/login-form"));

const Planner = dynamic(() => import("./itinerary/planner"));
const Calendar = dynamic(() => import("./calendar/calendar"));
const TripList = dynamic(() => import("./calendar/trip-list"));
const Guide = dynamic(() => import("./route-guide"));
const tools = {
  plan: ["compass", "Lập lịch AI", "Tạo chuyến đi"],
  map: ["pin", "Bản đồ", "Xem lộ trình"],
  weather: ["sun", "Thời tiết", "Dự báo theo ngày"],
  calendar: ["calendar", "Lịch chuyến đi", "Xem theo tuần"],
  split: ["wallet", "Chia chi phí", "Ai trả cho ai?"],
  pack: ["case", "Hành lý", "Soạn đồ theo chuyến"],
};

export function ToolBar({ open, destination }) {
  return <nav id="tools" aria-label="Công cụ chuyến đi">
    {Object.entries(tools).map(([kind,[icon,label,hint]]) =>
      <button key={kind} onClick={() => open({kind,destination})}><Icon name={icon}/><span>{label}{hint && <small>{hint}</small>}</span></button>)}
  </nav>;
}

function useList(key) {
  const [items, setItems] = useState([]);
  useEffect(() => {
    const read = () => setItems((localStorage.getItem(key) || "").split(",").filter(Boolean));
    read();
    window.addEventListener("storage",read);
    return () => window.removeEventListener("storage",read);
  },[key]);
  function save(next) {
    localStorage.setItem(key,next.join(","));
    setItems(next);
  }
  return [items, id => save(toggle(items,id)), () => save([])];
}

function toggle(items,id) {
  return items.includes(id) ? items.filter(item => item !== id) : [...items,id];
}

export function Directory({places, open, plan, failed, retry, showFood}) {
  const [saved, favorite] = useList(favoritesKey);
  const [onlySaved, setOnlySaved] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [province, setProvince] = useState("");
  const [duration,setDuration] = useState(0);
  const [filtersOpen,setFiltersOpen]=useState(false);
  const activeFilters=[province,category,duration].filter(Boolean).length;
  const [region,setRegion]=useState("");
  const [group,setGroup]=useState("");
  const nearby=places.filter(p=>inArea(p.id,region,group));
  const provinces = [...new Set(nearby.map(p=>p.province))].sort((a,b)=>a.localeCompare(b,"vi"));
  const [compare, setCompare] = useState([]);
  const [limit,setLimit] = useState(6);
  const word = searchText(query.trim());
  const results = nearby.filter(p => (!category || (category==="fun" ? p.entertainment?.length : category === p.category))
    && (!province || p.province === province)
    && (!duration || Number.parseInt(p.days,10)<=duration)
    && (!onlySaved || saved.includes(p.id))
    && (searchText(p.name).replaceAll(" ", "") === word ||
      word.split(/\s+/).every(term=>searchText([p.name,p.province,p.category,...p.highlights,...(p.specialties || []),
        ...(p.entertainment || []).flatMap(v=>[v.name,...v.aliases,"Vui chơi giải trí"])].join(" ")).includes(term))));
  return <section className="regions" id="regions">
    <small>01　 /　 Khám phá Việt Nam</small>
    <div className="directory-title">
      <h2>Bạn muốn <em>đi đâu?</em></h2>
    </div>
    <AreaFilter region={region} group={group} change={(next,area)=>{
      setRegion(next);setGroup(area);setProvince("");setLimit(6);
    }}/>
    <div className="finder" data-expanded={filtersOpen}>
      <label><Icon name="search"/><input type="search" aria-label="Tìm tỉnh thành, điểm đến, món ăn" placeholder="Tỉnh thành, địa danh, đặc sản…" value={query} onChange={e => {setQuery(e.target.value);setLimit(6);}}/></label>
      <button className="filter-toggle" aria-expanded={filtersOpen} aria-controls="destination-filters" onClick={()=>setFiltersOpen(!filtersOpen)}>
        Bộ lọc{activeFilters ? " ("+activeFilters+")" : ""} {filtersOpen?"−":"+"}
      </button>
      <div id="destination-filters">
      <select aria-label="Tỉnh, thành phố" value={province} onChange={e=>{setProvince(e.target.value);setLimit(6);}}>
        <option value="">Tất cả tỉnh thành</option>
        {provinces.map(name=><option key={name}>{name}</option>)}
      </select>
      <select aria-label="Loại điểm đến" value={category} onChange={e => {setCategory(e.target.value);setLimit(6);}}>
        <option value="">Mọi loại hình</option>
        <option value="fun">Vui chơi giải trí</option>
        {[...new Set(places.map(p=>p.category))].map(c=><option key={c}>{c}</option>)}
      </select>
      <select aria-label="Thời gian tối đa" value={duration} onChange={e=>{setDuration(Number(e.target.value));setLimit(6);}}>
        <option value="0">Số ngày</option>
        {[2,3,4].map(n=><option key={n} value={n}>Tối đa {n} ngày</option>)}
      </select>
      </div>
      <button aria-pressed={onlySaved} onClick={()=>setOnlySaved(!onlySaved)}><Icon name="heart"/> Đã lưu ({saved.length})</button>
    </div>
    {failed ? <button onClick={retry}>Tải lại điểm đến</button> : !places.length ? <p>Đang tải điểm đến…</p> :
      <p role="status">{results.length ? new Set(results.map(p=>p.province)).size+" tỉnh thành"+(region || province || category || word || onlySaved || duration ? " phù hợp" : " trong cả nước") : onlySaved && !saved.length ? "Bạn chưa lưu điểm đến nào. Nhấn trái tim trên ảnh để lưu." : "Không có kết quả."}
        {duration>0 && results.length>0 && " · Đi được trong "+duration+" ngày hoặc ít hơn"}
        {(region || province || category || query || onlySaved || duration>0) && <button className="clear-filters" onClick={()=>{setRegion("");setGroup("");setDuration(0);setProvince("");setCategory("");setQuery("");setOnlySaved(false);setLimit(6);}}>Xóa bộ lọc</button>}
      </p>}
    <div className="atlas">{results.slice(0,limit).map(p=>{
      const meals = p.specialties || [];
      const matched = meals.filter(m=>searchText(m).includes(word));
      const highlights = [...p.highlights].sort((a,b)=>Number(searchText(b).includes(word))-Number(searchText(a).includes(word)));
      return <article key={p.id}>
        <div className="view">
          <button aria-label={"Khám phá "+p.name} onClick={()=>open({kind:"discover",destination:p.id})}><img loading="lazy" src={p.photo.url} alt={p.photo.alt}/></button>
          <button className="save" aria-label={"Lưu "+p.name} aria-pressed={saved.includes(p.id)} onClick={()=>favorite(p.id)}><Icon name="heart"/></button>
          <small>{p.province} · {p.days} ngày</small>
        </div>
        <h3><button onClick={()=>open({kind:"discover",destination:p.id})}>{p.name} <span>↗</span></button></h3>
        <p>{highlights.slice(0,3).join(" · ")}{highlights.length>3 &&
          <button className="more-stops" onClick={()=>open({kind:"discover",destination:p.id})} aria-label={"Xem tất cả điểm tham quan tại "+p.name}>+{highlights.length-3}</button>}</p>
        {!!p.entertainment?.length && <p><b>Vui chơi</b>　{p.entertainment.map(v=>v.name).join(" · ")}</p>}
        <p><button className="food-link" onClick={()=>showFood(p.id)} aria-label={"Xem đặc sản "+p.name}>Đặc sản ↗</button>　{(matched.length ? matched : meals).slice(0,2).join(" · ")}</p>
        <div className="card-actions">
          <label><input type="checkbox" checked={compare.includes(p.id)} disabled={compare.length===3 && !compare.includes(p.id)} onChange={()=>setCompare(toggle(compare,p.id))}/> So sánh</label>
          <button title="Bản đồ" aria-label={"Bản đồ "+p.name} onClick={()=>open({kind:"map",destination:p.id})}><Icon name="pin"/></button>
          <button title="Thời tiết" aria-label={"Thời tiết "+p.name} onClick={()=>open({kind:"weather",destination:p.id})}><Icon name="sun"/></button>
          <button onClick={()=>plan(p.id)}>Lên lịch →</button>
        </div>
      </article>;
    })}</div>
    {limit < results.length && <button className="more" onClick={()=>setLimit(limit+6)}>Xem thêm điểm đến　↓</button>}
    {compare.length>0 && <div className="shortlist">
      <span>{places.filter(p=>compare.includes(p.id)).map(p=>p.name).join(" · ")}</span>
      <button onClick={()=>setCompare([])}>Bỏ chọn</button>
      <button disabled={compare.length<2} onClick={()=>open({kind:"compare",places:places.filter(p=>compare.includes(p.id))})}>{compare.length<2 ? "Chọn thêm 1 nơi" : "So sánh ngay"}</button>
    </div>}
  </section>;
}

function QuickSplit() {
  const [total,setTotal] = useState("");
  const [people,setPeople] = useState("2");
  const valid = Number(total)>0 && Number.isSafeInteger(+total) && Number.isInteger(+people) && +people>0 && +people<=100;
  const extra = Number(total)%Number(people);
  return <div className="mini-tool">
    <label>Tổng chi phí (đồng)<input type="number" min="1" value={total} onChange={e=>setTotal(e.target.value)}/></label>
    <label>Số người<input type="number" min="1" max="100" value={people} onChange={e=>setPeople(e.target.value)}/></label>
    <output>{valid ? money.format(Math.floor(total/people))+" / người" : "Nhập tổng chi phí và số người từ 1 đến 100."}</output>
    {valid && extra>0 && <p>{extra} người đóng thêm 1 đồng để đủ tổng tiền.</p>}
  </div>;
}

const Notebook = dynamic(()=>import("./notebook").then(m=>m.Notebook));
export function TravelDialog({tool,close,plan,places,navigate,user}) {
  const ref = useRef(null);
  useEffect(()=>{
    const dialog = ref.current;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  const kind = tool.kind;
  const titles = {trips:"Chuyến đi của tôi",login:"Tài khoản",discover:"Khám phá điểm đến",compare:"So sánh điểm đến",map:"Bản đồ và thời tiết",weather:"Bản đồ và thời tiết"};
  return <dialog className={"travel-dialog "+kind} ref={ref} onCancel={close}
    onClick={event=>{
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button!==0) return;
      const link = event.target.closest("a[href]");
      if (!link || link.target || link.hasAttribute("download") || link.origin!==location.origin || link.pathname!=="/") return;
      event.preventDefault();
      navigate(link.pathname+link.search+link.hash);
    }}
    onKeyDown={event => {
      if (event.key === "Escape" && event.target.closest("dialog")===ref.current && !event.defaultPrevented && event.target.getAttribute("aria-expanded") !== "true") {
        event.preventDefault();
        close();
      }
    }} aria-labelledby="tool-name">
    <header><strong id="tool-name">{kind==="book" ? "Sổ tay du lịch" : titles[kind] || tools[kind]?.[1]}</strong><button aria-label="Đóng" onClick={close}>×</button></header>
    {kind==="book" && <Notebook key={user?.email || "guest"} user={user} places={places} tool={tool} plan={plan} navigate={navigate}/>}
    {kind==="trips" && <TripList editId={tool.editId} places={places}/>}
    {kind==="login" && <LoginForm next={afterLogin(tool.next)} onGuest={close} onSuccess={path=>navigate(path,true)}/>}
    {kind==="plan" && <Planner initialDestination={tool.destination} initialDate={tool.date}/>}
    {["map","weather"].includes(kind) && (places[tool.destination]
      ? <Guide places={places} place={places[tool.destination]} initialTab={kind} plan={plan}/>
      : <p>Chưa có dữ liệu điểm đến. Hãy kiểm tra kết nối và tải lại trang.</p>)}
    {kind==="calendar" && <div className="workspace-calendar"><Calendar/></div>}
    {kind==="pack" && <Packing/>}
    {kind==="split" && <GroupExpenses><QuickSplit/></GroupExpenses>}
    {kind==="compare" && <Comparison places={tool.places} plan={plan}/>}
    {kind==="discover" && <Discovery place={places[tool.destination]}/>}
  </dialog>;
}

function Discovery({place}) {
  const heading = useRef(null);
  if (!place) return <p>Chưa có thông tin điểm đến. Vui lòng thử lại.</p>;
  return <>
    <section className="intro destination-cover">
      <img src={place.photo.url} alt={place.photo.alt}/>
      <div>
        <small>{place.province} · {place.category} · {place.days} ngày</small>
        <h2>{place.name}</h2>
        <p>{introductions[place.id] || place.description}</p>
        <div className="visit-summary">
          <span><b>{place.days} ngày</b>Thời gian gợi ý</span>
          <span><b>{place.highlights.length}</b>Điểm nên ghé</span>
          <span><b>{place.specialties?.length||0}</b>Món địa phương</span>
        </div>
        <button onClick={() => {
          heading.current.focus({preventScroll:true});
          heading.current.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"});
        }}>Lên lịch đi {place.name} ↓</button>
      </div>
    </section>
    <section className="visit-guide" aria-label={"Cẩm nang "+place.name}>
      <div>
        <h3>Đi đâu, làm gì?</h3>
        {place.highlights.map((name,i)=><div className="visit-stop" key={name}>
          <span>{String(i+1).padStart(2,"0")}</span>
          <div><strong>{name}</strong><p>{place.visit_notes?.[name]}</p></div>
        </div>)}
        {!!place.entertainment?.length && <>
          <h3>Vui chơi giải trí</h3>
          {place.entertainment.map(v=><p key={v.name}><b>{v.name}</b> · {v.suggestion}</p>)}
        </>}
        <a href={place.guide_url} target="_blank" rel="noreferrer">Đọc cẩm nang Vietnam.travel ↗</a>
      </div>
      <aside>
        {!!place.specialties?.length && <>
          <h3>Ăn gì ở {place.name}?</h3>
          {place.specialties.map((name,i)=><details key={name} open={i===0}>
            <summary>{name}</summary><p>{place.specialty_notes?.[name]}</p>
          </details>)}
        </>}
        {place.daily_rates&&<div className="visit-cost">
          <h3>Chi phí tham khảo</h3>
          {[["Phòng / đêm","lodging"],["Ăn uống / người / ngày","meals"],["Đi lại tại chỗ / người / ngày","transport"]].map(([title,key])=>
            <div key={key}><span>{title}</span><b>{money.format(place.daily_rates[key])}</b></div>)}
          <p>{place.daily_rates.general?"Dùng mức ước tính chung. ":""}Chưa tính vé tham quan và chi phí đến {place.name}.</p>
        </div>}
      </aside>
    </section>
    <h2 className="intro-next" ref={heading} tabIndex={-1}>Lập lịch trình</h2>
    <Planner initialDestination={place.id}/>
  </>;
}
