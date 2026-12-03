import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Dialog, Notice } from "./ui";

// Reads a Memar QR code with the camera, or from a photo when the camera is unavailable.
// Returns the building id from links of the form ?building=<id> (or the older ?project=<id>).
export function parseBuildingLink(text: string): string | null {
  try {
    const u = new URL(text);
    const id = u.searchParams.get("building") || u.searchParams.get("project");
    return id && /^[A-Za-z0-9_-]{1,160}$/.test(id) ? id : null;
  } catch { return null; }
}
export function QrScanner({ onResult, onClose }: { onResult: (id: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState(""), [status, setStatus] = useState("جارٍ تشغيل الكاميرا…");
  useEffect(() => {
    let stream: MediaStream | null = null, frame = 0, stopped = false;
    const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d", { willReadFrequently: true });
    function tick() {
      if (stopped) return;
      const v = video.current;
      if (v && v.readyState >= 2 && ctx) {
        canvas.width = v.videoWidth; canvas.height = v.videoHeight; ctx.drawImage(v, 0, 0);
        const code = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
        if (code?.data) {
          const id = parseBuildingLink(code.data);
          if (id) { stopped = true; onResult(id); return; }
          setStatus("قُرئ رمز لا يخص مِعمار. وجّه الكاميرا إلى رمز اللوحة التعريفية للمبنى.");
        }
      }
      frame = requestAnimationFrame(tick);
    }
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setError("المتصفح لا يتيح الوصول إلى الكاميرا. اختر صورة للرمز بدلًا من ذلك."); return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (stopped) { stream.getTracks().forEach(t => t.stop()); return; }
        if (video.current) { video.current.srcObject = stream; await video.current.play(); }
        setStatus("وجّه الكاميرا إلى رمز QR على اللوحة التعريفية للمبنى."); tick();
      } catch { setError("تعذّر تشغيل الكاميرا. اسمح للمتصفح باستخدامها، أو اختر صورة للرمز."); }
    })();
    return () => { stopped = true; cancelAnimationFrame(frame); stream?.getTracks().forEach(t => t.stop()); };
  }, [onResult]);
  async function fromFile(file: File) {
    try {
      const bitmap = await createImageBitmap(file), canvas = document.createElement("canvas");
      const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
      canvas.width = bitmap.width * scale; canvas.height = bitmap.height * scale;
      const ctx = canvas.getContext("2d")!; ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const code = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
      const id = code?.data ? parseBuildingLink(code.data) : null;
      if (id) onResult(id); else setError("لم يُعثر على رمز مِعمار في الصورة. التقط صورة أوضح للرمز.");
    } catch { setError("تعذّرت قراءة الصورة."); }
  }
  return <Dialog title="مسح رمز QR" kicker="جواز السفر الرقمي للمبنى" onClose={onClose}>
    {!error && <div className="scanner"><video ref={video} muted playsInline aria-label="معاينة الكاميرا" /></div>}
    <p role="status" className="muted">{error ? "" : status}</p>
    {error && <Notice kind="warn">{error}</Notice>}
    <label className="field"><span>أو اختر صورة للرمز</span><input type="file" accept="image/*" capture="environment" onChange={e => { const f = e.target.files?.[0]; if (f) void fromFile(f); }} /></label>
  </Dialog>;
}
