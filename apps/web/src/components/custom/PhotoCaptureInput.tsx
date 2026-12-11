import * as React from 'react';
import { Camera, RefreshCw, Trash2, Upload, AlertCircle, Image as ImageIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SIZE_BYTES = 5 * 1024 * 1024;

export interface PhotoCaptureInputProps {
  value: File | null;
  onChange: (file: File | null) => void;
  label?: string;
  disabled?: boolean;
  error?: string;
}

export function PhotoCaptureInput({
  value,
  onChange,
  label = 'Foto Bukti WFH',
  disabled = false,
  error,
}: PhotoCaptureInputProps) {
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);

  const [isDragging, setIsDragging] = React.useState(false);
  const [cameraActive, setCameraActive] = React.useState(false);
  const [localError, setLocalError] = React.useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!value) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(value);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [value]);

  const stopCamera = React.useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  React.useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  const validateAndAcceptFile = React.useCallback(
    (file: File | null | undefined) => {
      if (!file) return;
      if (!ALLOWED_TYPES.includes(file.type)) {
        setLocalError('Format foto harus berupa JPG, PNG, atau WebP.');
        return;
      }
      if (file.size > MAX_SIZE_BYTES) {
        setLocalError('Ukuran foto maksimal 5 MB.');
        return;
      }
      setLocalError(null);
      stopCamera();
      onChange(file);
    },
    [onChange, stopCamera],
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    validateAndAcceptFile(e.target.files?.[0]);
    if (e.target) {
      e.target.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (disabled) return;
    validateAndAcceptFile(e.dataTransfer.files?.[0]);
  };

  const startCamera = async () => {
    setLocalError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setLocalError('Browser Anda tidak mendukung kamera. Silakan unggah file foto.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      setLocalError(
        'Izin kamera ditolak atau perangkat kamera tidak tersedia. Gunakan unggah file sebagai alternatif.',
      );
    }
  };

  const captureFromCamera = () => {
    const video = videoRef.current;
    if (!video) return;
    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, width, height);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setLocalError('Gagal mengambil gambar dari kamera.');
          return;
        }
        const capturedFile = new File([blob], `wfh-camera-${Date.now()}.jpg`, {
          type: 'image/jpeg',
        });
        validateAndAcceptFile(capturedFile);
      },
      'image/jpeg',
      0.88,
    );
  };

  const displayedError = localError || error;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-foreground">
          {label} <span className="text-destructive">*</span>
        </span>
        <span className="text-xs text-muted-foreground">JPG, PNG, WebP (maks. 5 MB)</span>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileChange}
        disabled={disabled}
        className="hidden"
        aria-label={label}
      />

      {cameraActive ? (
        <div className="rounded-lg border border-border bg-slate-950 p-3 space-y-3">
          <div className="relative overflow-hidden rounded-md bg-black aspect-video">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full object-cover"
            />
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={stopCamera}>
              Batal
            </Button>
            <Button type="button" size="sm" onClick={captureFromCamera}>
              <Camera className="h-4 w-4" />
              Ambil Foto
            </Button>
          </div>
        </div>
      ) : previewUrl && value ? (
        <div className="rounded-lg border border-border bg-muted/50 p-3 space-y-3">
          <div className="relative overflow-hidden rounded-md border border-border bg-card">
            <img
              src={previewUrl}
              alt="Pratinjau foto bukti WFH"
              className="max-h-64 w-full object-contain bg-muted"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5 truncate max-w-[260px]">
              <ImageIcon className="h-3.5 w-3.5 shrink-0" />
              {value.name} ({(value.size / 1024).toFixed(0)} KB)
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled}
                onClick={() => fileInputRef.current?.click()}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Ganti Foto
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={disabled}
                onClick={() => {
                  setLocalError(null);
                  onChange(null);
                }}
                className="text-destructive hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={cn(
            'flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-6 text-center transition-colors',
            isDragging
              ? 'border-primary bg-accent/60'
              : 'border-border bg-muted/40 hover:bg-muted/70',
            displayedError && 'border-destructive/60 bg-destructive/5',
          )}
        >
          <div className="rounded-full bg-primary/10 p-3 text-primary mb-3">
            <Upload className="h-5 w-5" />
          </div>
          <p className="text-sm font-medium text-foreground">
            Tarik dan lepas foto di sini, atau pilih metode unggah
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Pastikan foto menampilkan bukti aktivitas kerja dari rumah (WFH)
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="h-4 w-4" />
              Pilih File Foto
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={disabled}
              onClick={startCamera}
            >
              <Camera className="h-4 w-4" />
              Gunakan Kamera
            </Button>
          </div>
        </div>
      )}

      {displayedError && (
        <p role="alert" className="flex items-center gap-1.5 text-xs font-medium text-destructive">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          {displayedError}
        </p>
      )}
    </div>
  );
}
