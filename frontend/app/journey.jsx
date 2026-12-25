"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { request, tokenKey, searchText } from "./travel-client";
import { CurrentWeather, useWeather, weatherLocation } from "./weather";
import { Icon, PhotoCredit } from "./travel-components";
import { Directory, ToolBar, TravelDialog } from "./travel-tools";
import "./journey-fonts.css";
import "./journey.css";
import "./notebook.css";
import "./cuisine.css";
import { NotebookBar } from "./notebook";
import {AreaFilter, inArea, foodAreas} from "./travel-regions";
import { photos } from "./dishes";
import TravelChat from "./travel-chat";
import { localPhotos } from "./dishes/local";

const slides = [
  ["nha-trang", "Nha Trang", "Bãi biển Nha Trang nhìn từ trên cao",
    "Phố ôm", "biển xanh.", "Men theo đường Trần Phú, một bên là phố vừa thức giấc, một bên là cả vịnh Nha Trang."],
  ["ta-xua", "Tà Xùa", "Sương sớm trên sườn núi",
    "Hẹn mây", "lúc bình minh.", "Dậy trước mặt trời, đón biển mây tràn qua sống núi Tà Xùa."],
  ["ninh-binh", "Ninh Bình", "Thung lũng nhìn từ Hang Múa",
    "Lúa ôm", "dòng sông.", "Từ đỉnh Hang Múa, nhìn sông Ngô Đồng uốn qua đồng lúa Tam Cốc."],
  ["phu-quoc", "Phú Quốc", "Bãi Sao bên làn nước xanh",
    "Chân trần", "trên cát trắng.", "Để dép lại trên bờ, đi dọc Bãi Sao đến khi sóng xóa dấu chân."],
  ["cao-bang", "Cao Bằng", "Thác Bản Giốc",
    "Bản Giốc", "ngân vang.", "Nghe tiếng thác từ xa, đến gần để cảm nhận bụi nước mát trên má."],
  ["hoi-an", "Hội An", "Chùa Cầu về đêm",
    "Phố vừa", "lên đèn.", "Qua Chùa Cầu lúc chạng vạng, theo ánh đèn lồng ra bờ sông Hoài."],
];
const featuredPhotos=new Map(photos.map(([name,image,file,author,license])=>[name,{image,file,author,license}]));
const dishes = [
  ["ha-noi", "Hà Nội", "Phở bò", "Nước dùng trong, thơm quế và hồi. Thử một thìa nước trước khi thêm giấm tỏi để cảm nhận vị ngọt của xương.", "Bắc"],
  ["ha-long", "Hạ Long", "Chả mực", "Miếng chả vàng ruộm, bên trong vẫn còn những miếng mực giòn sần sật. Ăn nóng cùng xôi trắng hoặc bánh cuốn.", "Bắc"],
  ["ninh-binh", "Ninh Bình", "Cơm cháy", "Từng hạt cơm nở giòn dưới lớp mỡ hành và ruốc mặn. Bẻ miếng nhỏ, chấm nước sốt dê khi còn nóng.", "Bắc"],
  ["hue", "Huế", "Bún bò Huế", "Hương sả và mắm ruốc quyện trong nước dùng cay ấm. Thêm chút hoa chuối thái mỏng để cân vị béo của giò heo.", "Trung"],
  ["hoi-an", "Hội An", "Cao lầu", "Sợi cao lầu dai, thấm chút nước thịt xá xíu đậm đà. Trộn đều với rau sống và bánh giòn ngay trước khi ăn.", "Trung"],
  ["da-nang", "Đà Nẵng", "Mì Quảng", "Nước nhân tôm thịt chỉ xâm xấp dưới lớp mì bản rộng. Bẻ bánh tráng mè vào tô, thêm đậu phộng rang và rau thơm.", "Trung"],
  ["ho-chi-minh", "TP. Hồ Chí Minh", "Cơm tấm sườn nướng", "Sườn nướng thơm khói, hạt cơm nhỏ thấm mỡ hành. Chan ít nước mắm chua ngọt rồi ăn kèm đồ chua giòn mát.", "Nam"],
  ["can-tho", "Cần Thơ", "Bánh xèo miền Tây", "Vỏ bánh mỏng giòn ôm nhân tôm và giá. Cuốn một miếng trong lá cải cùng rau thơm, chấm nước mắm pha.", "Nam"],
  ["ho-chi-minh", "TP. Hồ Chí Minh", "Gỏi cuốn", "Bánh tráng mỏng cuộn cùng bún, rau thơm và tôm thịt. Thử chấm tương đậu phộng để thêm vị bùi.", "Nam"],
  ["ha-noi", "Hà Nội", "Bún chả", "Chả viên và thịt ba chỉ nướng xém cạnh được thả vào bát nước mắm ấm có đu đủ xanh. Gắp thêm bún và rau thơm vào từng miếng.", "Bắc"],
  ["ha-noi", "Hà Nội", "Bánh cuốn", "Lớp bánh gạo mỏng, mềm mướt, bên trên rắc hành phi. Ăn cùng chả quế và chấm nhẹ vào nước mắm pha.", "Bắc"],
  ["ha-noi", "Hà Nội", "Bún đậu mắm tôm", "Đậu rán giòn vỏ, mềm ruột ăn cùng bún lá và kinh giới. Vắt quất vào mắm tôm rồi đánh bông trước khi chấm.", "Bắc"],
  ["ha-noi", "Hà Nội", "Bún riêu", "Cà chua tạo vị chua dịu cho nước dùng, nổi bật giữa những mảng riêu cua mềm. Thêm chút giấm bỗng cho thơm.", "Bắc"],
  ["ha-noi", "Hà Nội", "Bún thang", "Thịt gà xé, giò lụa và trứng tráng thái chỉ xếp trên bún. Nước dùng trong, thơm nhẹ mùi tôm khô.", "Bắc"],
  ["hue", "Huế", "Bánh bèo chén", "Bánh bột gạo hấp trong chén nhỏ, mặt bánh phủ tôm chấy và mỡ hành. Rưới một thìa nước mắm rồi dùng thìa lách quanh vành bánh.", "Trung"],
  ["hoi-an", "Hội An", "Hến trộn", "Hến xào thơm với hành và rau răm, thêm đậu phộng giã dập. Dùng bánh tráng nướng xúc hến khi còn nóng.", "Trung"],
  ["can-tho", "Cần Thơ", "Bún mắm", "Nước lèo nấu từ mắm cá có vị đậm và thơm sả. Ăn kèm tôm, cá, cà tím và một đĩa rau sống đầy đặn.", "Nam"],
  ["can-tho", "Cần Thơ", "Bánh tét", "Nếp dẻo gói trong lá chuối thành đòn dài. Ở Cần Thơ, hãy tìm thử loại bánh tét lá cẩm có lớp nếp tím.", "Nam"],
  ["ho-chi-minh", "TP. Hồ Chí Minh", "Phá lấu", "Lòng bò được nấu mềm trong nước dừa và gia vị thơm. Xé bánh mì chấm nước sốt, ăn kèm chút nước me chua.", "Nam"],
  ["ho-chi-minh", "TP. Hồ Chí Minh", "Hủ tiếu Nam Vang", "Sợi hủ tiếu dai nhẹ, ăn cùng tôm và thịt bằm. Gọi tô khô để trộn sốt và nhấp từng thìa nước dùng riêng.", "Nam"],
  ["can-tho", "Cần Thơ", "Bánh khọt", "Bánh tròn nhỏ đổ trong khuôn, viền giòn và nhân tôm. Cuốn với rau thơm, chấm nước mắm tỏi ớt.", "Nam"],
].map(([slug,city,name,description,region])=>({
  slug,city,name,description,area:"Miền "+region,...featuredPhotos.get(name),
}));
const photo = id => "/dashboard/assets/photos/" + (id === "nha-trang" ? "nha-trang-beach" : id) + ".webp";

