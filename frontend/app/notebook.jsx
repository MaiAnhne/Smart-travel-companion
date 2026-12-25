"use client";

import {useEffect,useState,useRef} from "react";
import dynamic from "next/dynamic";
import {money, request, tokenKey, dayValue} from "./travel-client";

const Routes = dynamic(()=>import("./shared-route"));
const tabs = {stats:"Tổng quan",passport:"Hộ chiếu",journal:"Nhật ký",quiz:"Tìm điểm đến",group:"Bản đồ & nhóm"};
const choices = [
  ["Bạn muốn thức dậy ở đâu?", "Bên biển", "Giữa núi rừng", "Trong phố cổ"],
  ["Bạn có bao nhiêu thời gian?", "2 ngày", "3 ngày", "4 ngày"],
  ["Bạn thích làm gì nhất?", "Nghỉ ngơi", "Khám phá", "Ăn món địa phương"]
];
const pools = [
  ["phu-quoc","ha-long","quy-nhon","nha-trang","da-nang"],
  ["moc-chau","ha-giang","sapa","ta-xua","cao-bang"],
  ["hoi-an","hue","ha-noi"]
];

export function NotebookBar({open}) {
  const [dark,setDark]=useState(false);
  function theme(value){
    document.documentElement.classList.toggle("night",value);
    setDark(value);
    try {localStorage.setItem("travel-night",String(value))} catch {}
  }
  useEffect(()=>{try {theme(localStorage.getItem("travel-night")==="true")} catch {}},[]);
  return <div className="book-bar">
    <button onClick={()=>open({kind:"book",tab:"quiz"})}>✦　Chuyến đi nào hợp với bạn?　→</button>
    <button onClick={()=>open({kind:"book",tab:"passport"})}>Hộ chiếu & nhật ký ↗</button>
    <button aria-pressed={dark} onClick={()=>theme(!dark)}>{dark?"☀　Chế độ sáng":"☾　Chế độ tối"}</button>
  </div>
}

function Quiz({places,plan}){
  const [answers,set]=useState([0,1,0]);
  const [result,show]=useState(null);
  const [busy,wait]=useState(false);
  async function find(){
    wait(true);
    const [m,d,a]=answers;
    const rank=id=> (pools[m].indexOf(id)===a?3:0)+(places[id].days.includes(String(d+2))?4:0);
    const options=pools[m].filter(id=>places[id]).sort((x,y)=>rank(y)-rank(x));
    const place=places[options[0]];
    if(!place){wait(false);return}
    show({place});
    try {
      const reply=await request("/destinations/quiz",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({candidates:options,days:d+2,activity:a}),signal:AbortSignal.timeout(90000)});
      if(reply.source==="ollama" && places[reply.destination]) show({place:places[reply.destination],reason:reply.reason});
    } catch {} finally {wait(false)}
  }
  return <div className="book-grid"><div>
    <h2>Gu du lịch của bạn</h2>
    {choices.map(([title,...values],i)=><fieldset key={title} disabled={busy}><legend>{i+1}. {title}</legend>
      {values.map((v,j)=><button key={v} aria-pressed={answers[i]===j} onClick={()=>{show(null);set(answers.map((n,k)=>k===i?j:n))}}>{v}</button>)}
    </fieldset>)}
    <button className="ink" disabled={busy} onClick={find}>{busy?"Đang hỏi AI…":"Xem gợi ý & hỏi AI →"}</button>
  </div><div className="book-result" aria-live="polite">
    <img src={(result?.place||places[pools[answers[0]][0]])?.photo.url} alt=""/>
    {result ? <><small>{result.reason?"Gợi ý của AI":"Dựa trên danh mục"} · {result.place.days} ngày</small>
      <h2>{result.place.name}</h2><p>{result.reason||result.place.description}</p>
      <button className="ink" onClick={()=>plan(result.place.id)}>Lên lịch trình →</button></>:<p>Chọn ba câu trả lời để tìm điểm đến và nhận gợi ý trải nghiệm.</p>}
  </div></div>
}

