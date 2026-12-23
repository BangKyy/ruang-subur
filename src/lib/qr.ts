import "server-only";
import QRCode from "qrcode";

export const qrSvg = (text: string, size = 140) =>
  QRCode.toString(text, { type: "svg", margin: 1, width: size });
