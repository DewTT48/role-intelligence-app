/* docx-text.js – the text of a Word (.docx) file, read in the browser (JD import, docs/DESIGN-jd-import.md).
 * The file never leaves the computer: only the text is sent. No outside library: a .docx is a zip file, read here with
 * the browser's own DecompressionStream ('deflate-raw').
 *   docxText.read(file) → Promise<string>   errors: e.code = 'NOT_DOCX' | 'UNSUPPORTED' | 'BAD_FILE'
 * Order: page headers first (job title, department and supervisor are often there), then the body.
 * Tables keep their shape: one line per row, cells joined by " | ", paragraphs inside a cell joined by "; ".
 * Text boxes are written twice in Word (mc:Choice + mc:Fallback); the fallback copy is dropped.
 */
(function () {
  var W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

  function err(code, message) { var e = new Error(message); e.code = code; return e; }

  function supported() { return typeof DecompressionStream === 'function' && typeof DOMParser === 'function'; }

  /** The files in a zip: {name: {method, size, offset}} from the central directory. */
  function entries(buf) {
    var dv = new DataView(buf);
    var end = -1;
    for (var i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { end = i; break; }
    }
    if (end < 0) throw err('NOT_DOCX', 'ไฟล์นี้ไม่ใช่ไฟล์ Word (.docx)');
    var count = dv.getUint16(end + 10, true);
    var p = dv.getUint32(end + 16, true);
    var out = {};
    var dec = new TextDecoder('utf-8');
    for (var n = 0; n < count; n++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw err('BAD_FILE', 'อ่านไฟล์นี้ไม่ได้ ลองบันทึกเป็น .docx ใหม่');
      var method = dv.getUint16(p + 10, true);
      var size = dv.getUint32(p + 20, true);
      var nameLen = dv.getUint16(p + 28, true), extraLen = dv.getUint16(p + 30, true), commentLen = dv.getUint16(p + 32, true);
      var local = dv.getUint32(p + 42, true);
      var name = dec.decode(new Uint8Array(buf, p + 46, nameLen));
      var full = dv.getUint32(p + 24, true);   // size once unpacked
      out[name] = { method: method, size: size, full: full, offset: local };
      p += 46 + nameLen + extraLen + commentLen;
    }
    return out;
  }

  /** One file of the zip as text. */
  function fileText(buf, e) {
    var dv = new DataView(buf);
    if (dv.getUint32(e.offset, true) !== 0x04034b50) return Promise.reject(err('BAD_FILE', 'อ่านไฟล์นี้ไม่ได้ ลองบันทึกเป็น .docx ใหม่'));
    var start = e.offset + 30 + dv.getUint16(e.offset + 26, true) + dv.getUint16(e.offset + 28, true);
    var data = new Uint8Array(buf, start, e.size);
    if (e.method === 0) return Promise.resolve(new TextDecoder('utf-8').decode(data));
    if (e.method !== 8) return Promise.reject(err('BAD_FILE', 'อ่านไฟล์นี้ไม่ได้ ลองบันทึกเป็น .docx ใหม่'));
    var stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(stream).text();
  }

  function text_(el) {
    var ts = el.getElementsByTagNameNS(W, 't'), s = '';
    for (var i = 0; i < ts.length; i++) s += ts[i].textContent;
    return s.replace(/\s+/g, ' ').trim();
  }
  function children_(el, local) {
    var out = [];
    for (var c = el.firstElementChild; c; c = c.nextElementSibling) if (c.namespaceURI === W && c.localName === local) out.push(c);
    return out;
  }
  /** Lines of one part (header or body), tables as rows. */
  function lines_(xml) {
    xml = xml.replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, '');
    var doc = new DOMParser().parseFromString(xml, 'application/xml');
    var out = [];
    (function walk(el) {
      for (var c = el.firstElementChild; c; c = c.nextElementSibling) {
        if (c.namespaceURI === W && c.localName === 'tbl') {
          children_(c, 'tr').forEach(function (tr) {
            var cells = children_(tr, 'tc').map(function (tc) {
              var ps = tc.getElementsByTagNameNS(W, 'p'), parts = [];
              for (var i = 0; i < ps.length; i++) { var t = text_(ps[i]); if (t) parts.push(t); }
              return parts.join('; ');
            }).filter(Boolean);
            if (cells.length) out.push(cells.join(' | '));
          });
        } else if (c.namespaceURI === W && c.localName === 'p') {
          var t = text_(c);
          if (t) out.push(t);
        } else walk(c);
      }
    })(doc.documentElement);
    return out;
  }

  function read(file) {
    if (!supported()) return Promise.reject(err('UNSUPPORTED', 'เบราว์เซอร์นี้อ่านไฟล์ Word ไม่ได้ เปิดไฟล์ คัดลอกข้อความ แล้ววางในช่อง "วางข้อความ" แทน'));
    if (!/\.docx$/i.test(file.name || '')) return Promise.reject(err('NOT_DOCX', /\.doc$/i.test(file.name || '')
      ? 'ไฟล์ .doc แบบเก่าอ่านไม่ได้ เปิดใน Word แล้วบันทึกเป็น .docx หรือคัดลอกข้อความมาวาง'
      : 'รับเฉพาะไฟล์ Word (.docx)'));
    return file.arrayBuffer().then(function (buf) {
      var list = entries(buf);
      var names = Object.keys(list).filter(function (n) { return /^word\/header\d*\.xml$/.test(n); }).sort();
      if (!list['word/document.xml']) throw err('NOT_DOCX', 'ไฟล์นี้ไม่ใช่ไฟล์ Word (.docx)');
      names.push('word/document.xml');
      // a real JD is a few hundred KB of XML; refuse files that would unpack to tens of MB (a "zip bomb" could hang the tab)
      var total = names.reduce(function (n, x) { return n + list[x].full; }, 0);
      if (total > 40 * 1024 * 1024) throw err('BAD_FILE', 'ไฟล์นี้ใหญ่ผิดปกติเมื่อแตกไฟล์ ลองบันทึกเป็น .docx ใหม่ หรือคัดลอกข้อความมาวาง');
      return Promise.all(names.map(function (n) { return fileText(buf, list[n]); })).then(function (xmls) {
        if (xmls.some(function (x) { return x.length > 60 * 1024 * 1024; })) throw err('BAD_FILE', 'ไฟล์นี้ใหญ่ผิดปกติ คัดลอกข้อความมาวางแทน');
        return { xmls: xmls, headers: names.length - 1 };
      });
    }).then(function (r) {
      // headers repeat per section: keep each header line once, and drop body lines that only repeat a header line
      var seen = Object.create(null), out = [];
      r.xmls.forEach(function (x, i) {
        var isHeader = i < r.headers;
        lines_(x).forEach(function (l) {
          if (seen[l] && l.length > 3) return;
          if (isHeader) seen[l] = true;
          out.push(l);
        });
      });
      return out.join('\n');
    }).catch(function (e) {
      throw e && e.code ? e : err('BAD_FILE', 'อ่านไฟล์นี้ไม่ได้ ลองบันทึกเป็น .docx ใหม่ หรือคัดลอกข้อความมาวาง');
    });
  }

  window.docxText = { read: read, supported: supported };
})();
