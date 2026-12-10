export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RingLayout {
  center: Box;
  /** Positions around the centre, nearest first; every item has the same size. */
  slots: Box[];
}

const GAP = 12;
const MARGIN = 24;
const RATIO = 1.5;
const MIN_WIDTH = 44;
const MAX_WIDTH = 110;

/**
 * Big poster in the middle of the window, the others around it on a grid. The small posters are
 * made as big as possible while all of `count` still fit in the window; the cells nearest to the
 * centre are taken first, which keeps the ring balanced. Past the smallest size, the rest is left out.
 */
export function layoutPosterRing(count: number, viewportWidth: number, viewportHeight: number): RingLayout {
  const centerHeight = Math.min(viewportHeight * 0.5, viewportWidth * 0.3 * RATIO);
  const centerWidth = centerHeight / RATIO;

  const build = (cellWidth: number): RingLayout => {
    const cellHeight = cellWidth * RATIO;
    const stepX = cellWidth + GAP;
    const stepY = cellHeight + GAP;
    // The centre takes a block of whole cells, so the grid around it stays aligned
    const blockColumns = Math.max(1, Math.ceil((centerWidth + GAP) / stepX));
    const blockRows = Math.max(1, Math.ceil((centerHeight + GAP) / stepY));
    const originX = (viewportWidth - (blockColumns * stepX - GAP)) / 2;
    const originY = (viewportHeight - (blockRows * stepY - GAP)) / 2;
    const center: Box = {
      x: (viewportWidth - centerWidth) / 2,
      y: (viewportHeight - centerHeight) / 2,
      width: centerWidth,
      height: centerHeight,
    };

    const maxLeft = Math.floor((originX - MARGIN) / stepX);
    const maxRight = Math.floor((viewportWidth - MARGIN - originX - (blockColumns * stepX - GAP)) / stepX);
    const maxUp = Math.floor((originY - MARGIN) / stepY);
    const maxDown = Math.floor((viewportHeight - MARGIN - originY - (blockRows * stepY - GAP)) / stepY);

    const slots: Box[] = [];
    for (let row = -maxUp; row < blockRows + maxDown; row++) {
      for (let column = -maxLeft; column < blockColumns + maxRight; column++) {
        const insideBlock = column >= 0 && column < blockColumns && row >= 0 && row < blockRows;
        if (insideBlock) continue;
        slots.push({ x: originX + column * stepX, y: originY + row * stepY, width: cellWidth, height: cellHeight });
      }
    }
    const distance = (box: Box) =>
      (box.x + box.width / 2 - viewportWidth / 2) ** 2 + (box.y + box.height / 2 - viewportHeight / 2) ** 2;
    return { center, slots: slots.sort((a, b) => distance(a) - distance(b)) };
  };

  for (let cellWidth = MAX_WIDTH; cellWidth > MIN_WIDTH; cellWidth -= 2) {
    const layout = build(cellWidth);
    if (layout.slots.length >= count) return { ...layout, slots: layout.slots.slice(0, count) };
  }
  const smallest = build(MIN_WIDTH);
  return { ...smallest, slots: smallest.slots.slice(0, count) };
}
