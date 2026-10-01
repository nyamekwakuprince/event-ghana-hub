import { jsPDF } from "jspdf";
import QRCode from "qrcode";

export type TicketPdfData = {
  eventTitle: string;
  venue: string | null;
  startsAt: string | null;
  endsAt: string | null;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string | null;
  ticketTierName: string;
  quantity: number;
  status: string;
  paymentStatus: string;
  ticketCode: string;
};

export async function downloadTicketPdf(ticket: TicketPdfData, fileName = `${ticket.ticketCode}.pdf`) {
  const pdf = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();

  pdf.setFillColor(240, 244, 250);
  pdf.rect(0, 0, pageWidth, pageHeight, "F");
  pdf.setDrawColor(218, 222, 229);
  pdf.roundedRect(32, 32, pageWidth - 64, pageHeight - 64, 18, 18, "S");

  pdf.setTextColor(24, 52, 80);
  pdf.setFontSize(22);
  pdf.setFont("helvetica", "bold");
  pdf.text("EventHub Ticket", 52, 76);

  pdf.setTextColor(68, 84, 111);
  pdf.setFontSize(13);
  pdf.setFont("helvetica", "normal");
  pdf.text(`Ticket code: ${ticket.ticketCode}`, 52, 108);

  pdf.setFont("helvetica", "bold");
  pdf.setTextColor(31, 63, 104);
  pdf.setFontSize(20);
  pdf.text(ticket.eventTitle || "Event", 52, 150);

  pdf.setFontSize(11);
  pdf.setTextColor(54, 72, 92);
  pdf.setFont("helvetica", "normal");
  [
    `Venue: ${ticket.venue || "Venue TBC"}`,
    `Date: ${formatDateRange(ticket.startsAt, ticket.endsAt)}`,
    `Buyer: ${ticket.buyerName}`,
    `Email: ${ticket.buyerEmail}`,
    `Phone: ${ticket.buyerPhone || "Not provided"}`,
    `Tier: ${ticket.ticketTierName}`,
    `Quantity: ${ticket.quantity}`,
    `Status: ${ticket.status}`,
    `Payment: ${ticket.paymentStatus}`,
  ].forEach((line, index) => pdf.text(line, 52, 182 + index * 18));

  const qrDataUrl = await QRCode.toDataURL(ticket.ticketCode, {
    width: 220,
    margin: 1,
    errorCorrectionLevel: "M",
  });
  pdf.addImage(qrDataUrl, "PNG", pageWidth - 200, 110, 120, 120);

  pdf.setDrawColor(214, 219, 226);
  pdf.line(52, 390, pageWidth - 52, 390);
  pdf.setTextColor(93, 109, 124);
  pdf.setFontSize(10);
  pdf.text("This ticket is valid for entry and can be scanned at the door.", 52, 418);
  pdf.save(fileName);
}

function formatDateRange(startsAt: string | null, endsAt: string | null) {
  if (!startsAt && !endsAt) return "TBC";
  if (startsAt && !endsAt) return new Date(startsAt).toLocaleString();
  if (!startsAt && endsAt) return new Date(endsAt).toLocaleString();

  const start = new Date(startsAt as string);
  const end = new Date(endsAt as string);
  if (start.toDateString() === end.toDateString()) {
    return `${start.toLocaleDateString()} ${start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} - ${end.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  }
  return `${start.toLocaleString()} - ${end.toLocaleString()}`;
}