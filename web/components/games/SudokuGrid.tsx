/** What one cell of the Mini sudoku grid shows. Every flag comes from the server's data, never worked out here. */
export type SudokuCell = {
  digit: number;
  /** A starting number: fixed. */
  given: boolean;
  /** The player's own number (not given, not an answer). */
  entry: boolean;
  /** Clashes with its row, column or box. */
  conflict: boolean;
  selected: boolean;
  /** A cell the player spent a life on: the right digit, drawn like a revealed answer, and fixed. */
  hinted?: boolean;
  /** The correct digit shown after the card ended, for a blank or wrong cell. */
  answer: boolean;
};

type Props = {
  cells: SudokuCell[][];
  boxRows: number;
  boxCols: number;
  /** Cell width and height in px. */
  cell: number;
  /** Digit size class. */
  font: string;
  /** Click handler for changeable cells; omit for a read-only grid. */
  onSelect?: (row: number, col: number) => void;
  /** Accessible name of a read-only grid (shown as an image). */
  label?: string;
};

/** The paper grid: an ink outer border, 2px box lines, 1px cell lines, no fills. See docs/design.md. */
export default function SudokuGrid({ cells, boxRows, boxCols, cell, font, onSelect, label }: Props) {
  const size = cells.length;
  const interactive = Boolean(onSelect);
  return (
    <div
      role={interactive ? "grid" : "img"}
      aria-label={interactive ? "Sudoku grid" : label}
      className="grid overflow-hidden rounded-tile border-[2.5px] border-ink bg-page"
      style={{ gridTemplateColumns: `repeat(${size}, ${cell}px)` }}
    >
      {cells.map((row, r) =>
        row.map((c, col) => {
          const boxRight = col < size - 1 && (col + 1) % boxCols === 0;
          const boxBottom = r < size - 1 && (r + 1) % boxRows === 0;
          const edge = [
            col < size - 1 ? (boxRight ? "border-r-2 border-r-ink" : "border-r border-r-empty-line") : "",
            r < size - 1 ? (boxBottom ? "border-b-2 border-b-ink" : "border-b border-b-empty-line") : "",
          ].join(" ");
          // Weight says given or yours; a clash only swaps the color to red.
          const tone = c.answer || c.hinted
            ? "font-semibold text-hit"
            : `${c.given ? "font-extrabold" : "font-medium"} ${c.conflict ? "text-error" : c.given ? "text-ink" : "text-ink/70"}`;
          const changeable = interactive && !c.given && !c.answer && !c.hinted;
          return (
            <div
              key={`${r}-${col}`}
              role={interactive ? "gridcell" : undefined}
              aria-label={interactive ? `Row ${r + 1} column ${col + 1}, ${c.digit || "empty"}${c.given ? ", given" : ""}${c.hinted ? ", hint" : ""}` : undefined}
              aria-selected={interactive ? c.selected : undefined}
              data-row={r}
              data-col={col}
              data-given={c.given || undefined}
              data-entry={c.entry || undefined}
              data-conflict={c.conflict || undefined}
              data-selected={c.selected || undefined}
              data-answer={c.answer || undefined}
              data-hinted={c.hinted || undefined}
              onClick={changeable ? () => onSelect?.(r, col) : undefined}
              style={{ width: cell, height: cell }}
              className={`flex items-center justify-center border-solid ${font} ${edge} ${tone} ${
                c.selected ? "bg-present/35" : "bg-page"
              } ${changeable ? "cursor-pointer" : ""}`}
            >
              {c.digit || ""}
            </div>
          );
        }),
      )}
    </div>
  );
}
