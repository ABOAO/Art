(() => {
  'use strict';

  const width = 591;
  const height = 1280;
  const rows = 30;
  const count = 411;

  function rowStart(row) {
    return Math.floor(row * count / rows);
  }

  function columnsInRow(row) {
    return rowStart(row + 1) - rowStart(row);
  }

  function cell(column, row) {
    const columns = columnsInRow(row);
    const left = Math.ceil(column * width / columns);
    const top = Math.ceil(row * height / rows);
    const w = Math.ceil((column + 1) * width / columns) - left;
    const h = Math.ceil((row + 1) * height / rows) - top;
    const x = left + Math.floor(w / 2);
    const y = top + Math.floor(h / 2);
    return { index: rowStart(row) + column, column, row, left, top, width: w, height: h, x, y, pixel: y * width + x + 1 };
  }

  function cellAt(x, y) {
    const row = Math.floor(y * rows / height);
    return cell(Math.floor(x * columnsInRow(row) / width), row);
  }

  function crop(image, x, y, canvas = document.createElement('canvas')) {
    const patch = cellAt(x, y);
    canvas.width = patch.width;
    canvas.height = patch.height;
    canvas.getContext('2d').drawImage(image, patch.left, patch.top, patch.width, patch.height,
      0, 0, patch.width, patch.height);
    return canvas;
  }

  window.SeanGrains = Object.freeze({ width, height, rows, count, columnsInRow, cell, cellAt, crop });
})();
