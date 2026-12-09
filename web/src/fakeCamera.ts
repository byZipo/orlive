// Synthetic OR camera: a drawn scene stands in for the real camera, so the app runs without hardware.
// It shows a patient name on the anesthesia monitor and two staff faces on purpose.

export interface Camera {
  stream: MediaStream;
  stop(): void;
}

const W = 1280;
const H = 720;

function drawField(ctx: CanvasRenderingContext2D, t: number) {
  const cx = 560;
  const cy = 360;
  const r = 270;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  const g = ctx.createRadialGradient(cx - 60, cy - 40, 20, cx, cy, r);
  g.addColorStop(0, "#f2a1a1");
  g.addColorStop(0.5, "#c4565a");
  g.addColorStop(1, "#4a0f14");
  ctx.fillStyle = g;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + t * 0.15;
    ctx.strokeStyle = `rgba(120, 20, 30, ${0.25 + 0.1 * Math.sin(t + i)})`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 40, cy + Math.sin(a) * 40);
    ctx.quadraticCurveTo(
      cx + Math.cos(a + 0.6) * 160,
      cy + Math.sin(a + 0.6) * 120,
      cx + Math.cos(a + 1) * 250,
      cy + Math.sin(a + 1) * 250,
    );
    ctx.stroke();
  }

  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath();
  ctx.ellipse(cx - 80 + Math.sin(t) * 10, cy - 90, 40, 14, -0.4, 0, Math.PI * 2);
  ctx.fill();

  const tools = [
    { x: cx - 330, y: cy + 260, tipX: cx - 40 + Math.sin(t * 1.3) * 50, tipY: cy + 20 + Math.cos(t) * 30 },
    { x: cx + 330, y: cy + 260, tipX: cx + 60 + Math.cos(t * 0.9) * 40, tipY: cy + 40 + Math.sin(t * 1.1) * 30 },
  ];
  for (const tool of tools) {
    ctx.strokeStyle = "#9aa3ab";
    ctx.lineWidth = 18;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(tool.x, tool.y);
    ctx.lineTo(tool.tipX, tool.tipY);
    ctx.stroke();
    ctx.strokeStyle = "#d6dbe0";
    ctx.lineWidth = 6;
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = "#111";
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
}

function drawMonitor(ctx: CanvasRenderingContext2D, t: number, patientName: string) {
  const x = 900;
  const y = 40;
  ctx.fillStyle = "#05080c";
  ctx.fillRect(x, y, 340, 230);
  ctx.strokeStyle = "#2f3b47";
  ctx.lineWidth = 4;
  ctx.strokeRect(x, y, 340, 230);

  ctx.fillStyle = "#e8eef3";
  ctx.font = "bold 18px monospace";
  ctx.fillText(patientName.toUpperCase(), x + 14, y + 28);
  ctx.font = "14px monospace";
  ctx.fillStyle = "#9fb0bf";
  ctx.fillText("ID 004-8812  DOB 1961-03-14", x + 14, y + 48);

  ctx.strokeStyle = "#39e75f";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 300; i++) {
    const phase = (i / 60 + t * 1.2) % 1;
    const spike = phase > 0.42 && phase < 0.48 ? -38 * Math.sin(((phase - 0.42) / 0.06) * Math.PI) : 0;
    const py = y + 110 + spike + Math.sin(i / 7) * 2;
    if (i === 0) ctx.moveTo(x + 14 + i, py);
    else ctx.lineTo(x + 14 + i, py);
  }
  ctx.stroke();

  const hr = 72 + Math.round(Math.sin(t / 3) * 3);
  ctx.font = "bold 34px monospace";
  ctx.fillStyle = "#39e75f";
  ctx.fillText(`HR ${hr}`, x + 14, y + 180);
  ctx.fillStyle = "#4fc3ff";
  ctx.fillText("SpO2 98", x + 170, y + 180);
  ctx.font = "16px monospace";
  ctx.fillStyle = "#ffd54f";
  ctx.fillText("NIBP 118/76", x + 14, y + 212);
}

function drawFace(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, cap: string) {
  const bob = Math.sin(t * 0.8 + x) * 4;
  ctx.fillStyle = "#e0b48f";
  ctx.beginPath();
  ctx.ellipse(x, y + bob, 52, 64, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = cap;
  ctx.beginPath();
  ctx.ellipse(x, y - 38 + bob, 58, 36, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#7fb6d9";
  ctx.fillRect(x - 46, y + 8 + bob, 92, 46);
  ctx.fillStyle = "#222";
  ctx.beginPath();
  ctx.arc(x - 18, y - 10 + bob, 6, 0, Math.PI * 2);
  ctx.arc(x + 18, y - 10 + bob, 6, 0, Math.PI * 2);
  ctx.fill();
}

export function startFakeCamera(patientName: string): Camera {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const t0 = performance.now();
  let running = true;

  const frame = () => {
    if (!running) return;
    const t = (performance.now() - t0) / 1000;
    ctx.fillStyle = "#1d3b33";
    ctx.fillRect(0, 0, W, H);
    drawField(ctx, t);
    drawMonitor(ctx, t, patientName);
    drawFace(ctx, 1000, 420, t, "#2e7d6b");
    drawFace(ctx, 1150, 560, t, "#6a4c93");
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.fillRect(0, H - 34, 330, 34);
    ctx.fillStyle = "#fff";
    ctx.font = "16px monospace";
    ctx.fillText(`OR-3  CAM 1  ${new Date().toLocaleTimeString()}`, 12, H - 11);
  };
  // setInterval rather than requestAnimationFrame: rAF stops in a background tab and the stream would freeze.
  const timer = setInterval(frame, 1000 / 30);
  frame();

  const stream = canvas.captureStream(30);
  return {
    stream,
    stop() {
      running = false;
      clearInterval(timer);
      stream.getTracks().forEach((tr) => tr.stop());
    },
  };
}

export async function startRealCamera(): Promise<Camera> {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 }, audio: true });
  return { stream, stop: () => stream.getTracks().forEach((tr) => tr.stop()) };
}
