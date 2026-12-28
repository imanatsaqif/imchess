/** The piece drawings, on a 45 by 45 grid. Used for the board and for the large pieces beside it.
 * Adapted from the chess pieces by Colin M.L. Burnett (GPL), as shipped with chessground. */
export const PIECES = {
  K: ['M20.9 13V9.6h-2.8V6.4h2.8V3.6h3.2v2.8h2.8v3.2h-2.8V13z', 'M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5', 'M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10z'],
  Q: ['M9 26c8.5-1.5 21-1.5 27 0l3-11.5-7.6 6L30.6 11l-5 8.6L22.5 9.5l-3.1 10.1-5-8.6-.8 9.5-7.6-6zM9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1 2.5-1 2.5-1.5 1.5 0 2.5 0 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z', 'M3.2 12a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0-5.6 0M11.2 9a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0-5.6 0M19.7 8a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0-5.6 0M28.2 9a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0-5.6 0M36.2 12a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0-5.6 0'],
  R: ['M9 39h27v-3H9zM12 36v-4h21v4zM14 29.5V17h17v12.5l1.5 2.5h-20zM11 14V9h4v2h5V9h5v2h5V9h4v5l-3 3H14z'],
  B: ['M9 36c3.4-1 10 .4 13.5-2 3.4 2.4 10 1 13.5 2 0 0 1.6.5 3 2-.7 1-1.6 1-3 .5-3.4-1-10 .5-13.5-1-3.4 1.5-10 0-13.5 1-1.4.5-2.3.5-3-.5 1.4-2 3-2 3-2zM15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z', 'M20 8a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0'],
  N: ['M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21', 'M24 18c.4 2.9-5.5 7.4-8 9-3 2-2.8 4.3-5 4-1-.9 1.4-3 0-3-1 0 .2 1.2-1 2-1 0-4 1-4-4 0-2 6-12 6-12s1.9-1.9 2-3.5c-.7-1-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.8-2 2.5-3c1 0 1 3 1 3', 'M14.5 16h1'],
  P: ['M22.5 9a4 4 0 0 0-3.2 6.4C17.3 16.5 16 18.6 16 21c0 2 .9 3.8 2.4 5-3 1.1-7.4 5.6-7.4 13.5h23c0-7.9-4.4-12.4-7.4-13.5a6.5 6.5 0 0 0-.9-10.6A4 4 0 0 0 22.5 9z'],
}

export type Piece = keyof typeof PIECES

const NAMES: Record<Piece, string> = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn' }

/** Light lines inside the black pieces, which have a black edge. They never touch the edge, so no square colour can swallow them. */
const DETAILS: Record<Piece, string> = {
  K: 'M31.5 28.7s7.8-3.7 5.6-8.7C33.8 15 25 18.4 22.5 25.2 20 18.4 11.2 15 7.9 20c-2.2 5 5.6 8.7 5.6 8.7M13.5 31.7c5-2.2 13-2.2 18 0M13.5 35.3c5-2.2 13-2.2 18 0',
  Q: 'M11.5 28.7c7-1.1 15-1.1 22 0M13.5 32.8c6-.9 12-.9 18 0M13.3 36.4c6 .8 12.4 .8 18.4 0',
  R: 'M14 34.2h17M15.5 30.5h14M15.5 17h14',
  B: 'M17.8 27.3c3-.8 6.4-.8 9.4 0M17 31.3c3.5-1 7.5-1 11 0M22.5 16v6M19.5 19h6',
  N: 'M26 12.8c6.4 2.7 9.4 10.2 9.3 23.7M14.5 16.3h1M22.8 19.5c-.4 1.7-1.7 3-3.3 4.2',
  P: '',
}

/** Makes the drawings available to the board's styles as --white-king, --black-pawn and so on, in the colour of --piece. */
export function installPieces() {
  const dark = getComputedStyle(document.documentElement).getPropertyValue('--piece')
  for (const [color, fill] of [['white', '#fff'], ['black', dark]]) {
    for (const piece of Object.keys(PIECES) as Piece[]) {
      const shapes = PIECES[piece].map((d) => `<path d="${d}"/>`).join('') + (color === 'black' ? `<path d="${DETAILS[piece]}" fill="none" stroke="#fff" stroke-width="1.3"/>` : '')
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45" fill="${fill}" stroke="${dark}" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">${shapes}</svg>`
      document.documentElement.style.setProperty(`--${color}-${NAMES[piece]}`, `url("data:image/svg+xml,${encodeURIComponent(svg)}")`)
    }
  }
}
