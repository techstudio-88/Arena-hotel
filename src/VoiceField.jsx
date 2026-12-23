import React, { cloneElement, useEffect, useId, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';

const digitWords = {zero:'0',oh:'0',one:'1',two:'2',three:'3',four:'4',five:'5',six:'6',seven:'7',eight:'8',nine:'9'};
function digits(text) {
  const converted = text.replace(/[०-९]/g, char => String('०१२३४५६७८९'.indexOf(char)))
    .toLowerCase().replace(/\b(zero|oh|one|two|three|four|five|six|seven|eight|nine)\b/g, word => digitWords[word]);
  // Reject partly recognised words rather than silently turning “one hundred” into 1.
  if (/[^\d.\s,+-]/.test(converted)) return '';
  return converted.replace(/[^\d.]/g, '');
}
function localDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}
export function interpretSpeech(text, child) {
  const cleaned = text.trim().replace(/[.,!?]+$/, '');
  if (!cleaned) return null;
  if (child.type === 'select') {
    const spoken = cleaned.toLowerCase();
    const options = React.Children.toArray(child.props.children).filter(option => option?.type === 'option');
    const match = options.find(option => {
      const label = String(option.props.children || '').toLowerCase();
      const value = String(option.props.value ?? option.props.children).toLowerCase();
      return spoken === label || spoken === value || (value && spoken === `room ${value}`) || label.startsWith(`${spoken} ·`);
    });
    return match ? String(match.props.value ?? match.props.children) : null;
  }
  if (child.props.type === 'date') {
    const now = new Date();
    if (/^(today|आज)$/i.test(cleaned)) return localDate(now);
    if (/^(tomorrow|कल)$/i.test(cleaned)) { now.setDate(now.getDate()+1); return localDate(now); }
    // Accept ISO dates and unambiguous dates with a written month, never locale-dependent numeric dates.
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleaned) && !/\b(january|february|march|april|may|june|july|august|september|october|november|december)\b/i.test(cleaned)) return null;
    const date = new Date(cleaned+'T12:00:00');
    const parsed = Number.isNaN(date.getTime()) ? new Date(cleaned) : date;
    if (Number.isNaN(parsed.getTime())) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned) && localDate(parsed) !== cleaned) return null;
    return localDate(parsed);
  }
  if (child.props.type === 'number' || child.props.inputMode === 'tel') return digits(cleaned) || null;
  return cleaned;
}

export default function VoiceField({ label, children }) {
  const id = useId();
  const recognition = useRef(null);
  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState('');
  const supported = typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  useEffect(() => () => { if (recognition.current) { recognition.current.onresult = null; recognition.current.onerror = null; recognition.current.onend = null; recognition.current.abort(); } }, []);
  const listen = () => {
    if (listening) { recognition.current?.stop(); return; }
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) { setMessage('Voice input is not supported in this browser.'); return; }
    const instance = new Recognition();
    recognition.current = instance;
    instance.lang = localStorage.getItem('arena-voice-language') || 'en-IN';
    instance.interimResults = false;
    instance.maxAlternatives = 1;
    instance.onresult = event => {
      const spoken = event.results?.[0]?.[0]?.transcript || '';
      const value = interpretSpeech(spoken, children);
      if (value === null) { setMessage('Could not match that. Please type or choose a value.'); return; }
      children.props.onChange?.({ target: { value } });
      setMessage(`Heard: ${spoken}. Please review.`);
    };
    instance.onerror = event => setMessage(event.error === 'not-allowed' ? 'Microphone permission was denied.' : 'Could not hear that. Please try again or type.');
    instance.onend = () => { setListening(false); recognition.current = null; };
    try { instance.start(); setListening(true); setMessage('Listening…'); } catch { setListening(false); setMessage('Microphone could not start.'); }
  };
  return <div className="field"><label htmlFor={id}>{label}</label><div className="voice-input">{cloneElement(children, {id})}<button type="button" className={'voice-button '+(listening?'listening':'')} onClick={listen} disabled={!supported||children.props.disabled} aria-label={`${listening?'Stop voice input for':'Voice input for'} ${label}`} title={supported?'Speak this field':'Voice input is not supported in this browser'}>{listening?<MicOff size={15}/>:<Mic size={15}/>}</button></div>{message&&<small className="voice-message" role="status">{message}</small>}</div>;
}
