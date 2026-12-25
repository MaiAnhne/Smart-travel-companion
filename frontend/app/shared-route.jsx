"use client";

import {useEffect,useState} from "react";
import {request,tokenKey} from "./travel-client";
import Guide from "./route-guide";

function api(path,method="GET",data){
  return request(path,{method,headers:{Authorization:"Bearer "+sessionStorage.getItem(tokenKey),"Content-Type":"application/json"},body:JSON.stringify(data)});
}

export default function Routes({places,code,navigate}){
  const [turns,list]=useState([]);
  const [id,select]=useState("");
  const [board,set]=useState(null);
  const [day,choose]=useState(0);
  const [busy,wait]=useState(true);
  const [note,notify]=useState("");
  const [login,requireLogin]=useState(false);
  const [text,edit]=useState("");
  const [target,change]=useState(1);
  const turn=turns.find(t=>t.id===id);
  const place=places[board?.destination||turn?.destination];
  const days=board?.days||turn?.plan.days||[];
  const visible=days.filter(d=>!day||d.day===day);
  const url=board?location.origin+"/?panel=book&board="+board.code:"";
  useEffect(()=>{
    let active=true;
    if(!sessionStorage.getItem(tokenKey)){requireLogin(true);wait(false);return}
    const valid=/^[a-f0-9-]{36}$/i.test(code||"");
    if(code&&!valid){notify("Liên kết không hợp lệ.");wait(false);return}
    api(code?"/trips/boards/"+code:"/itineraries").then(data=>{
      if(!active)return;
      if(code)set(data);
      else {list(data.turns);select(data.turns[0]?.id||"")}
    }).catch(e=>{if(active)notify(e.message)}).finally(()=>{if(active)wait(false)});
    return ()=>{active=false}
  },[code]);
  async function update(action){
    wait(true);notify("");
    try{
      const path="/trips/boards/";
      if(action==="publish")set(await api(path+"from/"+id,"POST"));
      if(action==="reload")set(await api(path+board.code));
      if(action==="post"){
        set(await api(path+board.code,"POST",{text,day:target}));
        edit("");
      }
      if(action==="remove"){
        await api(path+board.code,"DELETE");
        if(code)navigate("/?panel=book&tab=group",true);
        else {set(null);notify("Đã thu hồi liên kết và xóa đề xuất nhóm.")}
      }
    }catch(e){notify(e.message)}finally{wait(false)}
  }
  if(login)return <><h2>Cùng lên kế hoạch</h2><p>Đăng nhập để xem lịch trình và góp ý cùng bạn bè.</p>
    <button className="ink" onClick={()=>navigate("/?panel=login&next="+encodeURIComponent(location.pathname+location.search))}>Đăng nhập</button></>;
  return <>
    <h2>{place?.name||"Bản đồ hành trình"}</h2>
    {!code&&turns.length>0&&<label>Chọn trong 20 lịch trình gần nhất<select value={id} disabled={busy} onChange={e=>{
      select(e.target.value);set(null);choose(0);change(1);notify("");edit("");
    }}>{turns.map(t=><option value={t.id} key={t.id}>{t.destination_name} · {t.requested_days} ngày · {new Date(t.created_at).toLocaleString("vi-VN")}</option>)}</select></label>}
    {!place&&!busy&&!code&&!note&&<p>Chưa có lịch trình. <a href="/?panel=plan">Tạo lịch trình đầu tiên →</a></p>}
    {place&&<>
      <div className="day-filter">{[0,...days.map(d=>d.day)].map(n=><button key={n} aria-pressed={day===n} onClick={()=>{choose(n);change(n||1)}}>{n?"Ngày "+n:"Toàn chuyến"}</button>)}</div>
      <div className="book-grid route-pair">
        <div><Guide key={place.id+":"+day} place={place} initialTab="map" days={visible} date={turn?.start_date}/>
        <p>Chỉ ghim các điểm có tọa độ. Danh sách bên cạnh gồm cả điểm ăn uống.</p></div>
        <div className="route-timeline">{visible.map(d=><div key={d.day}><h3>Ngày {d.day}</h3>
          {d.activities.map((a,i)=><p key={i}><b>{a.time}　</b>{a.place}</p>)}
          {board?.notes.filter(n=>n.day===d.day).map((n,i)=><blockquote key={i}><b>{n.author}</b> · {n.text}</blockquote>)}
        </div>)}</div>
      </div>
      {!board?<><p>Người có liên kết và đã đăng nhập có thể xem giờ, điểm dừng và thêm đề xuất. Ngân sách, ảnh và ghi chú cá nhân vẫn riêng tư.</p>
        <button className="ink" disabled={busy} onClick={()=>update("publish")}>Tạo hoặc mở bảng nhóm →</button></>:<>
        <label>Liên kết nhóm · chỉ gửi cho người bạn tin tưởng<input value={url} readOnly onFocus={e=>e.target.select()}/></label>
        <button onClick={async()=>{
          try {await navigator.clipboard.writeText(url);notify("Đã sao chép.")}
          catch {notify("Chọn và sao chép liên kết ở trên.")}
        }}>Sao chép</button>
        <button disabled={busy} onClick={()=>update("reload")}>Tải lại góp ý</button>
        {board.mine&&<button disabled={busy} onClick={()=>confirm("Thu hồi liên kết và xóa mọi góp ý?")&&update("remove")}>Thu hồi liên kết</button>}
        <form onSubmit={e=>{e.preventDefault();update("post")}}>
          <label>Đề xuất cho ngày<select value={target} onChange={e=>{change(+e.target.value);choose(+e.target.value)}}>{days.map(d=><option key={d.day} value={d.day}>{d.day}</option>)}</select></label>
          <textarea required maxLength={360} value={text} onChange={e=>edit(e.target.value)} aria-label="Đề xuất" placeholder="Mình ghé chợ sáng trước nhé?"/>
          <button className="ink" disabled={busy||!text.trim()}>Gửi đề xuất kèm tên của bạn</button>
        </form>
      </>}
    </>}
    <p role="status">{busy?"Đang tải…":note}</p>
  </>
}