const localDishes=localPhotos;
const imageSource=credit=>credit.url || "https://commons.wikimedia.org/wiki/File:"+encodeURIComponent(credit.file);
const foodCredits=[...dishes,...localDishes].filter(d=>d.image);
const dishSources=new Map(localDishes.map(d=>[d.name,d]));
const photoOrder=new Map(foodCredits.map((d,i)=>[d.image,i]));
const extraDescriptions={
  "Bánh mì Hội An":"Ổ bánh giòn kẹp thịt, rau thơm và đồ chua. Ăn ngay khi bánh còn ấm để lớp vỏ giữ được độ giòn.",
  "Bánh căn Phan Thiết":"Bánh nhỏ nướng trong khuôn đất nung. Thử chấm bánh trong nước mắm pha cùng xoài xanh bào sợi.",
  "Cơm gà Phú Yên":"Cơm vàng, thịt gà xé và rau răm. Thử thêm chút nước mắm gừng để làm nổi bật vị ngọt của thịt gà.",
};
const picturedPlaces=Object.values(Object.fromEntries(dishes.map(d=>[d.slug,{id:d.slug,name:d.city}])));
function menuFor(place) {
  const menu=dishes.filter(d=>d.slug===place.id);
  for(const name of place.specialties || []) {
    const aliases={"Bánh cuốn Thanh Trì":"Bánh cuốn","Bánh bèo Huế":"Bánh bèo chén","Cơm tấm Sài Gòn":"Cơm tấm sườn nướng"};
    const existing=menu.find(d=>d.name===name || d.name+" "+place.name===name || d.name===aliases[name]);
    if(existing) {
      menu[menu.indexOf(existing)]={...existing,alias:name};
      continue;
    }
    const same=dishSources.get(name);
    menu.push({...same,slug:place.id,city:place.name,area:foodAreas[place.id],name,
      description:extraDescriptions[name] || same?.description});
  }
  return menu;
}
const dishId=d=>d.slug+":"+d.name;
const meals=["Sáng","Trưa","Tối"];
function DayMenu({dish,place,profile}) {
  const key=profile+":menu:"+place.id;
  const menu=menuFor(place);
  const names=[...new Set(menu.map(d=>d.name))];
  const [chosen,change]=useState([]);
  const [notice,tell]=useState("");
  useEffect(()=>{
    try {
      const saved=JSON.parse(localStorage.getItem(key)||"null");
      if(Array.isArray(saved))change(saved.map(n=>names.includes(n)?n:""));
    } catch {tell("Không đọc được thực đơn đã lưu.")}
  },[key]);
  const defaultOrder=[dish.name,...names.filter(n=>n!==dish.name)];
  const slots=meals.map((_,i)=>chosen[i]??defaultOrder[i]??"");
  function save(next){
    change(next);
    try {localStorage.setItem(key,JSON.stringify(next));tell("Đã lưu trên trình duyệt này.")}
    catch {tell("Không lưu được trên thiết bị.")}
  }
  function swap(i,name){
    const next=slots.slice();
    const old=next.indexOf(name);
    if(name && old>=0)next[old]=slots[i];
    next[i]=name;
    save(next);
  }
  function mix(){
    const pool=[...names];
    while(pool.length<3)pool.push("");
    for(let i=pool.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [pool[i],pool[j]]=[pool[j],pool[i]];
    }
    if(slots.every((name,i)=>pool[i]===name))pool.push(pool.shift());
    save(pool.slice(0,3));
  }
  const text=["Một ngày ở "+place.name,...slots.map((n,i)=>n?meals[i]+": "+n:"").filter(Boolean)].join("\n");
  return <aside className="day-menu">
    <small>Thực đơn một ngày</small>
    <h3>Ăn gì ở {place.name}?</h3>
    {meals.map((meal,i)=>{
      const item=menu.find(d=>d.name===slots[i]);
      return <label key={meal}>
        {item?.image?<img src={item.image.src} alt=""/>:<i>0{i+1}</i>}
        <span>{meal}<select aria-label={"Món "+meal.toLowerCase()} value={slots[i]} onChange={e=>swap(i,e.target.value)}>
          <option value="">Chưa chọn</option>
          {names.map(n=><option key={n}>{n}</option>)}
        </select></span>
      </label>
    })}
    <div className="meal-actions">
      <button onClick={mix}>⤨　Đổi ngẫu nhiên</button>
      <button disabled={!slots.some(Boolean)} onClick={async()=>{
        try{await navigator.clipboard.writeText(text);tell("Đã sao chép thực đơn.")}
        catch{tell(text)}
      }}>Sao chép</button>
    </div>
    <p role="status">{notice||"Chọn món để lưu riêng cho từng điểm đến."}</p>
  </aside>
}
function Cuisine({plan,places,selection,user,open}) {
  const storeKey="smart-travel-food:"+(user ? user.id : "guest");
  const [saved,setSaved]=useState([]);
  const [onlySaved,filterSaved]=useState(false);
  const [storageError,setStorageError]=useState(false);
  useEffect(()=>{
    try {
      const ids=JSON.parse(localStorage.getItem(storeKey)||"[]");
      if(Array.isArray(ids)) setSaved(ids);
    } catch { setStorageError(true); }
  },[storeKey]);
  function saveDish(id) {
    const next=saved.includes(id) ? saved.filter(item=>item!==id) : [...saved,id];
    setSaved(next);
    try { localStorage.setItem(storeKey,JSON.stringify(next)); }
    catch { setStorageError(true); }
  }
  const [locality,setLocality]=useState(selection.id);
  const [region,setRegion]=useState("");
  const [group,setGroup]=useState("");
  const [query,setQuery]=useState("");
  const [index,setIndex]=useState(0);
  const phrase=searchText(query.trim()).replace(/\s+/g," ");
  const terms=phrase.split(" ");
  const catalog=Object.values(places);
  const eligible=(catalog.length ? catalog : picturedPlaces).filter(p=>inArea(p.id,region,group));
  const byCity=phrase.length>=3 ? eligible.filter(p=>searchText(p.name).startsWith(phrase)) : [];
  const options=(byCity.length ? byCity : eligible)
    .map(p=>({...p,menu:menuFor(p).filter(d=>{
      const label=searchText([d.name,d.alias,d.city,p.name].join(" "));
      return (!onlySaved || saved.includes(dishId(d))) && terms.every(term=>label.includes(term));
    })})).filter(p=>p.menu.length).sort((a,b)=>a.name.localeCompare(b.name,"vi"));
  const local=options.find(p=>p.id===locality) || (options.length===1 ? options[0] : null);
  const results=local ? local.menu : options.flatMap(p=>p.menu);
  // Choose one representative only after applying locality and saved filters.
  const unique=new Map();
  const usedImages=new Set();
  for(const item of results) {
    const key=item.name.trim().normalize("NFC").toLowerCase();
    if(unique.has(key) && (unique.get(key).image || !item.image)) continue;
    if(item.image && usedImages.has(item.image.src)) continue;
    unique.set(key,item);
    if(item.image) usedImages.add(item.image.src);
  }
  const matches=[...unique.values()].sort((a,b)=>(photoOrder.get(a.image)??999)-(photoOrder.get(b.image)??999));
  const current=index<matches.length ? index : 0;
  const dish=matches[current];
  const credit=dish?.image && dish;
  const landscape=!credit && places[dish?.slug]?.photo;
  const start=Math.floor(current/5)*5;
  const feature=useRef(null);
  function chooseDish(next) {
    setIndex(next);
    if(feature.current?.getBoundingClientRect().top < -24) {
      feature.current.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
    }
  }
  const step=delta=>chooseDish((current+delta+matches.length)%matches.length);
  const pages=Math.ceil(matches.length/5);
  return <section id="taste" className="taste" tabIndex={-1} aria-label="Ẩm thực ba miền">
    <small>02　 /　 Ẩm thực ba miền</small>
    <div className="taste-head">
      <h2>Đi một vòng <em>bếp Việt.</em></h2>
      {matches.length>1&&<button onClick={()=>step(1+Math.floor(Math.random()*(matches.length-1)))}>✦　Chọn món bất ngờ</button>}
    </div>
    <AreaFilter region={region} group={group} change={(next,area)=>{
      setRegion(next);setGroup(area);setLocality("");setIndex(0);
    }}/>
    <div className="cities" role="group" aria-label="Lọc món ăn">
      <button aria-pressed={onlySaved} className="saved-dishes" onClick={()=>{filterSaved(!onlySaved);setIndex(0);setLocality("");}}>
        <Icon name="heart"/> Đã lưu ({saved.length})
      </button>
      <select aria-label="Điểm đến ẩm thực" value={local?.id || ""} disabled={!options.length}
        onChange={e=>{setLocality(e.target.value);setIndex(0);}}>
        {options.length!==1 && <option value="">{options.length ? "Tất cả điểm đến ("+options.length+")" : "Không có điểm đến"}</option>}
        {options.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <input type="search" aria-label="Tìm món ăn hoặc địa phương" placeholder="Tìm món ăn hoặc địa phương…" value={query}
        onChange={e=>{setQuery(e.target.value);setLocality("");setIndex(0);}}/>
    </div>
    <p role="status">{matches.length ? `${local ? local.name+" · " : ""}${matches.length} món` : onlySaved && !saved.length ? "Bạn chưa lưu món nào. Chọn trái tim bên cạnh tên món để lưu." : "Chưa tìm thấy món phù hợp."}
      {(query || region || locality || onlySaved) && <button onClick={()=>{setQuery("");setRegion("");setGroup("");setLocality("");filterSaved(false);setIndex(0);}}>Xóa bộ lọc</button>}
    </p>
    {storageError && <p role="alert">Trình duyệt không cho lưu. Danh sách chỉ giữ đến khi tải lại trang.</p>}
    {dish && <div className="menu-spread">
      <article ref={feature} className="dish-feature" aria-live="polite">
        {landscape && <figure>
          <img className="dish-photo" loading="lazy" src={landscape.url} alt={landscape.alt}/>
          <figcaption><a href={landscape.original} target="_blank" rel="noreferrer">Phong cảnh {dish.city} · {landscape.author} ↗</a></figcaption>
        </figure>}
        {credit && <figure>
          <img key={dishId(dish)} className="dish-photo" loading="lazy" src={dish.image.src} alt={dish.name}/>
          <figcaption><a href={imageSource(credit)} target="_blank" rel="noreferrer">Ảnh minh họa món ăn · {credit.author} ↗</a></figcaption>
        </figure>}
        <div className="dish-copy">
          <small>{dish.area} · {dish.city}</small>
          <div className="dish-title"><h3>{dish.name}</h3>
            <button aria-label={"Lưu "+dish.name} title="Lưu trên trình duyệt này" aria-pressed={saved.includes(dishId(dish))} onClick={()=>saveDish(dishId(dish))}><Icon name="heart"/></button>
          </div>
          <p>{dish.description || places[dish.slug]?.specialty_notes?.[dish.name]}</p>
          <button className="dish-action" onClick={()=>user ? plan(dish.slug) : open({kind:"discover",destination:dish.slug})}>
            {user ? "Lên lịch đi " : "Khám phá "}{dish.city} <Arrow angle={-45}/>
          </button>
        </div>
      </article>
      {places[dish.slug]&&<DayMenu key={dish.slug} dish={dish} place={places[dish.slug]} profile={storeKey}/>}
      {matches.length>1 && <div className="dish-index">
        <div className="dish-nav">
          <span>Khám phá món ngon</span>
          <span>{String(current+1).padStart(2,"0")} / {matches.length}</span>
          <button aria-label="Món trước" onClick={()=>step(-1)}><Arrow angle={180}/></button>
          <button aria-label="Món tiếp theo" onClick={()=>step(1)}><Arrow/></button>
        </div>
        {matches.slice(start,start+5).map((item,i)=>
          <button className="dish-row" key={item.slug+item.name} aria-pressed={current===start+i}
            onClick={()=>chooseDish(start+i)}>
            {item.image ? <img src={item.image.src} loading="lazy" alt=""/> : <i aria-hidden="true">{String(start+i+1).padStart(2,"0")}</i>}
            <span><small>{item.city}</small>{item.name}</span>
            <Arrow angle={-45}/>
          </button>)}
        {pages>1 && <div className="menu-pages">
          <button aria-label="Trang trước" disabled={!start} onClick={()=>chooseDish(start-5)}><Arrow angle={180}/></button>
          <label>Trang <select aria-label="Trang thực đơn" value={start/5} onChange={e=>chooseDish(+e.target.value*5)}>
            {Array.from({length:pages},(_,i)=><option key={i} value={i}>{i+1}</option>)}
          </select> / {pages}</label>
          <button aria-label="Trang tiếp theo" disabled={start+5>=matches.length} onClick={()=>chooseDish(start+5)}><Arrow/></button>
        </div>}
      </div>}
    </div>}
  </section>;
}

function Arrow({angle=0}) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path transform={`rotate(${angle} 12 12)`} d="M4 12h16m-7-7 7 7-7 7"/>
  </svg>;
}

