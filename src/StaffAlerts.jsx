import React, {useEffect, useRef, useState} from 'react';
import {Bell} from 'lucide-react';

// Audio is unlocked by an explicit click; browsers can suspend it again.
function playTone(context) {
 const oscillator=context.createOscillator(), gain=context.createGain(), now=context.currentTime;
 oscillator.type='sine';oscillator.frequency.setValueAtTime(760,now);gain.gain.setValueAtTime(0.0001,now);gain.gain.exponentialRampToValueAtTime(0.15,now+0.03);gain.gain.exponentialRampToValueAtTime(0.0001,now+0.38);oscillator.connect(gain);gain.connect(context.destination);oscillator.start(now);oscillator.stop(now+0.4);
}
export function StaffAlerts({client,userId,onUnread,onNavigate}) {
 const [open,setOpen]=useState(false),[alerts,setAlerts]=useState([]),[error,setError]=useState(''),[sound,setSound]=useState(false),[soundMessage,setSoundMessage]=useState(''),[permission,setPermission]=useState(()=>typeof Notification==='undefined'?'unsupported':Notification.permission);
 const audio=useRef(null),soundEnabled=useRef(false),watermark=useRef(null),alive=useRef(false),inFlight=useRef(false);
 const unread=alerts.filter(a=>!a.is_read).length;
 useEffect(()=>{onUnread?.(unread)},[onUnread,unread]);
 useEffect(()=>{alive.current=true;watermark.current=null;let timer;
  async function poll(){if(inFlight.current)return;inFlight.current=true;try{const {data,error:err}=await client.rpc('arena_list_alerts');if(err)throw err;if(!Array.isArray(data))throw new Error('Alerts could not be loaded');if(!alive.current)return;
   const latest=data.reduce((n,a)=>Math.max(n,Number(a.id)),0),fresh=watermark.current===null?[]:data.filter(a=>Number(a.id)>watermark.current&&!a.is_read);
   watermark.current=Math.max(watermark.current||0,latest);setAlerts(data);setError('');
   if(fresh.length){if(soundEnabled.current&&audio.current?.state==='running'){try{playTone(audio.current)}catch{setSoundMessage('Sound could not play. Enable it again.')}}
    if(document.hidden&&typeof Notification!=='undefined'&&Notification.permission==='granted'){try{new Notification('Arena Hotel',{body:'A staff update is available. Open the workspace to review.'})}catch{setSoundMessage('System alerts are unavailable in this browser. Keep this page open and check the bell.')}}}
  }catch(e){if(alive.current)setError(e.message||'Alerts could not be refreshed.')}finally{inFlight.current=false}}
  poll();timer=setInterval(poll,15000);const visible=()=>{if(!document.hidden)poll()};document.addEventListener('visibilitychange',visible);
  return()=>{alive.current=false;clearInterval(timer);document.removeEventListener('visibilitychange',visible);soundEnabled.current=false;audio.current?.close().catch(()=>{});audio.current=null};
 },[client,userId]);
 async function enableSound(){try{const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw new Error('Sound is not supported by this browser.');if(!audio.current)audio.current=new Audio();await audio.current.resume();if(audio.current.state!=='running')throw new Error('Sound is blocked. Check browser and device settings.');playTone(audio.current);soundEnabled.current=true;setSound(true);setSoundMessage('Sound enabled for this open page.');}catch(e){soundEnabled.current=false;setSound(false);setSoundMessage(e.message||'Sound could not be enabled.')}}
 function disableSound(){soundEnabled.current=false;setSound(false);setSoundMessage('Sound muted on this page.');}
 async function enableBrowser(){try{if(typeof Notification==='undefined')return;setPermission(await Notification.requestPermission())}catch{setPermission('unsupported')}}
 async function read(alert){try{const {error:err}=await client.rpc('arena_read_alert',{p_id:alert.id});if(err)throw err;setAlerts(old=>old.map(a=>a.id===alert.id?{...a,is_read:true}:a));onNavigate(alert.target_page);setOpen(false)}catch(e){setError(e.message||'Could not mark alert read.')}}
 return <div className="staff-alert-wrap"><button className="staff-bell" type="button" onClick={()=>setOpen(!open)} aria-label={`Staff alerts, ${unread} unread`} aria-expanded={open}><Bell size={17}/><span>Alerts</span>{unread>0&&<b>{unread}</b>}</button>
 {open&&<div className="staff-alert-popover"><div className="notification-title"><strong>Staff alerts</strong><button type="button" className="icon-button" aria-label="Close staff alerts" onClick={()=>setOpen(false)}>✕</button></div><p>Last 50 updates for your role. Refreshes about every 15 seconds while the page runs.</p>
 <div className="staff-alert-controls"><button type="button" onClick={sound?disableSound:enableSound}>{sound?'Mute sound':'Enable sound & test'}</button><button type="button" onClick={enableBrowser} disabled={permission!=='default'}>{permission==='granted'?'Browser alerts allowed':permission==='denied'?'Browser alerts blocked':permission==='unsupported'?'Browser alerts unsupported':'Allow browser alerts'}</button></div>{soundMessage&&<p role="status">{soundMessage}</p>}
 <p className="hint">Sound needs a click and an active browser; device settings may mute it. System alerts need permission. This does not deliver push when the app is closed.</p>{error&&<p className="staff-alert-error" role="alert">{error}</p>}
 <div className="staff-alert-list">{!alerts.length&&!error&&<p>No recent alerts.</p>}{alerts.map(a=><button type="button" className={'staff-alert-item '+(!a.is_read?'unread':'')} key={a.id} onClick={()=>read(a)}><strong>{a.title}{!a.is_read?' · New':''}</strong><span>{a.message}</span><small>{new Date(a.created_at).toLocaleString('en-IN')}</small></button>)}</div></div>}</div>;
}
