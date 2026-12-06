// QR enkoder iz pdfmake-a (isti koji crta QR u PDF-u) — koristi se i za prikaz u pregledaču.
declare module "pdfmake/src/qrEnc.js" {
  interface QrRect {
    type: "rect";
    x: number;
    y: number;
    w: number;
    h: number;
  }
  const qr: {
    measure(node: { qr: string; fit?: number; eccLevel?: "L" | "M" | "Q" | "H"; foreground?: string; background?: string }): { _canvas: QrRect[]; _width: number };
  };
  export default qr;
}
