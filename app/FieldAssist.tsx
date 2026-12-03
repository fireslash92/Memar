import { useEffect, useRef, useState } from "react";
import { Mic, MicOff } from "lucide-react";

interface Speech {
  lang: string; interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null; onend: (() => void) | null;
  start: () => void; abort: () => void;
}
type VoiceWindow = Window & { SpeechRecognition?: new () => Speech; webkitSpeechRecognition?: new () => Speech };

// Voice to text for field notes. Shown only where the browser supports speech recognition.
export default function FieldAssist({ body, onText }: { body: string; onText: (s: string) => void }) {
  const [canSpeak, setCanSpeak] = useState(false), [listening, setListening] = useState(false), [status, setStatus] = useState("");
  const speech = useRef<Speech | null>(null);
  useEffect(() => { const w = window as VoiceWindow; setCanSpeak(!!(w.SpeechRecognition || w.webkitSpeechRecognition)); return () => speech.current?.abort(); }, []);
  function dictate() {
    if (listening) { speech.current?.abort(); return; }
    const w = window as VoiceWindow, C = w.SpeechRecognition || w.webkitSpeechRecognition; if (!C) return;
    const s = new C(); speech.current = s; s.lang = "ar-OM"; s.interimResults = false;
    s.onresult = e => { onText([body, e.results[0][0].transcript].filter(Boolean).join(" ")); setStatus("أُضيف النص المملى إلى الملاحظات. راجعه قبل الحفظ."); };
    s.onend = () => setListening(false);
    s.onerror = () => { setListening(false); setStatus("تعذّر الإملاء. تحقّق من إذن الميكروفون أو اكتب الملاحظة."); };
    try { s.start(); setListening(true); setStatus("جارٍ الاستماع… تحدّث بالعربية."); } catch { setStatus("تعذّر تشغيل الميكروفون."); }
  }
  if (!canSpeak) return null;
  return <div className="row"><button type="button" className="btn btn-secondary btn-sm" onClick={dictate} aria-pressed={listening}>{listening ? <MicOff aria-hidden="true" /> : <Mic aria-hidden="true" />}{listening ? "إيقاف الإملاء" : "إملاء الملاحظات صوتيًا"}</button><span role="status" className="hint">{status}</span></div>;
}