const escapes = {
  Núi: ["sapa","ta-xua","ha-giang","moc-chau","mu-cang-chai","cao-bang"],
  Biển: ["phu-quoc","quy-nhon","nha-trang","phu-yen","da-nang","ha-long"],
  Phố: ["hoi-an","ha-noi","hue","da-lat","can-tho"],
};

function Postcard({places,open}) {
  const [theme,choose] = useState("Núi");
  const [index,setIndex] = useState(0);
  const options = escapes[theme].map(id=>places[id]).filter(Boolean);
  if (!options.length) return null;
  const place = options[index % options.length];
  return <aside className="postcard" aria-label="Gợi ý điểm đến" onPointerDown={e=>e.stopPropagation()}>
    <div className="postmark"><small>Đi đâu tiếp?</small>
      <svg width="54" height="24" viewBox="0 0 54 24" fill="none" stroke="currentColor" aria-hidden="true">
        {[5,10,15].map(y=><path key={y} d={`M1 ${y} q7 -5 14 0 t14 0 t14 0`}/>)}
        <circle cx="42" cy="12" r="11"/><circle cx="42" cy="12" r="8"/>
      </svg>
    </div>
    <button className="postview" onClick={()=>open({kind:"discover",destination:place.id})}>
      <img key={place.id} src={place.photo.url} alt=""/>
      <span aria-live="polite">{place.name}</span><Arrow angle={-45}/>
    </button>
    <div className="postchoices">
      {Object.keys(escapes).map(label=><button key={label} aria-pressed={theme===label}
        onClick={()=>{choose(label);setIndex(0)}}>{label}</button>)}
      <button title="Đổi gợi ý" aria-label="Đổi gợi ý" onClick={()=>setIndex(i=>i+1)}>
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3q2 0 4-3m4-6q2-3 4-3h3m-3-3 3 3-3 3"/></svg>
      </button>
    </div>
  </aside>;
}

