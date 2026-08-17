import React, { useState, useMemo } from "react";

const PIECES = {
  wK: "♔", wQ: "♕", wR: "♖", wB: "♗", wN: "♘", wP: "♙",
  bK: "♚", bQ: "♛", bR: "♜", bB: "♝", bN: "♞", bP: "♟",
};

const START = [
  ["bR", "bN", "bB", "bQ", "bK", "bB", "bN", "bR"],
  ["bP", "bP", "bP", "bP", "bP", "bP", "bP", "bP"],
  [null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null],
  ["wP", "wP", "wP", "wP", "wP", "wP", "wP", "wP"],
  ["wR", "wN", "wB", "wQ", "wK", "wB", "wN", "wR"],
];

const inBounds = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
const color = (p) => (p ? p[0] : null);
const type = (p) => (p ? p[1] : null);
const opp = (c) => (c === "w" ? "b" : "w");
const files = "abcdefgh";

function cloneBoard(b) {
  return b.map((row) => row.slice());
}

function findKing(board, c) {
  for (let r = 0; r < 8; r++)
    for (let f = 0; f < 8; f++)
      if (board[r][f] === c + "K") return [r, f];
  return null;
}

// squares attacked by side `by` (raw attacks, ignoring pins/checks) — used for check/attack tests
function isSquareAttacked(board, r, c, by) {
  // pawns
  const dir = by === "w" ? 1 : -1; // pawn of color `by` attacks from row+dir toward r,c means pawn sits at r+dir
  for (const df of [-1, 1]) {
    const pr = r + dir, pf = c + df;
    if (inBounds(pr, pf) && board[pr][pf] === by + "P") return true;
  }
  // knights
  const knightMoves = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
  for (const [dr, df] of knightMoves) {
    const rr = r + dr, cc = c + df;
    if (inBounds(rr, cc) && board[rr][cc] === by + "N") return true;
  }
  // king
  for (let dr = -1; dr <= 1; dr++)
    for (let df = -1; df <= 1; df++) {
      if (!dr && !df) continue;
      const rr = r + dr, cc = c + df;
      if (inBounds(rr, cc) && board[rr][cc] === by + "K") return true;
    }
  // sliding: rook/queen
  const rookDirs = [[-1,0],[1,0],[0,-1],[0,1]];
  for (const [dr, df] of rookDirs) {
    let rr = r + dr, cc = c + df;
    while (inBounds(rr, cc)) {
      const p = board[rr][cc];
      if (p) {
        if (color(p) === by && (type(p) === "R" || type(p) === "Q")) return true;
        break;
      }
      rr += dr; cc += df;
    }
  }
  // sliding: bishop/queen
  const bishopDirs = [[-1,-1],[-1,1],[1,-1],[1,1]];
  for (const [dr, df] of bishopDirs) {
    let rr = r + dr, cc = c + df;
    while (inBounds(rr, cc)) {
      const p = board[rr][cc];
      if (p) {
        if (color(p) === by && (type(p) === "B" || type(p) === "Q")) return true;
        break;
      }
      rr += dr; cc += df;
    }
  }
  return false;
}

