import { encode } from "uqr";

interface QrCodeSvgProps {
  readonly value: string;
  readonly size?: number;
}

export function QrCodeSvg({ value, size = 180 }: QrCodeSvgProps) {
  const result = encode(value, { border: 2, ecc: "M" });
  const modules = result.data;
  const gridSize = modules.length;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${gridSize} ${gridSize}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={`共有QRコード: ${value}`}
      className="rounded-xl bg-white p-2 shadow-inner"
    >
      <rect width={gridSize} height={gridSize} fill="#ffffff" />
      {modules.map((row, y) =>
        row.map((cell, x) =>
          cell ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#080a0f" /> : null,
        ),
      )}
    </svg>
  );
}
