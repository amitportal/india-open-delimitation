/* Pure-JS Standards-Compliant ESRI Polygon Shapefile (.shp/.shx/.dbf/.prj/.cpg) & ZIP Exporter
 * Zero external dependencies — runs 100% client-side on Vercel, GitHub Pages, and offline browsers.
 * Tested against pyogrio/GDAL/QGIS for Polygon/MultiPolygon winding order, dBASE III attributes, and WGS84 CRS.
 */
(function (global) {
  "use strict";

  const WGS84_PRJ =
    'GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",SPHEROID["WGS_1984",6378137.0,298.257223563]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]]';

  const encoder = new TextEncoder();

  // Precomputed IEEE 802.3 CRC32 table
  const CRC_TABLE = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    CRC_TABLE[i] = c >>> 0;
  }

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function signedRingArea(ring) {
    let area = 0;
    for (let i = 0; i < ring.length - 1; i++) {
      const [x1, y1] = ring[i];
      const [x2, y2] = ring[i + 1];
      area += (x1 * y2 - x2 * y1);
    }
    return area * 0.5;
  }

  function ensureClosed(ring) {
    if (!ring || ring.length < 3) return null;
    const out = ring.map((pt) => [Number(pt[0]), Number(pt[1])]);
    const first = out[0];
    const last = out[out.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) {
      out.push([first[0], first[1]]);
    }
    return out.length >= 4 ? out : null;
  }

  function orientRing(ring, wantClockwise) {
    const closed = ensureClosed(ring);
    if (!closed) return null;
    // In lon/lat (Cartesian XY): signed area < 0 is clockwise, > 0 is counter-clockwise
    const area = signedRingArea(closed);
    const isClockwise = area < 0;
    if (wantClockwise !== isClockwise) {
      closed.reverse();
    }
    return closed;
  }

  function extractPolygonRings(geometry) {
    if (!geometry) return [];
    const rings = [];
    if (geometry.type === "Polygon") {
      geometry.coordinates.forEach((r, idx) => {
        const oriented = orientRing(r, idx === 0);
        if (oriented) rings.push(oriented);
      });
    } else if (geometry.type === "MultiPolygon") {
      geometry.coordinates.forEach((poly) => {
        poly.forEach((r, idx) => {
          const oriented = orientRing(r, idx === 0);
          if (oriented) rings.push(oriented);
        });
      });
    }
    return rings;
  }

  function sanitizeDbfFieldName(raw, used) {
    let base = String(raw || "FIELD")
      .replace(/[^A-Za-z0-9_]/g, "_")
      .toUpperCase()
      .slice(0, 10);
    if (!base || /^[0-9]/.test(base)) base = ("F_" + base).slice(0, 10);
    let candidate = base;
    let n = 1;
    while (used.has(candidate)) {
      const suf = "_" + n++;
      candidate = base.slice(0, 10 - suf.length) + suf;
    }
    used.add(candidate);
    return candidate;
  }

  function flattenProperties(props) {
    const out = {};
    for (const [k, v] of Object.entries(props || {})) {
      if (v === null || v === undefined) {
        out[k] = "";
      } else if (typeof v === "boolean") {
        out[k] = v ? "YES" : "NO";
      } else if (typeof v === "number") {
        out[k] = Number.isFinite(v) ? v : 0;
      } else if (Array.isArray(v)) {
        if (k === "current_overlaps") {
          out["CUR_OVLP"] = v.map((x) => `${x.name} (${x.share_pct}%)`).join("; ");
        } else if (v.length > 0 && typeof v[0] !== "object") {
          out[k] = v.join("; ");
        }
      } else if (typeof v === "object") {
        // Skip deeply nested dict blobs except concise summary
        continue;
      } else {
        out[k] = String(v);
      }
    }
    return out;
  }

  function buildDbf(flatPropsList) {
    const usedNames = new Set();
    const keySet = new Set();
    flatPropsList.forEach((p) => Object.keys(p).forEach((k) => keySet.add(k)));
    if (keySet.size === 0) keySet.add("ID");

    const fields = [];
    for (const origKey of keySet) {
      const dbfName = sanitizeDbfFieldName(origKey, usedNames);
      let allNum = true;
      let hasFloat = false;
      let maxBytes = 1;
      for (const row of flatPropsList) {
        const val = row[origKey];
        if (val === "" || val === undefined || val === null) continue;
        if (typeof val !== "number") {
          allNum = false;
        } else if (!Number.isInteger(val)) {
          hasFloat = true;
        }
        const s = typeof val === "number" ? (hasFloat ? val.toFixed(4) : String(val)) : String(val);
        maxBytes = Math.max(maxBytes, encoder.encode(s).length);
      }
      if (allNum && flatPropsList.some((r) => typeof r[origKey] === "number")) {
        const len = Math.min(18, Math.max(hasFloat ? 14 : 10, maxBytes + 2));
        fields.push({ origKey, name: dbfName, type: "N", len, dec: hasFloat ? 4 : 0 });
      } else {
        const len = Math.min(254, Math.max(8, maxBytes));
        fields.push({ origKey, name: dbfName, type: "C", len, dec: 0 });
      }
    }

    const nRec = flatPropsList.length;
    const headerLen = 32 + fields.length * 32 + 1;
    const recLen = 1 + fields.reduce((acc, f) => acc + f.len, 0);
    const totalBytes = headerLen + nRec * recLen + 1;
    const buf = new ArrayBuffer(totalBytes);
    const view = new DataView(buf);
    const u8 = new Uint8Array(buf);

    const now = new Date();
    view.setUint8(0, 0x03);
    view.setUint8(1, now.getFullYear() - 1900);
    view.setUint8(2, now.getMonth() + 1);
    view.setUint8(3, now.getDate());
    view.setUint32(4, nRec, true);
    view.setUint16(8, headerLen, true);
    view.setUint16(10, recLen, true);
    view.setUint8(29, 0x00); // UTF-8 via .cpg

    let offset = 32;
    for (const f of fields) {
      const nb = encoder.encode(f.name);
      u8.set(nb.slice(0, 10), offset);
      view.setUint8(offset + 11, f.type.charCodeAt(0));
      view.setUint8(offset + 16, f.len);
      view.setUint8(offset + 17, f.dec);
      offset += 32;
    }
    view.setUint8(offset, 0x0d);
    offset += 1;

    for (const row of flatPropsList) {
      view.setUint8(offset, 0x20);
      offset += 1;
      for (const f of fields) {
        const raw = row[f.origKey];
        let str = "";
        if (f.type === "N") {
          if (typeof raw === "number" && Number.isFinite(raw)) {
            str = f.dec > 0 ? raw.toFixed(f.dec) : String(Math.round(raw));
          }
          str = str.slice(0, f.len).padStart(f.len, " ");
          const b = encoder.encode(str);
          u8.set(b.slice(0, f.len), offset);
        } else {
          str = raw === undefined || raw === null ? "" : String(raw);
          const b = encoder.encode(str);
          const nCopy = Math.min(f.len, b.length);
          u8.fill(0x20, offset, offset + f.len);
          u8.set(b.slice(0, nCopy), offset);
        }
        offset += f.len;
      }
    }
    view.setUint8(offset, 0x1a);
    return u8;
  }

  function geojsonToShpFiles(featureCollection, baseName) {
    const rawFeatures = (featureCollection && featureCollection.features) || [];
    const records = [];
    let gMinX = Infinity, gMinY = Infinity, gMaxX = -Infinity, gMaxY = -Infinity;

    for (const feat of rawFeatures) {
      const rings = extractPolygonRings(feat.geometry);
      if (rings.length === 0) continue;
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      let totalPts = 0;
      const parts = [];
      for (const ring of rings) {
        parts.push(totalPts);
        for (const [x, y] of ring) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
        totalPts += ring.length;
      }
      if (minX < gMinX) gMinX = minX;
      if (minY < gMinY) gMinY = minY;
      if (maxX > gMaxX) gMaxX = maxX;
      if (maxY > gMaxY) gMaxY = maxY;
      records.push({
        rings,
        parts,
        totalPts,
        bbox: [minX, minY, maxX, maxY],
        props: flattenProperties(feat.properties),
      });
    }

    if (records.length === 0) {
      gMinX = gMinY = gMaxX = gMaxY = 0;
    }

    // Calculate .shp byte size
    let shpByteLen = 100;
    for (const rec of records) {
      const contentBytes = 44 + rec.parts.length * 4 + rec.totalPts * 16;
      rec.contentWords = contentBytes / 2;
      rec.offsetWords = shpByteLen / 2;
      shpByteLen += 8 + contentBytes;
    }

    const shpBuf = new ArrayBuffer(shpByteLen);
    const shpView = new DataView(shpBuf);
    const shxByteLen = 100 + records.length * 8;
    const shxBuf = new ArrayBuffer(shxByteLen);
    const shxView = new DataView(shxBuf);

    function writeHeader(view, fileByteLen) {
      view.setInt32(0, 9994, false);
      view.setInt32(24, fileByteLen / 2, false);
      view.setInt32(28, 1000, true);
      view.setInt32(32, 5, true); // Polygon
      view.setFloat64(36, gMinX, true);
      view.setFloat64(44, gMinY, true);
      view.setFloat64(52, gMaxX, true);
      view.setFloat64(60, gMaxY, true);
    }

    writeHeader(shpView, shpByteLen);
    writeHeader(shxView, shxByteLen);

    let shpPos = 100;
    let shxPos = 100;
    records.forEach((rec, idx) => {
      shxView.setInt32(shxPos, rec.offsetWords, false);
      shxView.setInt32(shxPos + 4, rec.contentWords, false);
      shxPos += 8;

      shpView.setInt32(shpPos, idx + 1, false);
      shpView.setInt32(shpPos + 4, rec.contentWords, false);
      shpPos += 8;

      shpView.setInt32(shpPos, 5, true);
      shpView.setFloat64(shpPos + 4, rec.bbox[0], true);
      shpView.setFloat64(shpPos + 12, rec.bbox[1], true);
      shpView.setFloat64(shpPos + 20, rec.bbox[2], true);
      shpView.setFloat64(shpPos + 28, rec.bbox[3], true);
      shpView.setInt32(shpPos + 36, rec.parts.length, true);
      shpView.setInt32(shpPos + 40, rec.totalPts, true);
      shpPos += 44;

      for (const pIdx of rec.parts) {
        shpView.setInt32(shpPos, pIdx, true);
        shpPos += 4;
      }
      for (const ring of rec.rings) {
        for (const [x, y] of ring) {
          shpView.setFloat64(shpPos, x, true);
          shpView.setFloat64(shpPos + 8, y, true);
          shpPos += 16;
        }
      }
    });

    const dbfBytes = buildDbf(records.map((r) => r.props));
    const cleanBase = String(baseName || "layer").replace(/[^A-Za-z0-9_\-]/g, "_");
    return [
      { name: `${cleanBase}.shp`, bytes: new Uint8Array(shpBuf) },
      { name: `${cleanBase}.shx`, bytes: new Uint8Array(shxBuf) },
      { name: `${cleanBase}.dbf`, bytes: dbfBytes },
      { name: `${cleanBase}.prj`, bytes: encoder.encode(WGS84_PRJ) },
      { name: `${cleanBase}.cpg`, bytes: encoder.encode("UTF-8") },
    ];
  }

  function buildZipBytes(entries) {
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const entry of entries) {
      const nameBytes = encoder.encode(entry.name);
      const data = entry.bytes instanceof Uint8Array ? entry.bytes : new Uint8Array(entry.bytes);
      const crc = crc32(data);
      const size = data.length;

      const localHdr = new ArrayBuffer(30 + nameBytes.length);
      const lv = new DataView(localHdr);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true); // UTF-8 filenames
      lv.setUint16(8, 0, true); // STORE
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0x5421, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      new Uint8Array(localHdr, 30).set(nameBytes);

      localParts.push(new Uint8Array(localHdr), data);

      const cenHdr = new ArrayBuffer(46 + nameBytes.length);
      const cv = new DataView(cenHdr);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0x5421, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      new Uint8Array(cenHdr, 46).set(nameBytes);
      centralParts.push(new Uint8Array(cenHdr));

      offset += localHdr.byteLength + size;
    }

    const centralOffset = offset;
    const centralSize = centralParts.reduce((a, b) => a + b.length, 0);
    const eocd = new ArrayBuffer(22);
    const ev = new DataView(eocd);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, centralOffset, true);
    ev.setUint16(20, 0, true);

    const totalLen = centralOffset + centralSize + 22;
    const out = new Uint8Array(totalLen);
    let pos = 0;
    for (const p of localParts) {
      out.set(p, pos);
      pos += p.length;
    }
    for (const p of centralParts) {
      out.set(p, pos);
      pos += p.length;
    }
    out.set(new Uint8Array(eocd), pos);
    return out;
  }

  function triggerDownload(bytes, filename, mime) {
    const blob = new Blob([bytes], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      a.remove();
    }, 1000);
  }

  function downloadShapefileZip(fc, baseName, readmeText) {
    const files = geojsonToShpFiles(fc, baseName);
    if (readmeText) {
      files.push({ name: "README_PROVENANCE.txt", bytes: encoder.encode(readmeText) });
    }
    const zipBytes = buildZipBytes(files);
    triggerDownload(zipBytes, `${baseName}.shp.zip`, "application/zip");
  }

  function downloadMultiLayerShpZip(layers, zipName, readmeText) {
    const allFiles = [];
    for (const { fc, baseName } of layers) {
      if (!fc || !fc.features || fc.features.length === 0) continue;
      allFiles.push(...geojsonToShpFiles(fc, baseName));
    }
    if (readmeText) {
      allFiles.push({ name: "README_PROVENANCE.txt", bytes: encoder.encode(readmeText) });
    }
    const zipBytes = buildZipBytes(allFiles);
    triggerDownload(zipBytes, `${zipName}.zip`, "application/zip");
  }

  function downloadGeoJson(fc, filename) {
    const txt = JSON.stringify(fc);
    triggerDownload(encoder.encode(txt), filename, "application/geo+json");
  }

  global.IODShapefile = {
    geojsonToShpFiles,
    buildZipBytes,
    downloadShapefileZip,
    downloadMultiLayerShpZip,
    downloadGeoJson,
  };
})(typeof window !== "undefined" ? window : globalThis);