function PageCopy({entry}) {
  const [,name,,headline,emphasis,description] = entry;
  return <div className="welcome">
    <small>Việt Nam • {name}</small>
    <h1>{headline} <em>{emphasis}</em></h1>
    <p>{description}</p>
  </div>;
}

function Brand() {
  return <a className="signature" href="/" aria-label="Smart Travel Companion">
    <svg width="48" height="40" viewBox="0 0 48 40" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
      <circle cx="25" cy="16" r="7"/><path d="M2 30 16 14 31 30 M25 24 35 13 46 26 M7 31 Q16 26 25 31 T43 31 M14 36 Q19 33 25 36 T36 36 M25 1v5 M12 5l4 4 M38 5l-4 4"/>
    </svg>
    <span>Smart Travel<small>Companion</small></span>
  </a>;
}

export default function Home() {
  const [tool, showTool] = useState(null);
  const [session,setSession]=useState("");
  const [user,setUser]=useState(null);
  function signOut() {
    sessionStorage.removeItem(tokenKey);
    setSession("");
    setUser(null);
  }
  useEffect(()=>{
    if(!session) return;
    const controller=new AbortController();
    fetch("/auth/me",{headers:{Authorization:"Bearer "+session},signal:controller.signal,cache:"no-store"})
      .then(async response=>{
        if(response.status===401 || response.status===403) {
          if(!controller.signal.aborted && sessionStorage.getItem(tokenKey)===session) signOut();
          return;
        }
        if(!response.ok) throw Error();
        const profile=await response.json();
        if(!controller.signal.aborted) setUser(profile);
      }).catch(()=>{if(!controller.signal.aborted) setUser(null);});
    return ()=>controller.abort();
  },[session]);
  function syncPanel() {
    const params = new URLSearchParams(location.search);
    const kind = location.hash === "#trips" ? "trips" : params.get("panel");
    showTool(["trips","calendar","plan","login","book","split"].includes(kind) ? {
      tab:params.get("tab"), code:params.get("board"),
      kind, editId:params.get("edit"), destination:params.get("destination"),
      date:params.get("date"), next:params.get("next"), key:location.href,
    } : null);
    setSession(sessionStorage.getItem(tokenKey) || "");
  }
  function navigate(path, replace=false) {
    history[replace ? "replaceState" : "pushState"](null, "", path);
    syncPanel();
    if (location.hash === "#regions") document.getElementById("regions")?.scrollIntoView();
  }
  function setTool(next) {
    if (["trips","calendar","plan","login","book"].includes(next?.kind)) {
      const params = new URLSearchParams({panel:next.kind});
      if(next.tab) params.set("tab",next.tab);
      if (next.kind === "plan" && next.destination) params.set("destination",next.destination);
      if (next.date) params.set("date",next.date);
      navigate("/?"+params);
    } else {
      if (location.search || location.hash === "#trips") history.replaceState(null,"","/");
      showTool(next);
    }
  }
  const plan = (destination, date) => setTool({ kind: "plan", destination, date });
  const [selection,setSelection]=useState({id:"",revision:0});
  function showFood(id) {
    setSelection(previous=>({id,revision:previous.revision+1}));
  }
  useLayoutEffect(()=>{
    if(!selection.id) return;
    const section=document.getElementById("taste");
    section?.focus({preventScroll:true});
    section?.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  },[selection]);
  const [slide, setSlide] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [visible, setVisible] = useState(true);
  const hero = useRef(null);
  const drag = useRef(null);
  const [turn,setTurn] = useState(0);
  const progress = useRef(0);
  const frame = useRef(0);
  const noMotion = useRef(false);
  const suppressClick = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [menu, setMenu] = useState(false);
  const [places, setPlaces] = useState({});
  const [failed, setFailed] = useState(false);
  function load() {
    setFailed(false);
    request("/destinations").then(({places}) => {
      setPlaces(Object.fromEntries(places.map(p => [p.id,p])));
    }).catch(() => setFailed(true));
  }
  useEffect(() => { load(); }, []);
  useEffect(() => {
    syncPanel();
    window.addEventListener("popstate",syncPanel);
    return () => window.removeEventListener("popstate",syncPanel);
  }, []);
  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const syncMotion = () => {
      noMotion.current = motion.matches;
      setReducedMotion(motion.matches);
    };
    syncMotion();
    let inView = true;
    const syncVisibility = () => setVisible(inView && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      syncVisibility();
    });
    observer.observe(hero.current);
    document.addEventListener("visibilitychange", syncVisibility);
    motion.addEventListener("change", syncMotion);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame.current);
      document.removeEventListener("visibilitychange", syncVisibility);
      motion.removeEventListener("change", syncMotion);
    };
  }, []);
  const playing = visible && !reducedMotion && !menu && !tool;
  function fold(value) {
    progress.current = value;
    const arc = Math.sin(Math.PI * value);
    const style = hero.current.style;
    style.setProperty("--rotation", (value*180)+"deg");
    style.setProperty("--shadow", arc*.52);
    style.setProperty("--paper-light", arc);
  }
  function advance(direction, commit=true) {
    if (frame.current) return;
    const finish = () => {
      if (commit) setSlide(current => (current + direction + slides.length) % slides.length);
      setTurn(0);
      progress.current = 0;
      frame.current = 0;
    };
    if ((noMotion.current && !progress.current) || !direction) return finish();
    setTurn(direction);
    const from = progress.current;
    const to = commit ? 1 : 0;
    const duration = noMotion.current ? 100 : commit ? 820 - 560*from : 280;
    let start;
    function tick(now) {
      start ??= now;
      const t = Math.min(1,Math.max(0,(now-start)/duration));
      const eased = from ? 1-(1-t)**2 : (1-Math.cos(Math.PI*t))/2;
      fold(from+(to-from)*eased);
      if (t<1) frame.current = requestAnimationFrame(tick);
      else finish();
    }
    fold(from);
    frame.current = requestAnimationFrame(tick);
  }
  useEffect(() => {
    if (!playing || dragging) return;
    const timer = setTimeout(() => advance(1), 7000);
    return () => clearTimeout(timer);
  }, [playing, slide, dragging]);
  useEffect(() => {
    const element = hero.current;
    if (menu || tool) return;
    let distance = 0, last = 0, locked = false;
    function wheel(event) {
      if (event.ctrlKey || drag.current) return;
      const horizontal = event.deltaX || (event.shiftKey ? event.deltaY : 0);
      if (!horizontal || (!event.shiftKey && Math.abs(horizontal) <= Math.abs(event.deltaY))) return;
      event.preventDefault();
      // Ignore momentum from a swipe until the trackpad goes quiet or reverses.
      if (event.timeStamp - last > 180 || horizontal * distance < 0) {
        distance = 0;
        locked = false;
      }
      last = event.timeStamp;
      if (locked) return;
      distance += horizontal * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? element.clientWidth : 1);
      if (Math.abs(distance) >= 32) {
        locked = true;
        advance(Math.sign(distance));
      }
    }
    element.addEventListener("wheel",wheel,{passive:false});
    return () => element.removeEventListener("wheel",wheel);
  }, [menu, tool]);
  function startDrag(event) {
    if (!event.isPrimary || event.button !== 0 || menu) return;
    suppressClick.current = false;
    if (frame.current) {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      progress.current = 0;
      setTurn(0);
    }
    drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
    const target = event.target.closest("a,button") || event.currentTarget;
    target.setPointerCapture(event.pointerId);
    setDragging(true);
  }
  function moveDrag(event) {
    const start = drag.current;
    if (start?.pointer !== event.pointerId) return;
    const dx = event.clientX - start.x;
    if (Math.abs(dx) <= Math.abs(event.clientY - start.y)) return;
    setTurn(-Math.sign(dx));
    fold(Math.min(.96,Math.abs(dx)/(event.currentTarget.clientWidth*.7)));
  }
  function finishDrag(event) {
    const start = drag.current;
    if (start?.pointer !== event.pointerId) return;
    drag.current = null;
    setDragging(false);
    const dx = event.clientX - start.x;
    if (event.type === "pointerup" && Math.abs(dx) >= 24 && Math.abs(dx) > Math.abs(event.clientY - start.y)) {
      suppressClick.current = true;
      advance(dx < 0 ? 1 : -1);
    } else if (progress.current) advance(turn,false);
    else setTurn(0);
  }
  const [id, name] = slides[slide];
  const adjacent = slides[(slide+turn+slides.length)%slides.length];
  const {data:weather} = useWeather(weatherLocation(id), visible && !tool);
  useLayoutEffect(() => {
    if (!turn) return;
    const front = hero.current.querySelector(".page-under.front");
    const photoLayer = hero.current.querySelector('.scenery[aria-hidden="false"]');
    front.querySelector("img").style.transform = getComputedStyle(photoLayer).transform;
  }, [turn,id]);
  return <><main className="journey" onKeyDown={e => { if (e.key === "Escape") setMenu(false); }}>
    <section className="panorama" aria-label="Phong cảnh Việt Nam" ref={hero} data-playing={playing}
      data-dragging={dragging} onPointerMove={moveDrag}
      onPointerDown={startDrag} onPointerUp={finishDrag} onPointerCancel={finishDrag}
      onLostPointerCapture={finishDrag} onDragStart={e=>e.preventDefault()}
      onClickCapture={e=>{
        if (suppressClick.current && e.detail) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}>
      {slides.map(([key,,alt],index) => <img className="scenery" key={key} src={photo(key)}
        alt={alt} aria-hidden={index!==slide} fetchPriority={index===0 ? "high" : "low"}/>)}
      <svg className="valley-mist" aria-hidden="true" data-visible={["ta-xua","ninh-binh","cao-bang"].includes(id)}
        viewBox="0 0 800 180" preserveAspectRatio="none">
        <filter id="mist-noise" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency=".012 .034" numOctaves="3" seed="7"/>
          <feColorMatrix values="0 0 0 0 1  0 0 0 0 .98  0 0 0 0 .94  1.2 0 0 0 -.38"/>
        </filter>
        <rect width="800" height="180" filter="url(#mist-noise)"/>
      </svg>
      <header>
        <Brand/>
        <nav className={menu ? "open" : ""} onClick={() => setMenu(false)}>
          <a href="#regions">Điểm đến</a><a href="#taste">Ẩm thực</a>
          <button onClick={()=>setTool({kind:"book"})}>Sổ tay</button><button onClick={()=>setTool({kind:"trips"})}>Chuyến đi của tôi</button>
          {session ? <button className="account-mode" onClick={signOut}><span>{user?.full_name || "Người dùng"}</span>Đăng xuất</button>
            : <button className="account-mode" onClick={()=>setTool({kind:"login"})}><span>Khách</span>Đăng nhập</button>}
          <button className="mobile-plan" onClick={() => plan(id)}>Lên lịch trình AI ↗</button>
        </nav>
        <button className="outline" onClick={() => plan(id)}>Lên lịch trình AI <Arrow angle={-45}/></button>
        <button className="hamburger" aria-expanded={menu} aria-label="Điều hướng" onClick={() => setMenu(!menu)}>{menu ? "×" : "☰"}</button>
      </header>
      <PageCopy entry={slides[slide]}/>
      <Postcard places={places} open={setTool}/>
      <a className="silk" href="#regions">Khám phá thêm <span><Arrow angle={90}/></span></a>
      {turn !== 0 && <div className="page-turn" data-reverse={turn<0} aria-hidden="true">
        {["under","front","back"].map(side=>{
          const entry = side==="front" ? slides[slide] : adjacent;
          return <div className={"page-under "+side} key={side} data-even={slides.indexOf(entry)%2===1}>
            <img src={photo(entry[0])} alt=""/>
            <PageCopy entry={entry}/>
            <div className="page-shading"/>
          </div>;
        })}
      </div>}
      <div className="slidebar">
        <button className="hero-weather" onClick={()=>setTool({kind:"weather",destination:id})} title={"Xem thời tiết tại "+weatherLocation(id)}>
          <strong>{name}</strong>
          <CurrentWeather data={weather}/>
        </button>
        <div className="arrows"><small>0{slide+1}<span aria-hidden="true"/>0{slides.length}</small>
          {[-1,1].map(d => <button key={d} aria-label={d < 0 ? "Ảnh trước" : "Ảnh tiếp theo"} onClick={() => advance(d)}><Arrow angle={d<0 ? 180 : 0}/></button>)}
        </div>
      </div>
    </section>
    <ToolBar open={setTool} destination={id}/>
    <NotebookBar open={setTool}/>
    <Directory places={Object.values(places)} open={setTool} plan={plan} failed={failed} retry={load} showFood={showFood}/>
    <Cuisine key={selection.revision+":"+(user?.id ?? "guest")} user={user} open={setTool} selection={selection} plan={plan} places={places}/>
    <footer><Brand/><button onClick={()=>setTool({kind:"trips"})}>Không gian cá nhân ↗</button><button onClick={()=>setTool({kind:"calendar"})}>Lịch chuyến đi ↗</button>
      <details><summary>Nguồn ảnh</summary>
        {foodCredits.map(({file,author,license,name,url})=>url ?
          <p key={url}><a href={url}>{name}</a> · {author}</p> : <p key={file}>
          <a href={"https://commons.wikimedia.org/wiki/File:"+encodeURIComponent(file)}>{name}</a>
          {" · "}{author}{" · "}{license==="public/domain" ? "Phạm vi công cộng" : <a href={"https://creativecommons.org/"+(license.startsWith("zero")?"publicdomain/":"licenses/")+license+"/"}>
            {license.startsWith("zero")?"CC0":"CC "+license.toUpperCase().replace("/"," ")}
          </a>} · Cắt khung theo thẻ
        </p>)}
        {Object.values(places).map(p => <p key={p.id}>{p.name} · <PhotoCredit photo={p.photo}/></p>)}</details>
      {failed && <button onClick={load}>Tải lại thông tin điểm đến và nguồn ảnh</button>}
    </footer>
  </main>
  <TravelChat key={user?.id ?? "guest"} user={user} places={places} open={setTool} plan={plan}/>
  {tool && <TravelDialog key={tool.key || tool.kind} user={user} places={places} tool={tool} navigate={navigate} plan={plan} close={() => setTool(null)}/>}</>;
}
