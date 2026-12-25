import {useState} from "react";
import {money} from "./travel-client";

function useSaved(key, initial) {
  const [data, setData] = useState(() => {
    try { return JSON.parse(localStorage.getItem(key)) ?? initial(); }
    catch { return initial(); }
  });
  const [error, setError] = useState(false);
  function save(next) {
    setData(next);
    try { localStorage.setItem(key, JSON.stringify(next)); setError(false); }
    catch { setError(true); }
  }
  return [data, save, <small role="status">{error ? "Không lưu được trên thiết bị. Dữ liệu chỉ còn trong cửa sổ này." : "Lưu riêng trên trình duyệt này."}</small>];
}

const kits = {
  "Cơ bản": ["Giấy tờ và vé","Trang phục và giày","Sạc và pin dự phòng","Đồ dùng cá nhân"],
  "Đi biển": ["Đồ bơi","Kem chống nắng","Túi chống nước","Dép đi biển"],
  "Leo núi": ["Giày bám đường","Áo mưa nhẹ","Đèn pin","Bình nước","Bộ sơ cứu"],
  "Trời lạnh": ["Áo khoác ấm","Khăn và găng tay","Tất dày","Son dưỡng"],
};

export function Packing() {
  const [bag, save, note] = useSaved("smart-travel-bag-v2", () => {
    let old = [];
    try { old = localStorage.getItem("smart-travel-packing")?.split(",") || []; } catch {}
    return {styles:[], custom:[], done:kits["Cơ bản"].filter((_,i)=>old.includes(["papers","clothes","power","personal"][i]))};
  });
  const [item, setItem] = useState("");
  const items = [...new Set([...kits["Cơ bản"], ...bag.styles.flatMap(s=>kits[s]), ...bag.custom])];
  const count = items.filter(i=>bag.done.includes(i)).length;
  const toggle = (list,i) => list.includes(i) ? list.filter(x=>x!==i) : [...list,i];
  const duplicate = items.some(i=>i.toLowerCase()===item.trim().toLowerCase());
  return <section className="kit">
    <div className="kit-summary"><strong>{count===items.length ? "Đã soạn đủ đồ!" : "Còn "+(items.length-count)+" món cần soạn"}</strong>
      <progress max={items.length} value={count} aria-label="Hành lý đã chuẩn bị"/>{count} / {items.length} đã xong</div>
    <div className="kit-row">{Object.keys(kits).slice(1).map(s=><button key={s} aria-pressed={bag.styles.includes(s)}
      onClick={()=>save({...bag,styles:toggle(bag.styles,s)})}>{bag.styles.includes(s)?"✓ ":"+ "}{s}</button>)}</div>
    <form className="kit-row" onSubmit={e=>{e.preventDefault(); if(item.trim()&&!duplicate){save({...bag,custom:[item.trim(),...bag.custom]});setItem("");}}}>
      <input aria-label="Món đồ" placeholder="Thêm đồ riêng, ví dụ máy ảnh" maxLength={60} value={item} onChange={e=>setItem(e.target.value)}/>
      <button disabled={!item.trim()||duplicate}>Thêm</button>
    </form>
    {duplicate && <small>Đã có trong danh sách.</small>}
    <div>{items.map(i=><div className="kit-line" key={i}>
      <label><input type="checkbox" checked={bag.done.includes(i)} onChange={()=>save({...bag,done:toggle(bag.done,i)})}/>{i}</label>
      {bag.custom.includes(i)&&<button aria-label={"Xóa "+i} onClick={()=>save({...bag,custom:bag.custom.filter(x=>x!==i),done:bag.done.filter(x=>x!==i)})}>×</button>}
    </div>)}</div>
    <button disabled={!bag.done.length} onClick={()=>save({...bag,done:[]})}>Bỏ chọn tất cả</button>{note}
  </section>;
}