// pseudo-legal moves for a piece at r,c (does not check for leaving own king in check)
function pseudoMoves(board, r, c, castleRights, enPassant) {
  const p = board[r][c];
  if (!p) return [];
  const col = color(p), t = type(p);
  const moves = [];
  const pushIf = (rr, cc, opts = {}) => {
    if (!inBounds(rr, cc)) return;
    const target = board[rr][cc];
    if (!target || color(target) !== col) moves.push({ r: rr, c: cc, ...opts });
  };

  if (t === "P") {
    const dir = col === "w" ? -1 : 1;
    const startRow = col === "w" ? 6 : 1;
    const promoRow = col === "w" ? 0 : 7;
    if (inBounds(r + dir, c) && !board[r + dir][c]) {
      moves.push({ r: r + dir, c, promo: r + dir === promoRow });
      if (r === startRow && !board[r + 2 * dir][c]) {
        moves.push({ r: r + 2 * dir, c, doubleStep: true });
      }
    }
    for (const df of [-1, 1]) {
      const rr = r + dir, cc = c + df;
      if (!inBounds(rr, cc)) continue;
      const target = board[rr][cc];
      if (target && color(target) === opp(col)) {
        moves.push({ r: rr, c: cc, promo: rr === promoRow });
      } else if (enPassant && enPassant.r === rr && enPassant.c === cc) {
        moves.push({ r: rr, c: cc, enPassantCapture: true });
      }
    }
  } else if (t === "N") {
    const deltas = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
    for (const [dr, df] of deltas) pushIf(r + dr, c + df);
  } else if (t === "K") {
    for (let dr = -1; dr <= 1; dr++)
      for (let df = -1; df <= 1; df++) {
        if (!dr && !df) continue;
        pushIf(r + dr, c + df);
      }
    // castling
    const rights = castleRights[col];
    const homeRow = col === "w" ? 7 : 0;
    if (r === homeRow && c === 4 && !isSquareAttacked(board, r, c, opp(col))) {
      if (rights.k && !board[homeRow][5] && !board[homeRow][6] && board[homeRow][7] === col + "R") {
        if (!isSquareAttacked(board, homeRow, 5, opp(col)) && !isSquareAttacked(board, homeRow, 6, opp(col))) {
          moves.push({ r: homeRow, c: 6, castle: "k" });
        }
      }
      if (rights.q && !board[homeRow][3] && !board[homeRow][2] && !board[homeRow][1] && board[homeRow][0] === col + "R") {
        if (!isSquareAttacked(board, homeRow, 3, opp(col)) && !isSquareAttacked(board, homeRow, 2, opp(col))) {
          moves.push({ r: homeRow, c: 2, castle: "q" });
        }
      }
    }
  } else {
    let dirs = [];
    if (t === "R") dirs = [[-1,0],[1,0],[0,-1],[0,1]];
    if (t === "B") dirs = [[-1,-1],[-1,1],[1,-1],[1,1]];
    if (t === "Q") dirs = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]];
    for (const [dr, df] of dirs) {
      let rr = r + dr, cc = c + df;
      while (inBounds(rr, cc)) {
        const target = board[rr][cc];
        if (!target) {
          moves.push({ r: rr, c: cc });
        } else {
          if (color(target) !== col) moves.push({ r: rr, c: cc });
          break;
        }
        rr += dr; cc += df;
      }
    }
  }
  return moves;
}

function applyMove(board, from, move, castleRights, enPassant) {
  const nb = cloneBoard(board);
  const p = nb[from.r][from.c];
  const col = color(p);
  let newEnPassant = null;
  let capturedPiece = move.enPassantCapture ? col === "w" ? "bP" : "wP" : nb[move.r][move.c];

  nb[from.r][from.c] = null;
  nb[move.r][move.c] = move.promo ? col + "Q" : p;

  if (move.enPassantCapture) {
    nb[from.r][move.c] = null; // captured pawn sits on same row as `from`, same col as dest
  }
  if (move.doubleStep) {
    newEnPassant = { r: (from.r + move.r) / 2, c: from.c };
  }
  if (move.castle) {
    const homeRow = from.r;
    if (move.castle === "k") {
      nb[homeRow][5] = nb[homeRow][7];
      nb[homeRow][7] = null;
    } else {
      nb[homeRow][3] = nb[homeRow][0];
      nb[homeRow][0] = null;
    }
  }

  const newRights = { w: { ...castleRights.w }, b: { ...castleRights.b } };
  if (type(p) === "K") { newRights[col].k = false; newRights[col].q = false; }
  if (type(p) === "R") {
    if (from.r === (col === "w" ? 7 : 0) && from.c === 0) newRights[col].q = false;
    if (from.r === (col === "w" ? 7 : 0) && from.c === 7) newRights[col].k = false;
  }
  // rook captured on its home square removes castling rights too
  if (move.r === 7 && move.c === 0) newRights.w.q = false;
  if (move.r === 7 && move.c === 7) newRights.w.k = false;
  if (move.r === 0 && move.c === 0) newRights.b.q = false;
  if (move.r === 0 && move.c === 7) newRights.b.k = false;

  return { board: nb, enPassant: newEnPassant, castleRights: newRights, captured: capturedPiece };
}

