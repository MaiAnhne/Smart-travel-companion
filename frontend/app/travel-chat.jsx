"use client";

import {useEffect, useRef, useState} from "react";
import {favoritesKey} from "./travel-client";
import dynamic from "next/dynamic";
const Guide=dynamic(()=>import("./route-guide"));
import "./travel-chat.css";

function Spark() {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
    <path d="M10 4Q11 12 19 13Q11 14 10 22Q9 14 1 13Q9 12 10 4Z"/>
    <path d="M19 1Q19 5 23 5Q19 5 19 9Q19 5 15 5Q19 5 19 1Z"/>
  </svg>;
}

export default function TravelChat({places,open,plan,user}) {
  const dialog=useRef(null);
  const log=useRef(null);
  const pending=useRef(null);
  const [draft,setDraft]=useState("");
  const [turns,setTurns]=useState([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [partial,setPartial]=useState("");
  const last=turns.at(-1);
  const place=last?.destinations.length===1 ? places[last.destinations[0]] : null;
  useEffect(()=>()=>pending.current?.abort(),[]);
  useEffect(()=>{log.current.scrollTop=log.current.scrollHeight;},[turns,busy,error,partial]);

  function reset() {
    pending.current?.abort();
    pending.current=null;
    setBusy(false);
    setDraft("");
    setError("");
    setTurns([]);
    setPartial("");
  }
  async function ask(value) {
    const message=value.trim();
    if(!message || pending.current) return;
    const controller=new AbortController();
    pending.current=controller;
    setDraft("");
    setError("");
    setBusy(message);
    setPartial("");
    const timeout=setTimeout(()=>controller.abort(),120000);
    try {
      let favorites=[];
      try {if(user) favorites=(localStorage.getItem(favoritesKey)||"").split(",").filter(Boolean).slice(0,42);} catch {}
      const response=await fetch("/destinations/chat",{
        method:"POST",headers:{"Content-Type":"application/json"},signal:controller.signal,
        body:JSON.stringify({message,stream:true,member:!!user,favorites,destination:place?.id || "",
          history:turns.slice(-12).map(t=>({question:t.question,message:t.message.slice(0,4000)}))}),
      });
      if(!response.ok) throw Error();
      const reply={message:"",destinations:[]};
      if(response.headers.get("content-type")?.includes("ndjson")){
        const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer="";
        while(true){
          const {value,done}=await reader.read();
          if(done) break;
          if(pending.current!==controller) return;
          buffer+=value;
          const lines=buffer.split("\n");
          buffer=lines.pop();
          for(const line of lines){
            if(!line) continue;
            const {delta,...fields}=JSON.parse(line);
            Object.assign(reply,fields);
            if(delta){reply.message+=delta;setPartial(reply.message);}
          }
        }
        if(!reply.done || !reply.message) throw Error();
      }else Object.assign(reply,await response.json());
      if(pending.current===controller) setTurns(old=>[...old.slice(-19),{question:message,...reply}]);
    } catch {
      if(pending.current===controller) {
        setDraft(message);
        setError("Chưa nhận được câu trả lời. Bạn có thể gửi lại câu hỏi.");
      }
    } finally {
      clearTimeout(timeout);
      if(pending.current===controller) {
        pending.current=null;
        setBusy(false);
      }
    }
  }
  function go(kind,id) {
    dialog.current.close();
    if(kind==="plan") plan(id);
    else open({kind,destination:id});
  }
  const park=place?.entertainment?.find(v=>v.name.startsWith("VinWonders ") && ["hoi-an","nha-trang","phu-quoc"].includes(place.id));
  const suggestions=place ? [...(park ? ["Giá vé "+park.name] : []),"Ăn gì ở đó?","Tính chi phí","Lập lịch trình","Thời tiết ngày mai","Xem bản đồ"] :
    last?.destinations.length>1 ? last.destinations.map(id=>places[id]).filter(Boolean).map(p=>p.name+" có gì chơi?") :
    [user?"Gợi ý từ điểm đã lưu":"Nha Trang có gì chơi?","Huế ăn gì?","Đi biển ở đâu?"];
  return <>
    <button className="chat-launch" aria-haspopup="dialog" aria-label="Hỏi trợ lý AI" onClick={()=>{
      dialog.current.showModal();
      log.current.scrollTop=log.current.scrollHeight;
    }}><Spark/><span>Hỏi AI</span></button>
    <dialog ref={dialog} className="travel-chat" aria-labelledby="chat-title" onClick={e=>{
      if(e.target===dialog.current) dialog.current.close();
    }}>
      <div className="chat-panel">
        <header><Spark/><h2 id="chat-title">Trợ lý du lịch</h2>
          <button onClick={reset}>Chat mới</button>
          <button aria-label="Đóng trò chuyện" onClick={()=>dialog.current.close()}>×</button>
        </header>
        <div className="chat-log" role="log" ref={log}>
          <p>{user ? "Chào "+user.full_name+"! " : ""}Bạn muốn đi đâu? Cho mình biết số người, số ngày và ngân sách để mình gợi ý nhé.</p>
          {turns.map((turn,i)=><div key={i}>
            <p className="chat-question">{turn.question}</p>
            <p>{turn.message}</p>
            {turn.sources?.length>0 && <details className="chat-sources">
              <summary>Kiểm tra giá và nguồn</summary>
              {turn.sources.map(s=><a key={s.url} href={s.url} target="_blank" rel="noreferrer">{s.label} · {s.source} ↗</a>)}
            </details>}
            <small>{turn.ticketUrl ? <a href={turn.ticketUrl} target="_blank" rel="noreferrer">Xem bảng giá chính thức ↗</a> : turn.source==="ollama"?"AI · Qwen3 trên máy":({ticket:"Tra cứu vé",plan:"Lịch trình gợi ý",cost:"Dự toán tham khảo",weather:"Open-Meteo",map:"Bản đồ điểm đến"}[turn.tool] || "Tra cứu từ cẩm nang")}</small>
            {turn.stayUrl && <p><a href={turn.stayUrl} target="_blank" rel="noreferrer">Tìm chỗ ở trên Google Maps ↗</a></p>}
            {["weather","map"].includes(turn.tool) && places[turn.destinations[0]] &&
              <Guide key={turn.question+i} place={places[turn.destinations[0]]} date={turn.date} initialTab={turn.tool}/>}
            {turn.destinations.map(id=>places[id] && <div className="chat-links" key={id}>
              <button onClick={()=>go("discover",id)}>{places[id].name} ↗</button>
              {turn.destinations.length===1 && <>
                <button onClick={()=>go("map",id)}>Bản đồ</button>
                <button onClick={()=>go("weather",id)}>Thời tiết</button>
                <button onClick={()=>go("plan",id)}>Lên lịch</button>
              </>}
            </div>)}
          </div>)}
          {busy && <><p className="chat-question">{busy}</p>{partial?<p>{partial}</p>:<small>Đang tìm gợi ý…</small>}</>}
          {error && <p role="alert">{error}</p>}
        </div>
        <div className="chat-prompts">{suggestions.map(q=><button key={q} disabled={busy} onClick={()=>ask(q)}>{q}</button>)}</div>
        <form onSubmit={e=>{e.preventDefault();ask(draft);}}>
          <input aria-label="Câu hỏi du lịch" placeholder="Nhập câu hỏi…" maxLength={500} value={draft} readOnly={busy} onChange={e=>setDraft(e.target.value)}/>
          {busy ? <button type="button" aria-label="Dừng trả lời" onClick={()=>{pending.current?.abort();pending.current=null;setDraft(busy);setBusy(false);}}>■</button>
            : <button disabled={!draft.trim()} aria-label="Gửi câu hỏi">↑</button>}
        </form>
      </div>
    </dialog>
  </>;
}