function Stats({stamps,entries,navigate}){
  const [book,set]=useState({entries:[],names:[]});
  useEffect(()=>{try{const saved=JSON.parse(localStorage.getItem("smart-travel-expenses-v1"));if(saved?.entries&&saved.names)set(saved)}catch{}},[]);
  const total=book.entries.reduce((s,e)=>s+e.amount,0);
  return <>
    <div className="book-metrics">{[[Object.keys(stamps).length,"Điểm đã đến"],[entries.length,"Trang nhật ký"],[money.format(total),"Tổng chi nhóm"]].map(([n,t])=><div key={t}><small>{t}</small><strong>{n}</strong></div>)}</div>
    <h2>Chi tiêu theo người trả</h2>
    <p>Sổ chi nhóm trên thiết bị này · {book.entries.length} khoản</p>
    {total>0 && book.names.map((name,i)=>{
      const paid=book.entries.filter(e=>e.payer===i).reduce((s,e)=>s+e.amount,0);
      return <div key={i} className="paid"><span>{name}</span><b>{money.format(paid)}</b><progress aria-label={name} max={total} value={paid}/></div>
    })}
    <button className="ink" onClick={()=>navigate("/?panel=split")}>Mở sổ chi nhóm →</button>
  </>
}

// Photos stay in the browser's IndexedDB, separate from shared routes.
function storage(key,value){
  return new Promise((resolve,reject)=>{
    const db=indexedDB.open("travel-notebooks",1);
    db.onupgradeneeded=()=>db.result.createObjectStore("profiles");
    db.onerror=()=>reject(db.error);
    db.onsuccess=()=>{
      const tx=db.result.transaction("profiles",value?"readwrite":"readonly");
      const store=tx.objectStore("profiles");
      const op=value?store.put(value,key):store.get(key);
      tx.oncomplete=()=>{db.result.close();resolve(op.result)};
      tx.onabort=()=>{db.result.close();reject(tx.error)};
    }
  })
}

async function shrink(file){
  if(file.size>12000000)throw Error();
  const image=await createImageBitmap(file);
  const scale=Math.min(1,1200/Math.max(image.width,image.height));
  const canvas=document.createElement("canvas");
  canvas.width=Math.max(1,image.width*scale);
  canvas.height=Math.max(1,image.height*scale);
  canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
  image.close();
  return canvas.toDataURL("image/jpeg",.8);
}

function Journal({places,entries,save,busy}){
  const [error,setError]=useState("");
  const [processing,setProcessing]=useState(false);
  const today=dayValue(new Date());
  async function add(event){
    event.preventDefault();
    const form=event.currentTarget;
    const data=new FormData(form);
    const files=data.getAll("photos").filter(file=>file.size);
    if(files.length>4 || !data.get("note").trim()){setError("Nhập ghi chú và chọn tối đa 4 ảnh.");return}
    setProcessing(true);setError("");
    try {
      const photos=[];
      for(const file of files) photos.push(await shrink(file));
      const entry={id:crypto.randomUUID(),place:data.get("place"),date:data.get("date"),note:data.get("note").trim(),photos};
      if(await save([entry,...entries]))form.reset();
    }catch{setError("Không đọc được ảnh. Hãy chọn ảnh nhỏ hơn 12 MB.")}
    finally{setProcessing(false)}
  }
  return <div className="book-grid"><form onSubmit={add}>
    <h2>Ghi lại một ngày</h2>
    <label>Điểm đến<select name="place">{Object.values(places).map(p=><option key={p.id}>{p.name}</option>)}</select></label>
    <label>Ngày đi<input type="date" name="date" required max={today} defaultValue={today}/></label>
    <label>Kỷ niệm<textarea required name="note" rows="4" maxLength={2400} placeholder="Điều gì khiến bạn nhớ nhất?"/></label>
    <label>Album · tối đa 4 ảnh mỗi bài<input type="file" name="photos" multiple accept="image/jpeg,image/png,image/webp"/></label>
    {error&&<p role="alert">{error}</p>}
    <button className="ink" disabled={busy||processing}>Lưu nhật ký</button>
  </form><div>
    {!entries.length&&<div className="book-result"><img src={places["hoi-an"]?.photo.url} alt=""/><p>Ảnh và câu chuyện của bạn sẽ xuất hiện ở đây.</p></div>}
    {entries.map(e=><article key={e.id}><small>{e.date}</small><h2>{e.place}</h2><p>{e.note}</p>
      {e.photos.map((src,i)=><a key={i} href={src} download={e.place+"-"+i+".jpg"}><img alt={"Tải ảnh "+(i+1)} src={src}/></a>)}
      <button disabled={busy||processing} onClick={()=>confirm("Xóa bài và ảnh này?")&&save(entries.filter(x=>x.id!==e.id))}>Xóa bài</button>
    </article>)}
  </div></div>
}

