/* QR-код генератор (byte mode, версии 1-10, уровни L/M/Q/H)
   Реализация по стандарту ISO/IEC 18004. Без внешних зависимостей. */
(function (global) {
  'use strict';

  // Таблица RS-блоков: [версия][уровень] = [count, totalCodewords, dataCodewords]...
  // Уровни: 0=L, 1=M, 2=Q, 3=H
  var RS_BLOCK_TABLE = {
    1: [[1,26,19],[1,26,16],[1,26,13],[1,26,9]],
    2: [[1,44,34],[1,44,28],[1,44,22],[1,44,16]],
    3: [[1,70,55],[1,70,44],[2,35,17],[2,35,13]],
    4: [[1,100,80],[2,50,32],[2,50,24],[4,25,9]],
    5: [[1,134,108],[2,67,43],[2,33,15,2,34,16],[2,33,11,2,34,12]],
    6: [[2,86,68],[4,43,27],[4,43,19],[4,43,15]],
    7: [[2,98,78],[4,49,31],[2,32,14,4,33,15],[4,39,13,1,40,14]],
    8: [[2,121,97],[2,60,38,2,61,39],[4,40,18,2,41,19],[4,40,14,2,41,15]],
    9: [[2,146,116],[3,58,36,2,59,37],[4,36,16,4,37,17],[4,36,12,4,37,13]],
    10:[[2,86,68,2,87,69],[4,69,43,1,70,44],[6,43,19,2,44,20],[6,43,15,2,44,16]]
  };

  // Позиции выравнивающих узоров
  var ALIGN_POS = {
    1: [], 2: [6,18], 3: [6,22], 4: [6,26], 5: [6,30],
    6: [6,34], 7: [6,22,38], 8: [6,24,42], 9: [6,26,46], 10: [6,28,50]
  };

  var EC_LEVELS = { L: 0, M: 1, Q: 2, H: 3 };
  var EC_BITS = { L: 1, M: 0, Q: 3, H: 2 }; // форматные биты

  function utf8Bytes(str) {
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) { out.push(0xC0 | (c >> 6), 0x80 | (c & 63)); }
      else if (c < 0xD800 || c >= 0xE000) {
        out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      } else {
        i++;
        var c2 = str.charCodeAt(i);
        var cp = 0x10000 + ((c - 0xD800) << 10) + (c2 - 0xDC00);
        out.push(0xF0 | (cp >> 18), 0x80 | ((cp >> 12) & 63),
                 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
      }
    }
    return out;
  }

  // GF(256) арифметика
  var EXP = new Array(512), LOG = new Array(256);
  (function () {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      EXP[i] = x; LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11D;
    }
    for (var j = 255; j < 512; j++) EXP[j] = EXP[j - 255];
  })();

  function gmul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGeneratorPoly(deg) {
    var poly = [1];
    for (var i = 0; i < deg; i++) {
      var next = new Array(poly.length + 1).fill(0);
      for (var j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gmul(poly[j], EXP[i]);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecCount) {
    var gen = rsGeneratorPoly(ecCount);
    var res = new Array(ecCount).fill(0);
    for (var i = 0; i < data.length; i++) {
      var factor = data[i] ^ res[0];
      res.shift();
      res.push(0);
      if (factor !== 0) {
        for (var j = 0; j < ecCount; j++) {
          res[j] ^= gmul(gen[j + 1], factor);
        }
      }
    }
    return res;
  }

  function getBlockInfo(version, level) {
    var row = RS_BLOCK_TABLE[version][EC_LEVELS[level]];
    var blocks = [];
    for (var i = 0; i < row.length; i += 3) {
      blocks.push({ count: row[i], total: row[i + 1], data: row[i + 2] });
    }
    var totalData = 0, totalAll = 0;
    blocks.forEach(function (b) { totalData += b.count * b.data; totalAll += b.count * b.total; });
    return { blocks: blocks, totalData: totalData, totalAll: totalAll, ecPerBlock: blocks[0].total - blocks[0].data };
  }

  function BitBuffer() { this.bits = []; }
  BitBuffer.prototype.put = function (num, len) {
    for (var i = len - 1; i >= 0; i--) this.bits.push((num >>> i) & 1);
  };

  function makeData(bytes, version, level) {
    var info = getBlockInfo(version, level);
    var buf = new BitBuffer();
    buf.put(4, 4); // byte mode
    // счётчик длины: версия 1-9 = 8 бит, 10+ = 16 бит
    buf.put(bytes.length, version < 10 ? 8 : 16);
    for (var i = 0; i < bytes.length; i++) buf.put(bytes[i], 8);

    var capacity = info.totalData * 8;
    if (buf.bits.length > capacity) return null;

    // terminator
    var term = Math.min(4, capacity - buf.bits.length);
    buf.put(0, term);
    // до байта
    while (buf.bits.length % 8 !== 0) buf.bits.push(0);
    // padding
    var padBytes = [0xEC, 0x11];
    var pi = 0;
    while (buf.bits.length < capacity) {
      buf.put(padBytes[pi % 2], 8);
      pi++;
    }

    // в байты
    var dataBytes = [];
    for (var b = 0; b < buf.bits.length; b += 8) {
      var v = 0;
      for (var k = 0; k < 8; k++) v = (v << 1) | buf.bits[b + k];
      dataBytes.push(v);
    }

    // разбить на блоки
    var blocks = [];
    var offset = 0;
    info.blocks.forEach(function (bi) {
      for (var c = 0; c < bi.count; c++) {
        var d = dataBytes.slice(offset, offset + bi.data);
        offset += bi.data;
        blocks.push({ data: d, ec: rsEncode(d, bi.total - bi.data) });
      }
    });

    // перемежение
    var maxData = Math.max.apply(null, blocks.map(function (b) { return b.data.length; }));
    var maxEc = Math.max.apply(null, blocks.map(function (b) { return b.ec.length; }));
    var out = [];
    for (var di = 0; di < maxData; di++) {
      blocks.forEach(function (b) { if (di < b.data.length) out.push(b.data[di]); });
    }
    for (var ei = 0; ei < maxEc; ei++) {
      blocks.forEach(function (b) { if (ei < b.ec.length) out.push(b.ec[ei]); });
    }
    return out;
  }

  function makeMatrix(version, level, dataCodewords) {
    var size = version * 4 + 17;
    var modules = [];
    var reserved = [];
    for (var i = 0; i < size; i++) {
      modules.push(new Array(size).fill(0));
      reserved.push(new Array(size).fill(false));
    }

    function setModule(r, c, dark) {
      modules[r][c] = dark ? 1 : 0;
      reserved[r][c] = true;
    }

    // finder patterns
    function finder(r, c) {
      for (var dr = -1; dr <= 7; dr++) {
        for (var dc = -1; dc <= 7; dc++) {
          var rr = r + dr, cc = c + dc;
          if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
          var dark = (dr >= 0 && dr <= 6 && (dc === 0 || dc === 6)) ||
                     (dc >= 0 && dc <= 6 && (dr === 0 || dr === 6)) ||
                     (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
          setModule(rr, cc, dark);
        }
      }
    }
    finder(0, 0); finder(0, size - 7); finder(size - 7, 0);

    // timing
    for (var t = 8; t < size - 8; t++) {
      if (!reserved[6][t]) setModule(6, t, t % 2 === 0);
      if (!reserved[t][6]) setModule(t, 6, t % 2 === 0);
    }

    // alignment
    var pos = ALIGN_POS[version];
    for (var a = 0; a < pos.length; a++) {
      for (var b = 0; b < pos.length; b++) {
        var ar = pos[a], ac = pos[b];
        if ((ar === 6 && ac === 6) || (ar === 6 && ac === size - 7) || (ar === size - 7 && ac === 6)) continue;
        for (var dr2 = -2; dr2 <= 2; dr2++) {
          for (var dc2 = -2; dc2 <= 2; dc2++) {
            var dark2 = Math.max(Math.abs(dr2), Math.abs(dc2)) !== 1;
            setModule(ar + dr2, ac + dc2, dark2);
          }
        }
      }
    }

    // format info (резерв)
    for (var f = 0; f < 9; f++) {
      if (!reserved[8][f]) setModule(8, f, false);
      if (!reserved[f][8]) setModule(f, 8, false);
    }
    for (var f2 = 0; f2 < 8; f2++) {
      if (!reserved[8][size - 1 - f2]) setModule(8, size - 1 - f2, false);
      if (!reserved[size - 1 - f2][8]) setModule(size - 1 - f2, 8, false);
    }
    setModule(size - 8, 8, true); // dark module

    // version info (v>=7)
    if (version >= 7) {
      for (var vi = 0; vi < 6; vi++) {
        for (var vj = 0; vj < 3; vj++) {
          setModule(size - 11 + vj, vi, false);
          setModule(vi, size - 11 + vj, false);
        }
      }
    }

    // размещение данных
    var bitIndex = 0;
    var totalBits = dataCodewords.length * 8;
    function nextBit() {
      if (bitIndex >= totalBits) return 0;
      var byteVal = dataCodewords[bitIndex >> 3];
      var bit = (byteVal >> (7 - (bitIndex & 7))) & 1;
      bitIndex++;
      return bit;
    }

    var upward = true;
    for (var col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (var k = 0; k < size; k++) {
        var row = upward ? size - 1 - k : k;
        for (var cc2 = 0; cc2 < 2; cc2++) {
          var c2 = col - cc2;
          if (!reserved[row][c2]) {
            modules[row][c2] = nextBit();
          }
        }
      }
      upward = !upward;
    }

    // маска + format info
    var bestMask = 0, bestScore = Infinity;
    var maskFns = [
      function (r, c) { return (r + c) % 2 === 0; },
      function (r, c) { return r % 2 === 0; },
      function (r, c) { return c % 3 === 0; },
      function (r, c) { return (r + c) % 3 === 0; },
      function (r, c) { return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0; },
      function (r, c) { return (r * c) % 2 + (r * c) % 3 === 0; },
      function (r, c) { return ((r * c) % 2 + (r * c) % 3) % 2 === 0; },
      function (r, c) { return ((r + c) % 2 + (r * c) % 3) % 2 === 0; }
    ];

    function applyMask(maskIdx) {
      var copy = modules.map(function (row) { return row.slice(); });
      for (var r = 0; r < size; r++) {
        for (var c = 0; c < size; c++) {
          if (!reserved[r][c] && maskFns[maskIdx](r, c)) {
            copy[r][c] ^= 1;
          }
        }
      }
      return copy;
    }

    function writeFormat(mtx, maskIdx) {
      var ecBits = EC_BITS[level];
      var data = (ecBits << 3) | maskIdx;
      var rem = data;
      for (var i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      var bits = ((data << 10) | rem) ^ 0x5412;

      for (var i2 = 0; i2 <= 5; i2++) mtx[8][i2] = (bits >> i2) & 1;
      mtx[8][7] = (bits >> 6) & 1;
      mtx[8][8] = (bits >> 7) & 1;
      mtx[7][8] = (bits >> 8) & 1;
      for (var i3 = 9; i3 < 15; i3++) mtx[14 - i3][8] = (bits >> i3) & 1;

      for (var i4 = 0; i4 < 8; i4++) mtx[size - 1 - i4][8] = (bits >> i4) & 1;
      for (var i5 = 8; i5 < 15; i5++) mtx[8][size - 15 + i5] = (bits >> i5) & 1;
      mtx[size - 8][8] = 1;
    }

    function penalty(mtx) {
      var score = 0;
      // правило 1: серии одинаковых
      for (var r = 0; r < size; r++) {
        var run = 1;
        for (var c = 1; c < size; c++) {
          if (mtx[r][c] === mtx[r][c - 1]) { run++; if (run === 5) score += 3; else if (run > 5) score++; }
          else run = 1;
        }
      }
      for (var c2 = 0; c2 < size; c2++) {
        var run2 = 1;
        for (var r2 = 1; r2 < size; r2++) {
          if (mtx[r2][c2] === mtx[r2 - 1][c2]) { run2++; if (run2 === 5) score += 3; else if (run2 > 5) score++; }
          else run2 = 1;
        }
      }
      // правило 2: блоки 2x2
      for (var r3 = 0; r3 < size - 1; r3++) {
        for (var c3 = 0; c3 < size - 1; c3++) {
          var v = mtx[r3][c3];
          if (v === mtx[r3][c3 + 1] && v === mtx[r3 + 1][c3] && v === mtx[r3 + 1][c3 + 1]) score += 3;
        }
      }
      // правило 3: паттерн 1011101
      var pat1 = [1,0,1,1,1,0,1,0,0,0,0];
      var pat2 = [0,0,0,0,1,0,1,1,1,0,1];
      for (var r4 = 0; r4 < size; r4++) {
        for (var c4 = 0; c4 <= size - 11; c4++) {
          var ok1 = true, ok2 = true;
          for (var p = 0; p < 11; p++) {
            if (mtx[r4][c4 + p] !== pat1[p]) ok1 = false;
            if (mtx[r4][c4 + p] !== pat2[p]) ok2 = false;
          }
          if (ok1) score += 40;
          if (ok2) score += 40;
        }
      }
      for (var c5 = 0; c5 < size; c5++) {
        for (var r5 = 0; r5 <= size - 11; r5++) {
          var ok3 = true, ok4 = true;
          for (var p2 = 0; p2 < 11; p2++) {
            if (mtx[r5 + p2][c5] !== pat1[p2]) ok3 = false;
            if (mtx[r5 + p2][c5] !== pat2[p2]) ok4 = false;
          }
          if (ok3) score += 40;
          if (ok4) score += 40;
        }
      }
      // правило 4: баланс тёмных
      var dark = 0;
      for (var r6 = 0; r6 < size; r6++) for (var c6 = 0; c6 < size; c6++) dark += mtx[r6][c6];
      var ratio = dark / (size * size) * 100;
      score += Math.floor(Math.abs(ratio - 50) / 5) * 10;
      return score;
    }

    var bestMatrix = null;
    bestScore = Infinity;
    for (var m = 0; m < 8; m++) {
      var mtx = applyMask(m);
      writeFormat(mtx, m);
      var sc = penalty(mtx);
      if (bestMatrix === null || sc < bestScore) { bestScore = sc; bestMask = m; bestMatrix = mtx; }
    }
    return { matrix: bestMatrix, mask: bestMask };
  }

  function generate(text, level) {
    level = level || 'M';
    var bytes = utf8Bytes(text);
    for (var v = 1; v <= 10; v++) {
      var info = getBlockInfo(v, level);
      // проверка ёмкости: 4 + длина + данные
      var lenBits = v < 10 ? 8 : 16;
      if (4 + lenBits + bytes.length * 8 <= info.totalData * 8) {
        var dataCw = makeData(bytes, v, level);
        if (dataCw) { var res = makeMatrix(v, level, dataCw); return { version: v, size: v * 4 + 17, matrix: res.matrix, mask: res.mask }; }
      }
    }
    return null;
  }

  function toSVG(result, opts) {
    opts = opts || {};
    var scale = opts.scale || 4;
    var margin = opts.margin == null ? 4 : opts.margin;
    var size = result.size;
    var total = (size + margin * 2) * scale;
    var parts = [];
    parts.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + total + '" height="' + total +
               '" viewBox="0 0 ' + total + ' ' + total + '" shape-rendering="crispEdges">');
    parts.push('<rect width="' + total + '" height="' + total + '" fill="#ffffff"/>');
    var d = [];
    for (var r = 0; r < size; r++) {
      for (var c = 0; c < size; c++) {
        if (result.matrix[r][c]) {
          var x = (c + margin) * scale, y = (r + margin) * scale;
          d.push('M' + x + ' ' + y + 'h' + scale + 'v' + scale + 'h-' + scale + 'z');
        }
      }
    }
    if (d.length) parts.push('<path d="' + d.join('') + '" fill="#000000"/>');
    parts.push('</svg>');
    return parts.join('');
  }

  function toCanvas(result, canvas, opts) {
    opts = opts || {};
    var scale = opts.scale || 4;
    var margin = opts.margin == null ? 4 : opts.margin;
    var size = result.size;
    var total = (size + margin * 2) * scale;
    canvas.width = total;
    canvas.height = total;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, total, total);
    ctx.fillStyle = '#000000';
    for (var r = 0; r < size; r++) {
      for (var c = 0; c < size; c++) {
        if (result.matrix[r][c]) {
          ctx.fillRect((c + margin) * scale, (r + margin) * scale, scale, scale);
        }
      }
    }
    return canvas;
  }

  global.QRCodeGen = { generate: generate, toSVG: toSVG, toCanvas: toCanvas };
})(window);
