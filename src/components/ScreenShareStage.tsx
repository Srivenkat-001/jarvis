import React, { useEffect, useRef } from 'react';

interface ScreenShareStageProps {
  stream: MediaStream | null;
  onCaptureFrame?: (base64Jpeg: string) => void;
}

export const ScreenShareStage: React.FC<ScreenShareStageProps> = ({ stream, onCaptureFrame }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (stream) {
      video.srcObject = stream;
      void video.play().catch(() => {});
    } else {
      video.srcObject = null;
    }
  }, [stream]);

  // Capture JPEG frame at 1 FPS when streaming to Gemini Live
  useEffect(() => {
    if (!stream || !onCaptureFrame) return;
    const interval = window.setInterval(() => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.videoWidth === 0 || video.videoHeight === 0) return;
      const scale = Math.min(1, 1024 / video.videoWidth);
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.65);
      const base64 = dataUrl.split(',')[1];
      if (base64) onCaptureFrame(base64);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [stream, onCaptureFrame]);

  if (!stream) return null;

  return (
    <div className="fixed inset-0 top-9 z-[45] bg-slate-950 flex items-center justify-center">
      <video
        ref={videoRef}
        muted
        playsInline
        className="w-full h-full object-contain"
      />
      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
};
