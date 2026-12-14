const $ = (s) => document.querySelector(s);
let events = [];
let activeEvent = null;
let eventsLoading = false;

async function api(action, data = {}) { return window.EventHubAPI.request(action, data); }
function toast(message){const t=$("#toast");t.textContent=message;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),3000)}
function dateText(v){if(!v)return "Date to be announced";const d=new Date(v);return isNaN(d.getTime())?"Date to be announced":d.toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"})}
function money(v){return "KSh "+Number(v||0).toLocaleString("en-KE")}
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
async function loadEvents(){
  if(eventsLoading)return;
  eventsLoading=true;
  const grid=$("#eventGrid"),count=$("#eventCount");
  grid.innerHTML='<div class="empty-state">Loading published events…</div>';
  count.textContent="Connecting…";
  try{
    const data=await api("publicEvents");
    events=Array.isArray(data.events)?data.events:[];
    renderEvents();
    if(!events.length){
      grid.innerHTML='<div class="empty-state"><b>No published upcoming events yet.</b><br>Events will appear here once they are published in the EventHub admin console and have not ended.</div>';
      count.textContent="0 events";
    }
  }catch(e){
    events=[];
    grid.innerHTML='<div class="empty-state"><b>We could not load events.</b><br>'+esc(e.message||"Please check the Apps Script connection and try again.")+'<br><button class="small-btn" id="retryEventsBtn" type="button">Try again</button></div>';
    count.textContent="Unable to connect";
    const retry=$("#retryEventsBtn");if(retry)retry.onclick=loadEvents;
  }finally{eventsLoading=false;}
}
function renderEvents(){
  const q=$("#searchInput").value.toLowerCase(), cat=$("#categoryFilter").value;
  const list=events.filter(e=>(!cat||String(e.category||"").toLowerCase()===cat.toLowerCase())&&[e.name,e.venue,e.category,e.description].join(" ").toLowerCase().includes(q));
  $("#eventCount").textContent=`${list.length} event${list.length===1?"":"s"}`;
  $("#eventGrid").innerHTML=list.length?list.map(e=>`<article class="event-card"><div class="event-cover" ${/^https:\/\//i.test(String(e.bannerUrl||""))?`style="background-image:linear-gradient(0deg,#10182799,#10182722),url('${esc(e.bannerUrl)}');background-size:cover;background-position:center"`:""}><span>${esc((e.category||"EVENT").toUpperCase())}</span></div><div class="event-info"><h3>${esc(e.name)}</h3><div class="event-meta">◷ ${esc(dateText(e.startsAt))}<br>⌖ ${esc(e.venue||"Venue to be announced")}</div><div class="event-bottom"><span class="price">${e.minPrice?`From ${money(e.minPrice)}`:"See ticket prices"}</span><button class="small-btn" data-event="${esc(e.id)}">View event →</button></div></div></article>`).join(""):'<div class="empty-state">No matching events found.</div>';
  document.querySelectorAll("[data-event]").forEach(b=>b.onclick=()=>openEvent(b.dataset.event));
}
async function openEvent(id){
  try{
    const d=await api("getEvent",{eventId:id});activeEvent=d.event;
    const e=d.event;
    $("#eventModalBody").innerHTML=`<span class="eyebrow">${esc(e.category||"EVENT")}</span><h2>${esc(e.name)}</h2><p class="muted">◷ ${esc(dateText(e.startsAt))} &nbsp; · &nbsp; ⌖ ${esc(e.venue||"Venue TBA")}</p><p>${esc(e.description||"Join us for this event.")}</p><h3>Choose your tickets</h3><div id="ticketChoices">${e.ticketTypes.map(t=>`<div class="ticket-type"><div><b>${esc(t.name)}</b><small>${money(t.price)} · ${Number(t.available)} available</small></div><input type="number" min="0" max="${Number(t.available)}" value="0" data-type="${esc(t.id)}" aria-label="Quantity"></div>`).join("")}</div><form id="checkoutForm" class="stack"><input name="firstName" placeholder="First name" required maxlength="45"><input name="lastName" placeholder="Last name" required maxlength="45"><input name="email" type="email" placeholder="Email address" required><input name="phone" placeholder="Phone (e.g. 2547XXXXXXXX)" required><button class="btn btn-primary">Continue to secure payment →</button></form><p class="muted">Payments are processed securely by IntaSend. M-Pesa and cards are shown according to your checkout account settings.</p>`;
    $("#eventModal").classList.add("open");
    $("#checkoutForm").onsubmit=submitBooking;
  }catch(e){toast(e.message)}
}
async function submitBooking(ev){
  ev.preventDefault();
  const f=new FormData(ev.target), quantities=[...document.querySelectorAll("[data-type]")].map(x=>({ticketTypeId:x.dataset.type,quantity:Number(x.value)})).filter(x=>x.quantity>0);
  if(!quantities.length)return toast("Choose at least one ticket.");
  const btn=ev.target.querySelector("button");btn.disabled=true;btn.textContent="Preparing secure checkout…";
  try{
    const d=await api("createBooking",{eventId:activeEvent.id,customer:{firstName:f.get("firstName"),lastName:f.get("lastName"),email:f.get("email"),phone:f.get("phone")},items:quantities});
    window.location.href=d.checkoutUrl;
  }catch(e){toast(e.message);btn.disabled=false;btn.textContent="Continue to secure payment →"}
}
$("#searchInput").addEventListener("input",renderEvents);
$("#categoryFilter").addEventListener("change",renderEvents);
$("#myTicketsBtn").onclick=()=>$("#ticketsModal").classList.add("open");
document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>b.closest(".modal").classList.remove("open"));
document.querySelectorAll(".modal").forEach(m=>m.addEventListener("click",e=>{if(e.target===m)m.classList.remove("open")}));
let bookingPollTimer = null;
function showBookingStatus(d, out, isChecking=false) {
  const status=String(d.status||"PENDING").toUpperCase();
  const labels={PAID:"Payment confirmed — your tickets are ready.",PENDING:"Payment is still pending. Waiting for IntaSend confirmation…",PAYMENT_FAILED:"Payment was not completed. You may start a new booking.",EXPIRED:"This booking expired. Please make a new booking.",PAID_REVIEW:"Payment was received after the ticket hold expired. The booking needs organizer review before tickets can be issued.",PAYMENT_REVIEW:"The payment details do not match this booking. The organizer must review this transaction before tickets can be issued."};
  let html=`<div class="ticket-result"><b>${esc(labels[status]||("Booking status: "+status))}</b><br>Reference: ${esc(d.bookingRef||"")}<br>Amount: ${money(d.amount)}<br>${isChecking?"Checking payment status…":""}</div>`;
  const tickets=d.tickets||[];
  if(tickets.length) html+=tickets.map(t=>`<div class="ticket-result"><b>${esc(t.eventName)} — ${esc(t.ticketType)}</b><br>Ticket: ${esc(t.ticketCode)} · ${esc(t.status)}<br>${t.qrUrl?`<img src="${esc(t.qrUrl)}" alt="QR ticket ${esc(t.ticketCode)}" width="180" height="180" loading="lazy">`:""}<br>Show this QR code at the event entrance. Keep this page open or save the QR image; an email copy is also attempted.</div>`).join("");
  if(status==="PENDING") html+='<p class="muted">Keep this window open. EventHub checks the payment status automatically for up to one minute. You can also submit the form again to check manually.</p>';
  out.innerHTML=html;
}
$("#lookupForm").onsubmit=async e=>{
  e.preventDefault();
  if(bookingPollTimer){clearTimeout(bookingPollTimer);bookingPollTimer=null;}
  const f=new FormData(e.target),out=$("#lookupResult"),details={bookingRef:String(f.get("bookingRef")||"").trim(),email:String(f.get("email")||"").trim()};
  out.textContent="Checking booking and payment status…";
  let attempts=0;
  const check=async()=>{
    try{
      const d=await api("refreshBookingStatus",details);
      showBookingStatus(d,out, false);
      if(String(d.status).toUpperCase()==="PENDING"&&attempts<12){
        attempts++;
        out.insertAdjacentHTML("beforeend",'<p class="muted">Live status check '+attempts+' of 12…</p>');
        bookingPollTimer=setTimeout(check,5000);
      }
    }catch(err){out.textContent=err.message||"Could not retrieve booking status.";}
  };
  await check();
};
const returnParams=new URLSearchParams(location.search);
if(returnParams.get("payment")==="return"&&returnParams.get("booking")){
  $("#ticketsModal").classList.add("open");
  $("#lookupForm").elements.bookingRef.value=returnParams.get("booking");
  $("#lookupResult").textContent="Payment return received. Enter the email used at checkout to verify your payment and retrieve tickets.";
}
$("#year").textContent=new Date().getFullYear();
loadEvents();
setInterval(()=>{if(!document.hidden)loadEvents();},60000);
window.addEventListener("focus",()=>loadEvents());