function legalMovesFor(board, r, c, castleRights, enPassant) {
  const p = board[r][c];
  if (!p) return [];
  const col = color(p);
  const pseudo = pseudoMoves(board, r, c, castleRights, enPassant);
  return pseudo.filter((m) => {
    const { board: nb } = applyMove(board, { r, c }, m, castleRights, enPassant);
    const kingPos = findKing(nb, col);
    if (!kingPos) return false;
    return !isSquareAttacked(nb, kingPos[0], kingPos[1], opp(col));
  });
}

function allLegalMoves(board, side, castleRights, enPassant) {
  const list = [];
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && color(p) === side) {
        const moves = legalMovesFor(board, r, c, castleRights, enPassant);
        for (const m of moves) list.push({ from: { r, c }, move: m });
      }
    }
  return list;
}

function squareName(r, c) {
  return files[c] + (8 - r);
}

export default function ChessBoard() {
  const [board, setBoard] = useState(cloneBoard(START));
  const [turn, setTurn] = useState("w");
  const [selected, setSelected] = useState(null);
  const [castleRights, setCastleRights] = useState({ w: { k: true, q: true }, b: { k: true, q: true } });
  const [enPassant, setEnPassant] = useState(null);
  const [history, setHistory] = useState([]);
  const [captured, setCaptured] = useState({ w: [], b: [] });
  const [status, setStatus] = useState("");

  const legalForSelected = useMemo(() => {
    if (!selected) return [];
    return legalMovesFor(board, selected.r, selected.c, castleRights, enPassant);
  }, [selected, board, castleRights, enPassant]);

  const kingInCheck = useMemo(() => {
    const kp = findKing(board, turn);
    if (!kp) return null;
    return isSquareAttacked(board, kp[0], kp[1], opp(turn)) ? kp : null;
  }, [board, turn]);

  function resetGame() {
    setBoard(cloneBoard(START));
    setTurn("w");
    setSelected(null);
    setCastleRights({ w: { k: true, q: true }, b: { k: true, q: true } });
    setEnPassant(null);
    setHistory([]);
    setCaptured({ w: [], b: [] });
    setStatus("");
  }

  function handleSquareClick(r, c) {
    if (status.includes("wins") || status.includes("Stalemate")) return;
    const piece = board[r][c];

    if (selected) {
      const move = legalForSelected.find((m) => m.r === r && m.c === c);
      if (move) {
        const { board: nb, enPassant: newEP, castleRights: newRights, captured: cap } = applyMove(
          board, selected, move, castleRights, enPassant
        );
        setBoard(nb);
        setCastleRights(newRights);
        setEnPassant(newEP);
        if (cap) {
          setCaptured((prev) => ({ ...prev, [opp(turn)]: [...prev[opp(turn)], cap] }));
        }
        const movingPiece = board[selected.r][selected.c];
        const notation = `${type(movingPiece)}${squareName(selected.r, selected.c)}${cap ? "x" : "-"}${squareName(r, c)}`;
        setHistory((h) => [...h, notation]);

        const nextTurn = opp(turn);
        const moves = allLegalMoves(nb, nextTurn, newRights, newEP);
        const kp = findKing(nb, nextTurn);
        const inCheck = kp && isSquareAttacked(nb, kp[0], kp[1], opp(nextTurn));
        if (moves.length === 0) {
          setStatus(inCheck ? `Checkmate — ${turn === "w" ? "White" : "Black"} wins` : "Stalemate — draw");
        } else if (inCheck) {
          setStatus(`${nextTurn === "w" ? "White" : "Black"} is in check`);
        } else {
          setStatus("");
        }
        setTurn(nextTurn);
        setSelected(null);
        return;
      }
      if (piece && color(piece) === turn) {
        setSelected({ r, c });
      } else {
        setSelected(null);
      }
    } else if (piece && color(piece) === turn) {
      setSelected({ r, c });
    }
  }

  const pieceValue = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };
  const materialDiff = captured.w.reduce((s, p) => s + pieceValue[type(p)], 0) -
    captured.b.reduce((s, p) => s + pieceValue[type(p)], 0);

  return (
    <div style={{
      fontFamily: "system-ui, sans-serif",
      maxWidth: 640,
      margin: "0 auto",
      padding: 16,
      background: "#1c1712",
      borderRadius: 16,
      color: "#e8dcc8",
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 10 }}>
        <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600, letterSpacing: 0.5, color: "#e8dcc8" }}>Chess</h2>
        <button
          onClick={resetGame}
          style={{
            background: "transparent",
            border: "1px solid #6b5a45",
            color: "#c9a227",
            borderRadius: 6,
            padding: "4px 10px",
            fontSize: 13,
            cursor: "pointer",
          }}
        >
          New game
        </button>
      </div>

      <div style={{ marginBottom: 10, fontSize: 14, minHeight: 20, color: status ? "#e08a4a" : "#a89a80" }}>
        {status || (kingInCheck ? `${turn === "w" ? "White" : "Black"} is in check` : `${turn === "w" ? "White" : "Black"} to move`)}
      </div>

      <div style={{
        display: "grid",
        gridTemplateColumns: "repeat(8, 1fr)",
        gridTemplateRows: "repeat(8, 1fr)",
        width: "100%",
        aspectRatio: "1 / 1",
        border: "3px solid #4a3826",
        borderRadius: 4,
        overflow: "hidden",
      }}>
        {board.map((row, r) =>
          row.map((piece, c) => {
            const isDark = (r + c) % 2 === 1;
            const isSelected = selected && selected.r === r && selected.c === c;
            const moveHere = legalForSelected.find((m) => m.r === r && m.c === c);
            const isKingInCheck = kingInCheck && kingInCheck[0] === r && kingInCheck[1] === c;
            return (
              <div
                key={`${r}-${c}`}
                onClick={() => handleSquareClick(r, c)}
                style={{
                  position: "relative",
                  background: isKingInCheck ? "#8a2e2e" : isSelected ? "#7a6a2e" : isDark ? "#7c5a3a" : "#e8dcc8",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  userSelect: "none",
                }}
              >
                {piece && (
                  <span style={{
                    fontSize: "min(7vw, 34px)",
                    color: color(piece) === "w" ? "#fbf6ec" : "#241a10",
                    textShadow: color(piece) === "w" ? "0 0 2px rgba(0,0,0,0.6)" : "none",
                    lineHeight: 1,
                  }}>
                    {PIECES[piece]}
                  </span>
                )}
                {moveHere && !piece && (
                  <div style={{
                    position: "absolute", width: "28%", height: "28%", borderRadius: "50%",
                    background: "rgba(201,162,39,0.65)",
                  }} />
                )}
                {moveHere && piece && (
                  <div style={{
                    position: "absolute", inset: 3, borderRadius: "50%",
                    border: "3px solid rgba(201,162,39,0.85)",
                  }} />
                )}
                {c === 0 && (
                  <span style={{ position: "absolute", top: 2, left: 3, fontSize: 10, color: isDark ? "#e8dcc8" : "#7c5a3a", opacity: 0.8 }}>
                    {8 - r}
                  </span>
                )}
                {r === 7 && (
                  <span style={{ position: "absolute", bottom: 1, right: 3, fontSize: 10, color: isDark ? "#e8dcc8" : "#7c5a3a", opacity: 0.8 }}>
                    {files[c]}
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10, fontSize: 20 }}>
        <div>
          {captured.b.map((p, i) => <span key={i}>{PIECES[p]}</span>)}
          {materialDiff > 0 && <span style={{ fontSize: 12, color: "#a89a80", marginLeft: 4 }}>+{materialDiff}</span>}
        </div>
        <div>
          {captured.w.map((p, i) => <span key={i}>{PIECES[p]}</span>)}
          {materialDiff < 0 && <span style={{ fontSize: 12, color: "#a89a80", marginLeft: 4 }}>+{-materialDiff}</span>}
        </div>
      </div>

      {history.length > 0 && (
        <div style={{
          marginTop: 12, fontSize: 12, color: "#a89a80", maxHeight: 70, overflowY: "auto",
          borderTop: "1px solid #4a3826", paddingTop: 8, lineHeight: 1.6,
        }}>
          {history.map((m, i) => (
            <span key={i} style={{ marginRight: 10 }}>
              {i % 2 === 0 ? `${i / 2 + 1}. ` : ""}{m}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
