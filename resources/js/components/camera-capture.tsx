import React, { useCallback, useEffect, useRef, useState } from 'react';

interface Props {
    onCapture: (file: File) => void;
    onClose: () => void;
    /** URL foto yang sudah diambil sebelumnya untuk pertanyaan ini (ikut tampil di preview). */
    existingUrls?: string[];
}

interface Shot {
    id: number;
    url: string;
}

const MAX_SIDE = 1600;

const STYLES = `
@keyframes cam-flash { 0% { opacity: .85; } 100% { opacity: 0; } }
@keyframes cam-pop { 0% { transform: scale(.3); opacity: 0; } 60% { transform: scale(1.12); opacity: 1; } 100% { transform: scale(1); } }
@keyframes cam-press { 0% { transform: scale(1); } 40% { transform: scale(.86); } 100% { transform: scale(1); } }
@keyframes cam-count { 0% { transform: scale(1); } 50% { transform: scale(1.25); } 100% { transform: scale(1); } }
`;

/**
 * Kamera in-app (getUserMedia). Sengaja tanpa fallback ke galeri:
 * foto evidence hanya boleh diambil langsung dari kamera. Butuh HTTPS.
 * Setiap jepretan memberi efek flash dan thumbnail muncul di strip preview.
 */
export default function CameraCapture({ onCapture, onClose, existingUrls = [] }: Props) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const stripRef = useRef<HTMLDivElement>(null);
    const shotsRef = useRef<Shot[]>([]);
    const [facing, setFacing] = useState<'environment' | 'user'>('environment');
    const [error, setError] = useState<string | null>(null);
    const [shots, setShots] = useState<Shot[]>([]);
    const [flashKey, setFlashKey] = useState(0);

    const total = existingUrls.length + shots.length;

    const stop = () => {
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
    };

    const start = useCallback(async (mode: 'environment' | 'user') => {
        stop();
        setError(null);

        if (!navigator.mediaDevices?.getUserMedia) {
            setError('Kamera tidak tersedia. Pastikan aplikasi dibuka lewat HTTPS dan browser mendukung kamera.');
            return;
        }

        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: { ideal: mode } },
                audio: false,
            });
            streamRef.current = stream;
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
                await videoRef.current.play().catch(() => undefined);
            }
        } catch {
            setError('Izinkan akses kamera untuk mengambil foto.');
        }
    }, []);

    useEffect(() => {
        start(facing);
        return stop;
    }, [facing, start]);

    // Bebaskan object URL preview saat kamera ditutup.
    useEffect(() => {
        return () => shotsRef.current.forEach((s) => URL.revokeObjectURL(s.url));
    }, []);

    // Strip preview selalu menggulir ke foto terbaru.
    useEffect(() => {
        stripRef.current?.scrollTo({ left: stripRef.current.scrollWidth, behavior: 'smooth' });
    }, [total]);

    const shoot = () => {
        const video = videoRef.current;
        if (!video || !video.videoWidth) return;

        const scale = Math.min(1, MAX_SIDE / Math.max(video.videoWidth, video.videoHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);

        // Efek flash + tombol tertekan langsung saat jepretan, tanpa menunggu encoding.
        setFlashKey((k) => k + 1);
        navigator.vibrate?.(30);

        canvas.toBlob(
            (blob) => {
                if (!blob) return;
                const file = new File([blob], `camera-${Date.now()}.jpg`, { type: 'image/jpeg' });
                const shot = { id: Date.now() + Math.random(), url: URL.createObjectURL(blob) };
                shotsRef.current = [...shotsRef.current, shot];
                setShots(shotsRef.current);
                onCapture(file);
            },
            'image/jpeg',
            0.8,
        );
    };

    const close = () => {
        stop();
        onClose();
    };

    return (
        <div className="fixed inset-0 z-[100] bg-black flex flex-col">
            <style>{STYLES}</style>

            <div className="flex-1 relative min-h-0">
                {error ? (
                    <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm font-semibold text-white">
                        {error}
                    </div>
                ) : (
                    <video ref={videoRef} playsInline muted className="w-full h-full object-contain" />
                )}

                {flashKey > 0 && (
                    <div
                        key={flashKey}
                        className="absolute inset-0 bg-white pointer-events-none"
                        style={{ animation: 'cam-flash 350ms ease-out forwards' }}
                    />
                )}

                <span
                    key={total}
                    className="absolute top-4 left-4 px-3 py-1 rounded-full bg-black/60 text-white text-xs font-bold"
                    style={total > 0 ? { animation: 'cam-count 300ms ease-out' } : undefined}
                >
                    {total === 0 ? 'Belum ada foto' : `${total} foto`}
                </span>
            </div>

            {/* Preview foto yang sudah diambil */}
            <div className="bg-black/90 border-t border-white/10 px-3 py-2">
                {total === 0 ? (
                    <p className="text-[11px] text-white/60 text-center py-3">
                        Foto yang kamu ambil akan tampil di sini.
                    </p>
                ) : (
                    <div ref={stripRef} className="flex gap-2 overflow-x-auto pb-1">
                        {existingUrls.map((url, i) => (
                            <div key={`old-${url}`} className="relative shrink-0 w-16 h-16 rounded-lg overflow-hidden border border-white/20">
                                <img src={url} alt={`Foto ${i + 1}`} className="w-full h-full object-cover" />
                                <span className="absolute bottom-0 right-0 px-1 text-[10px] font-bold bg-black/70 text-white">
                                    {i + 1}
                                </span>
                            </div>
                        ))}
                        {shots.map((shot, i) => (
                            <div
                                key={shot.id}
                                className="relative shrink-0 w-16 h-16 rounded-lg overflow-hidden border-2 border-emerald-400"
                                style={{ animation: 'cam-pop 380ms ease-out' }}
                            >
                                <img src={shot.url} alt={`Foto baru ${i + 1}`} className="w-full h-full object-cover" />
                                <span className="absolute bottom-0 right-0 px-1 text-[10px] font-bold bg-emerald-500 text-white">
                                    {existingUrls.length + i + 1}
                                </span>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            <div className="p-4 flex items-center justify-between gap-3 bg-black">
                <button
                    type="button"
                    onClick={() => setFacing((f) => (f === 'environment' ? 'user' : 'environment'))}
                    className="px-4 py-2.5 rounded-xl bg-white/15 text-white text-xs font-bold cursor-pointer"
                >
                    Ganti Kamera
                </button>
                <button
                    key={`shutter-${flashKey}`}
                    type="button"
                    onClick={shoot}
                    disabled={!!error}
                    aria-label="Ambil foto"
                    className="w-16 h-16 rounded-full bg-white border-4 border-slate-400 disabled:opacity-40 cursor-pointer"
                    style={flashKey > 0 ? { animation: 'cam-press 250ms ease-out' } : undefined}
                />
                <button
                    type="button"
                    onClick={close}
                    className="px-4 py-2.5 rounded-xl bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                >
                    Selesai{total > 0 ? ` (${total})` : ''}
                </button>
            </div>
        </div>
    );
}
