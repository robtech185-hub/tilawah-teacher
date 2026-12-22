/* المصحف داخل الحصة: جاهز للمعلم، وللطالب بإذن المعلم فقط */
(function(){
const ar=n=>String(n).replace(/\d/g,d=>"٠١٢٣٤٥٦٧٨٩"[d]);
const API="https://api.alquran.cloud/v1/";
const img=p=>"https://android.quran.com/data/width_1024/page"+String(p).padStart(3,"0")+".png";
const css=`@media(orientation:landscape){.mq{top:8px!important;right:auto!important;height:auto!important;width:44%}}
.mq{position:absolute;left:8px;right:8px;bottom:96px;height:48%;border-radius:18px;overflow:hidden;box-shadow:0 8px 30px #0007;border:2px solid #b8943f;z-index:40;display:flex;flex-direction:column;background:#f6f1e1;color:#1b1b1b}.mq[hidden],.mq-ask[hidden]{display:none}
.mq-h{display:flex;flex-wrap:wrap;gap:6px;padding:8px;background:#1c4232;justify-content:center}.mq button,.mq select,.mq input,.mq-ask button{font:700 14px Tajawal,sans-serif;border:0;border-radius:8px;padding:8px 10px;background:#fff;color:#1c4232}
.mq input{width:70px}.mq select{max-width:150px}.mq .on{background:#e5b84b}.mq-b{flex:1;overflow:auto;text-align:center;padding:8px}.mq-b img{width:100%;max-width:640px}
.mq-t{font:26px/2.3 "Amiri Quran",serif;max-width:680px;margin:auto;direction:rtl;text-align:justify}.mq-t h4{text-align:center;margin:8px;border:2px solid #b8943f;border-radius:8px}
.mq-ask{position:absolute;top:70px;left:12px;right:12px;z-index:50;background:#fff;color:#1c4232;border-radius:14px;padding:14px;text-align:center;box-shadow:0 8px 30px #0006}.mq-ask button{margin:8px 4px 0;background:#1c4232;color:#fff}`;
function create(S,{send,toast}){
  const T=S.role==="teacher"; let page=1,allow=false,pending=false,meta=null;
  if(!document.getElementById("mqCss")){const s=document.createElement("style");s.id="mqCss";s.textContent=css;document.head.appendChild(s);
    const l=document.createElement("link");l.rel="stylesheet";l.href="https://fonts.googleapis.com/css2?family=Amiri+Quran&display=swap";document.head.appendChild(l);}
  const el=document.createElement("div");el.className="mq";el.hidden=true;
  el.innerHTML=`<div class="mq-h"><button data-m="prev">‹ السابقة</button><input type="number" min="1" max="604" aria-label="رقم الصفحة"><button data-m="next">التالية ›</button><select aria-label="السورة"><option value="">السورة…</option></select>${T?'<button data-m="allow"></button>':''}<button data-m="close">إغلاق</button></div><div class="mq-b"></div>`;
  const ask=document.createElement("div");ask.className="mq-ask";ask.hidden=true;
  ask.innerHTML='<b>الطالب يطلب رؤية المصحف</b><br><button data-m="yes">السماح</button><button data-m="no">رفض</button>';
  S.root.append(el,ask);
  const body=el.querySelector(".mq-b"),num=el.querySelector("input"),sel=el.querySelector("select"),ab=el.querySelector('[data-m="allow"]');
  const paintAllow=()=>{if(ab){ab.textContent=allow?"🔒 سحب إذن الطالب":"🔓 السماح للطالب";ab.classList.toggle("on",allow);}};
  async function text(p){
    try{const r=await(await fetch(API+"page/"+p+"/quran-uthmani")).json();if(p!==page)return;
      let h="",last=0;r.data.ayahs.forEach(a=>{if(a.surah.number!==last){last=a.surah.number;h+=`<h4>${a.surah.name}</h4>`;}h+=a.text+" ﴿"+ar(a.numberInSurah)+"﴾ ";});
      body.innerHTML=`<div class="mq-t">${h}</div><b>${ar(p)}</b>`;
    }catch(_){if(p===page)body.textContent="تعذّر تحميل الصفحة، تأكد من الإنترنت ثم أعد المحاولة.";}
  }
  function go(p,fromPeer){
    page=Math.min(604,Math.max(1,p|0||1));num.value=page;body.scrollTop=0;
    if(!el.hidden){const q=page,i=new Image();i.alt="صفحة "+ar(q);i.onload=()=>{if(q===page)body.replaceChildren(i);};i.onerror=()=>text(q);body.textContent="جارٍ التحميل…";i.src=img(q);}
    if(T&&allow&&!fromPeer)send("mushaf",{t:"page",page});
  }
  async function index(){
    if(meta)return;
    try{meta=(await(await fetch(API+"meta")).json()).data;
      const refs=meta.pages.references;
      meta.surahs.references.forEach(s=>{let p=1;refs.forEach((r,i)=>{if(r.surah<s.number||(r.surah===s.number&&r.ayah<=1))p=i+1;});sel.add(new Option(ar(s.number)+" - "+s.name,p));});
    }catch(_){meta=null;}
  }
  const show=()=>{el.hidden=false;index();go(page,true);};
  const grant=v=>{allow=v;pending=false;ask.hidden=true;paintAllow();send("mushaf",{t:"grant",on:v,page});};
  const click=e=>{const m=e.target.dataset.m;if(!m)return;
    if(m==="prev")go(page-1);else if(m==="next")go(page+1);else if(m==="close")el.hidden=true;
    else if(m==="allow")grant(!allow);else if(m==="yes")grant(true);else if(m==="no")grant(false);};
  el.onclick=click;ask.onclick=click;num.onchange=()=>go(+num.value);sel.onchange=()=>{if(sel.value)go(+sel.value);sel.value="";};
  paintAllow();
  return {
    toggle(){
      if(!el.hidden){el.hidden=true;return;}
      if(T||allow)return show();
      if(!S.peerLive)return toast("المعلم ليس في الفصل الآن");
      pending=true;send("mushaf",{t:"ask"});toast("تم إرسال الطلب للمعلم 📖");
    },
    on(p){
      if(!p||p.role===S.role)return;
      if(T){if(p.t==="ask")ask.hidden=false;return;}
      if(p.t==="grant"){
        const was=allow;allow=!!p.on;
        if(allow){if(pending||!was){page=p.page||page;if(pending)show();else toast("سمح لك المعلم برؤية المصحف 📖");}pending=false;}
        else{el.hidden=true;body.replaceChildren();if(was||pending)toast("المصحف مغلق بأمر المعلم");pending=false;}
      }else if(p.t==="page"&&allow)go(p.page,true);
    },
    peerState(){if(T&&allow)send("mushaf",{t:"grant",on:true,page});},
    peerGone(){ask.hidden=true;if(!T){allow=false;pending=false;el.hidden=true;body.replaceChildren();}}
  };
}
window.TilawaMushaf={create};
})();