function Passport({places,stamps,busy,save}){
  const [place,select]=useState(null);
  const dialog=useRef(null);
  const today=dayValue(new Date());
  const date=place&&stamps[place.id];
  const [failed,warn]=useState(false);
  useEffect(()=>{if(place)dialog.current.showModal()},[place]);
  async function update(value){
    const next={...stamps};
    if(value)next[place.id]=value;
    else delete next[place.id];
    if(await save(next))dialog.current.close();
    else warn(true);
  }
  return <>
    <h2>Hộ chiếu Việt Nam</h2>
    <p>{Object.keys(stamps).length} / {Object.keys(places).length} điểm đến · Chọn một nơi để ghi hoặc sửa ngày đã đến.</p>
    <div className="stamps">{Object.values(places).map(p=><button key={p.id} disabled={busy} aria-pressed={!!stamps[p.id]}
      onClick={()=>{warn(false);select(p)}}><img src={p.photo.url} loading="lazy" alt=""/><span>{p.name}</span>
      {stamps[p.id]&&<strong>Đã đến<br/>{stamps[p.id].split("-").reverse().join("/")}</strong>}</button>)}</div>
    <dialog ref={dialog} className="stamp-editor" aria-labelledby="stamp-city" onClose={()=>select(null)}>
      {place&&<form onSubmit={e=>{e.preventDefault();update(e.currentTarget.elements.visit.value)}}>
        <img src={place.photo.url} alt=""/>
        <h2 id="stamp-city">{place.name}</h2>
        <label>Ngày đã đến<input name="visit" type="date" required max={today} defaultValue={date||today}/></label>
        {failed&&<p role="alert">Chưa lưu được. Kiểm tra bộ nhớ trình duyệt.</p>}
        <button className="ink" disabled={busy}>{date?"Lưu ngày":"Đóng dấu"}</button>
        <button type="button" disabled={busy} onClick={()=>dialog.current.close()}>Hủy</button>
        {date&&<button type="button" disabled={busy} onClick={()=>update(null)}>Bỏ dấu</button>}
      </form>}
    </dialog>
  </>
}

export function Notebook({places,user,tool,navigate,plan}){
  const [tab,select]=useState(tool.code?"group":Object.hasOwn(tabs,tool.tab)?tool.tab:"stats");
  const [data,set]=useState(null);
  const [busy,wait]=useState(false);
  const [error,warn]=useState("");
  const key=user?.email||"guest";
  useEffect(()=>{storage(key).then(x=>set(x||{entries:[],stamps:{}})).catch(()=>warn("Không mở được bộ nhớ trình duyệt."))},[key]);
  async function save(next){
    wait(true);warn("");
    try{await storage(key,next);set(next);return true}
    catch{warn("Không lưu được. Hãy kiểm tra dung lượng thiết bị.");return false}
    finally{wait(false)}
  }
  const ready=Object.keys(places).length>0;
  return <div className="notebook">
    <nav>{Object.entries(tabs).map(([k,label])=><button key={k} disabled={busy} aria-pressed={k===tab} onClick={()=>select(k)}>{label}</button>)}</nav>
    {error&&<p role="alert">{error}</p>}
    {!ready?<p>Đang tải điểm đến…</p>:tab==="quiz"?<Quiz places={places} plan={plan}/>:tab==="group"?<Routes places={places} code={tool.code} navigate={navigate}/>:data&&<>
      <p className="local-note">{user?.full_name||"Khách"} · Hộ chiếu và nhật ký chỉ lưu trên trình duyệt này.</p>
      {tab==="stats"&&<Stats {...data} navigate={navigate}/>}
      {tab==="journal"&&<Journal places={places} entries={data.entries} busy={busy} save={entries=>save({...data,entries})}/>}
      {tab==="passport"&&<Passport places={places} stamps={data.stamps} busy={busy} save={stamps=>save({...data,stamps})}/>}
    </>}
  </div>
}
