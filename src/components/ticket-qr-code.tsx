import { useEffect, useState } from "react";
import { toast } from "sonner";

export function TicketQrCode({
  ticketCode,
  width,
  className,
}: {
  ticketCode: string;
  width: number;
  className?: string;
}) {
  const [qr, setQr] = useState("");

  useEffect(() => {
    let active = true;
    setQr("");
    void import("qrcode")
      .then(({ default: QRCode }) => QRCode.toDataURL(ticketCode, { width, margin: 1 }))
      .then((dataUrl) => {
        if (active) setQr(dataUrl);
      })
      .catch((error: unknown) => {
        console.error("[ticket] QR code generation failed", error);
        if (active) {
          toast.error("Could not generate the ticket QR code.");
        }
      });

    return () => {
      active = false;
    };
  }, [ticketCode, width]);

  if (!qr) {
    return (
      <div
        className={className}
        style={{ width, height: width }}
        aria-label="Generating ticket QR code"
      />
    );
  }

  return (
    <img src={qr} alt="Ticket QR code" className={className} style={{ width, height: width }} />
  );
}
