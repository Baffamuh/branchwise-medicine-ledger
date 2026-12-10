import { useEffect, useRef, useState } from "react";
import { ScanBarcode } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Opens the device camera and reports each barcode it reads. */
export function ScanButton({
  onScan,
  continuous = false,
  label = "Scan",
}: {
  onScan: (code: string) => void;
  /** Keep the camera open to scan several packs in a row. */
  continuous?: boolean;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" className="h-10 shrink-0 bg-card" onClick={() => setOpen(true)}>
        <ScanBarcode aria-hidden /> {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Scan a barcode</DialogTitle>
            <DialogDescription>
              Hold the barcode on the pack in front of the camera.{continuous ? " Keep scanning, then close when you are done." : ""}
            </DialogDescription>
          </DialogHeader>
          {open ? (
            <Camera
              onScan={(code) => {
                onScan(code);
                if (!continuous) setOpen(false);
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

const REPEAT_MS = 2000;

function Camera({ onScan }: { onScan: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const handler = useRef(onScan);
  const [problem, setProblem] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);

  useEffect(() => {
    handler.current = onScan;
  }, [onScan]);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    let closed = false;
    let controls: { stop: () => void } | undefined;
    let previous = { code: "", time: 0 };

    void (async () => {
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const reader = new BrowserMultiFormatReader();
        const started = await reader.decodeFromConstraints({ video: { facingMode: "environment" } }, element, (result) => {
          if (!result || closed) return;
          const code = result.getText().trim();
          const now = Date.now();
          // The camera reads the same pack many times a second: report it once.
          if (!code || (code === previous.code && now - previous.time < REPEAT_MS)) return;
          previous = { code, time: now };
          setLast(code);
          handler.current(code);
        });
        if (closed) started.stop();
        else controls = started;
      } catch {
        if (!closed) setProblem("The camera could not be opened. Allow camera access for this site, or type the code instead.");
      }
    })();

    return () => {
      closed = true;
      controls?.stop();
    };
  }, []);

  return (
    <div className="grid gap-3">
      <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-foreground">
        <video ref={video} muted playsInline className="size-full object-cover" aria-label="Camera view" />
        <div className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 bg-destructive/80" aria-hidden />
      </div>
      {problem ? (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {last ? (
            <>
              Last code read: <span className="font-mono font-semibold text-foreground">{last}</span>
            </>
          ) : (
            "Looking for a barcode…"
          )}
        </p>
      )}
    </div>
  );
}
