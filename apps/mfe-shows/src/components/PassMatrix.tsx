import { PASS_GRID_SIZE, passMatrix, type OfflinePass } from "../lib/passes.js";
import { formatDateTime } from "../lib/format.js";
import { theme } from "../lib/theme.js";

type PassMatrixProps = {
  pass: OfflinePass;
  size?: number;
};

export function PassMatrix({ pass, size = 168 }: PassMatrixProps) {
  const cells = passMatrix(pass.seed);

  return (
    <figure style={{ margin: 0, display: "grid", gap: 8, justifyItems: "center" }}>
      <svg
        viewBox={`0 0 ${PASS_GRID_SIZE} ${PASS_GRID_SIZE}`}
        width={size}
        height={size}
        role="img"
        aria-label={`Pass matrix for ${pass.title}, reservation ${pass.reservationId}`}
        shapeRendering="crispEdges"
        style={{ background: "#fff", borderRadius: 10, padding: 8, boxSizing: "content-box" }}
      >
        {cells.map((on, index) =>
          on ? (
            <rect
              key={index}
              x={index % PASS_GRID_SIZE}
              y={Math.floor(index / PASS_GRID_SIZE)}
              width={1}
              height={1}
              fill={theme.bg}
            />
          ) : null,
        )}
      </svg>
      <figcaption style={{ display: "grid", gap: 2, justifyItems: "center", textAlign: "center" }}>
        <span style={{ fontSize: 12, color: theme.text }}>{pass.title}</span>
        <code style={{ fontSize: 10, color: theme.faint, wordBreak: "break-all" }}>
          {pass.reservationId}
        </code>
        <span style={{ fontSize: 10, color: theme.faint }}>
          Issued {formatDateTime(pass.createdAt)}
        </span>
      </figcaption>
    </figure>
  );
}
