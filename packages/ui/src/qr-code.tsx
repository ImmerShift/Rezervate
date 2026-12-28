import { qrSvgData } from './qr-data.ts';

/** Renders a QR code locally as an SVG, so secret keys never leave the browser. */
export function QrCode({ value, label, className = 'size-44' }: { value: string; label: string; className?: string }) {
  const { size, path } = qrSvgData(value);
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      className={`rounded-md border border-outline bg-white ${className}`}
    >
      <title>{label}</title>
      <rect width={size} height={size} fill="#ffffff" />
      <path d={path} fill="#000000" />
    </svg>
  );
}