function settle(names, entries, total) {
  const balances = names.map((_,i)=>-Math.floor(total/names.length)-Number(i<total%names.length));
  for (const {payer,amount} of entries) balances[payer]+=amount;
  const payments=[];
  let receiver=0;
  for(let i=0;i<names.length;i++) {
    while(balances[i]<0) {
      while(balances[receiver]<=0) receiver++;
      const amount=Math.min(-balances[i],balances[receiver]);
      balances[i]+=amount;
      balances[receiver]-=amount;
      payments.push([names[i],names[receiver],amount]);
    }
  }
  return payments;
}

export function GroupExpenses({children}) {
  const [quick,setQuick]=useState(false);
  const [book,save,note]=useSaved("smart-travel-expenses-v1",()=>({names:["Bạn","Bạn 2"],entries:[]}));
  const {names,entries}=book;
  const [payer,setPayer]=useState(0);
  const [title,setTitle]=useState("");
  const [amount,setAmount]=useState("");
  const total=entries.reduce((sum,e)=>sum+e.amount,0);
  const labels=names.map(n=>n.trim());
  const valid=labels.every(Boolean)&&new Set(labels.map(n=>n.toLowerCase())).size===names.length;
  const payments=settle(labels,entries,total);
  const canAdd=valid && +amount>0 && Number.isSafeInteger(total+Number(amount));
  return <section className="kit">
    <div className="kit-row">{["Sổ chi nhóm","Chia nhanh"].map((s,i)=><button key={s} aria-pressed={quick===!!i} onClick={()=>setQuick(!!i)}>{s}</button>)}</div>
    {quick ? children : <>
      <div className="kit-summary" aria-live="polite"><strong>{money.format(total)}</strong>
        {names.length} người · {money.format(Math.floor(total/names.length))} / người
        {total%names.length>0 && <small>{total%names.length} người đầu đóng thêm 1 đồng.</small>}
        {valid && payments.map(([from,to,value],i)=><div key={i}>{from} → {to} · <b>{money.format(value)}</b></div>)}
        {valid && total>0 && !payments.length && <div>Nhóm đã chia đều.</div>}
      </div>
      <div>Chia đều mọi khoản cho cả nhóm</div>
      <div className="kit-row">{names.map((n,i)=><input key={i} aria-label={"Người "+(i+1)} maxLength={24} value={n}
        onChange={e=>save({...book,names:names.map((v,j)=>j===i?e.target.value:v)})}/>)}
        <button disabled={names.length>=100} onClick={()=>save({...book,names:[...names,"Bạn "+(names.length+1)]})}>+ Người</button>
        {names.length>2 && <button disabled={entries.some(e=>e.payer===names.length-1)} onClick={()=>{setPayer(0);save({...book,names:names.slice(0,-1)});}}>Bớt người cuối</button>}
      </div>
      {!valid && <small>Nhập tên riêng cho từng người, tránh trùng tên.</small>}
      <form className="kit-row" onSubmit={e=>{e.preventDefault();if(!canAdd)return;
        save({...book,entries:[{title:title.trim()||"Chi chung",amount:+amount,payer},...entries]});setTitle("");setAmount("");}}>
        <select aria-label="Người trả" value={payer} onChange={e=>setPayer(+e.target.value)}>{names.map((n,i)=><option key={i} value={i}>{n} trả</option>)}</select>
        <input aria-label="Khoản chi" placeholder="Ăn trưa, taxi…" maxLength={50} value={title} onChange={e=>setTitle(e.target.value)}/>
        <input inputMode="numeric" aria-label="Số tiền" placeholder="Số tiền (đồng)" value={amount?Number(amount).toLocaleString("vi-VN"):""} onChange={e=>{const n=e.target.value.replaceAll(".","");if(/^\d{0,14}$/.test(n))setAmount(n);}}/>
        <button disabled={!canAdd}>Ghi khoản chi</button>
      </form>
      <div>{entries.map((e,i)=><div className="kit-line" key={i}><span>{e.title} · {names[e.payer]}</span><b>{money.format(e.amount)}</b>
        <button aria-label={"Xóa "+e.title} onClick={()=>save({...book,entries:entries.filter((_,j)=>j!==i)})}>×</button></div>)}</div>
      {note}
    </>}
  </section>;
}
