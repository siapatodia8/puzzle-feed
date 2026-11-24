import SudokuGrid, { type SudokuCell } from "@/components/games/SudokuGrid";

const KEY = [
  { sample: "4", look: "font-extrabold text-ink", text: "Bold: a starting number" },
  { sample: "2", look: "font-medium text-ink/70", text: "Soft: yours" },
  { sample: "3", look: "font-medium text-error", text: "Red: clashes with its row, column or box" },
];

/** [digit, kind] per cell: g = starting number, y = yours, x = yours and clashing, "" = empty; a given that clashes is "gx". */
const EXAMPLE: [number, string][][] = [
  [[1, "g"], [3, "x"], [0, ""], [3, "gx"]],
  [[0, ""], [4, "g"], [1, "g"], [0, ""]],
  [[0, ""], [1, "y"], [4, "g"], [0, ""]],
  [[4, "g"], [0, ""], [0, ""], [1, "g"]],
];

const cells: SudokuCell[][] = EXAMPLE.map((row) =>
  row.map(([digit, kind]) => ({
    digit,
    given: kind.startsWith("g"),
    entry: kind === "y" || kind === "x",
    conflict: kind.endsWith("x"),
    selected: false,
    answer: false,
  })),
);

/** Mini sudoku's How to play body: a three-line key in the grid's own style and a small 4x4 example. */
export default function MiniSudokuHowTo() {
  return (
    <>
      <ul className="flex flex-col gap-2 px-1">
        {KEY.map(({ sample, look, text }) => (
          <li key={text} className="flex items-center gap-3 text-[13px] font-semibold">
            <span aria-hidden className={`w-6 shrink-0 text-center text-lg ${look}`}>
              {sample}
            </span>
            {text}
          </li>
        ))}
      </ul>
      <div className="flex flex-col items-center gap-2 px-1">
        <SudokuGrid cells={cells} boxRows={2} boxCols={2} cell={44} font="text-xl" label="Example grid, 4 by 4" />
        <p className="text-xs text-muted">Two 3s in one row</p>
      </div>
    </>
  );
}
