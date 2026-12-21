/* ============================================================================
 * EPUB 읽기 · 본문 변환 — 브라우저 + 테스트 양쪽에서 사용 (DOM 의존 없음)
 *  - JSZip(로컬 vendor/jszip.min.js) 으로 브라우저 안에서만 압축 해제
 *    (올린 파일은 어디로도 전송하지 않는다)
 *  - META-INF/container.xml → OPF 메타데이터(제목·저자·출판사·저작권) · manifest · spine
 *  - 목차: toc.ncx(navMap) / EPUB3 nav.xhtml(epub:type="toc") /
 *          둘 다 없으면 spine 순서대로 <title>·<h1>·<h2> 에서 제목 생성
 *  - HTML → 구조 보존 텍스트: h1~h4 → "### ", blockquote → "> ",
 *    ul/ol/li → "• "/"1. ", br → 줄바꿈, script/style 제거, 엔티티 복원
 *  - META-INF/encryption.xml 로 DRM/암호화 감지
 * ========================================================================== */
var EP = (function () {
  'use strict';

  function fail(code, message) {
    var e = new Error(message || code);
    e.code = code;
    return e;
  }

  /* ---------------------------------------------------------------- 엔티티 */
  var NAMED = {
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0',
    ensp: '\u2002', emsp: '\u2003', thinsp: '\u2009', shy: '\u00ad',
    mdash: '\u2014', ndash: '\u2013', hellip: '\u2026', middot: '\u00b7',
    lsquo: '\u2018', rsquo: '\u2019', sbquo: '\u201a',
    ldquo: '\u201c', rdquo: '\u201d', bdquo: '\u201e',
    laquo: '\u00ab', raquo: '\u00bb', bull: '\u2022', dagger: '\u2020',
    copy: '\u00a9', reg: '\u00ae', trade: '\u2122', times: '\u00d7',
    deg: '\u00b0', sect: '\u00a7', para: '\u00b6', permil: '\u2030',
    euro: '\u20ac', pound: '\u00a3', yen: '\u00a5', cent: '\u00a2',
    frac12: '\u00bd', frac14: '\u00bc', frac34: '\u00be',
    sup2: '\u00b2', sup3: '\u00b3', zwj: '\u200d', zwnj: '\u200c'
  };

  function fromCodePoint(n) {
    if (isNaN(n) || n < 0 || n > 0x10ffff) return '';
    if (n <= 0xffff) return String.fromCharCode(n);
    n -= 0x10000;
    return String.fromCharCode(0xd800 + (n >> 10), 0xdc00 + (n & 0x3ff));
  }

  function decodeEntities(s) {
    return String(s === null || s === undefined ? '' : s).replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]+);/g,
      function (m, ent) {
        if (ent.charAt(0) === '#') {
          var isHex = ent.charAt(1) === 'x' || ent.charAt(1) === 'X';
          var code = isHex ? parseInt(ent.slice(2), 16) : parseInt(ent.slice(1), 10);
          return fromCodePoint(code);
        }
        var key = ent.toLowerCase();
        return Object.prototype.hasOwnProperty.call(NAMED, key) ? NAMED[key] : m;
      });
  }

  /* 태그를 지우고 텍스트만 — 인라인 태그 사이에는 공백을 넣지 않는다 */
  function stripInline(s) {
    return decodeEntities(String(s || '').replace(/<[^>]*>/g, ''))
      .replace(/[\s\u00a0]+/g, ' ')
      .replace(/^\s+|\s+$/g, '');
  }

  /* ------------------------------------------------------------- XML 도우미 */
  function attrs(tag) {
    var out = {};
    var re = /([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    var m;
    while ((m = re.exec(tag))) {
      out[m[1]] = decodeEntities(m[2] !== undefined ? m[2] : m[3]);
    }
    return out;
  }

  function getAttr(o, name) {
    if (o[name] !== undefined) return o[name];
    var low = name.toLowerCase();
    for (var k in o) {
      if (Object.prototype.hasOwnProperty.call(o, k) && k.toLowerCase() === low) return o[k];
    }
    return '';
  }

  function findBlock(xml, name) {
    var re = new RegExp('<' + name + '\\b[^>]*>([\\s\\S]*?)<\\/' + name + '\\s*>', 'i');
    var m = re.exec(xml);
    return m ? m[1] : '';
  }

  function firstTagText(xml, names) {
    for (var i = 0; i < names.length; i++) {
      var re = new RegExp('<' + names[i] + '\\b[^>]*>([\\s\\S]*?)<\\/' + names[i] + '\\s*>', 'i');
      var m = re.exec(xml);
      if (m) {
        var t = stripInline(m[1]);
        if (t) return t;
      }
    }
    return '';
  }

  /* ------------------------------------------------------------- 경로 도우미 */
  function dirname(p) {
    var s = String(p || '');
    var i = s.lastIndexOf('/');
    return i < 0 ? '' : s.slice(0, i);
  }

  function basename(p) {
    var s = String(p || '');
    var i = s.lastIndexOf('/');
    return i < 0 ? s : s.slice(i + 1);
  }

  function joinPath(baseDir, href) {
    var h = String(href || '').replace(/\\/g, '/');
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(h)) return ''; /* http:, mailto: 등 외부 */
    var raw = h.charAt(0) === '/' ? h.slice(1) : (baseDir ? baseDir + '/' : '') + h;
    var segs = raw.split('/');
    var parts = [];
    for (var i = 0; i < segs.length; i++) {
      var s = segs[i];
      if (!s || s === '.') continue;
      if (s === '..') { if (parts.length) parts.pop(); continue; }
      parts.push(s);
    }
    return parts.join('/');
  }

  function safeDecode(s) {
    try { return decodeURIComponent(s); } catch (e) { return s; }
  }

  function splitHref(href) {
    var s = String(href || '');
    var i = s.indexOf('#');
    if (i < 0) return { path: s, anchor: '' };
    return { path: s.slice(0, i), anchor: safeDecode(s.slice(i + 1)) };
  }

  function escapeRe(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /* ------------------------------------------------------------ ZIP 읽기 */
  function zipGet(zip, path) {
    if (!zip || !path) return null;
    var f = zip.file(path);
    if (f) return f;
    var dec = safeDecode(path);
    if (dec !== path) { f = zip.file(dec); if (f) return f; }
    var want = dec.replace(/^\.\//, '').toLowerCase();
    var keys = Object.keys(zip.files);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var zf = zip.files[k];
      if (zf && !zf.dir && k.replace(/^\.\//, '').toLowerCase() === want) return zf;
    }
    return null;
  }

  function readText(zip, path) {
    var f = zipGet(zip, path);
    if (!f) return Promise.resolve(null);
    return f.async('string').then(function (s) {
      if (typeof s === 'string' && s.charCodeAt(0) === 0xfeff) s = s.slice(1);
      return s;
    });
  }

  /* -------------------------------------------------------- 암호화(DRM) 확인 */
  /* IDPF/Adobe 글꼴 난독화만 있으면 본문은 읽을 수 있으므로 통과,
     그 밖의 EncryptionMethod(aes 등)가 있으면 DRM으로 판단한다. */
  function isDrmEncrypted(encXml) {
    if (!encXml) return false;
    if (!/<(?:[A-Za-z_][\w.-]*:)?EncryptedData\b/i.test(encXml)) return false;
    var re = /<(?:[A-Za-z_][\w.-]*:)?EncryptionMethod\b[^>]*>/gi;
    var m, found = false;
    while ((m = re.exec(encXml))) {
      found = true;
      var alg = getAttr(attrs(m[0]), 'Algorithm');
      if (!/idpf\.org\/2008\/embedding|ns\.adobe\.com\/pdf\/enc/i.test(alg)) return true;
    }
    return !found;
  }

  /* ---------------------------------------------------------------- OPF */
  function parseOpf(xml, opfPath) {
    var opfDir = dirname(opfPath);
    var metaXml = findBlock(xml, 'metadata') || xml;

    function dcAll(name) {
      var out = [];
      var re = new RegExp('<(?:dc:)?' + name + '\\b[^>]*>([\\s\\S]*?)<\\/(?:dc:)?' + name + '\\s*>', 'gi');
      var m;
      while ((m = re.exec(metaXml))) {
        var t = stripInline(m[1]);
        if (t) out.push(t);
      }
      return out;
    }
    function dcOne(name) {
      var a = dcAll(name);
      return a.length ? a[0] : '';
    }

    var creators = dcAll('creator');
    var uniqueCreators = [];
    for (var ci = 0; ci < creators.length; ci++) {
      if (uniqueCreators.indexOf(creators[ci]) < 0) uniqueCreators.push(creators[ci]);
    }

    var ids = dcAll('identifier');
    var pickId = '';
    for (var ii = 0; ii < ids.length; ii++) {
      if (/isbn/i.test(ids[ii])) { pickId = ids[ii]; break; }
    }
    if (!pickId && ids.length) pickId = ids[0];

    var coverId = '';
    var cm = /<meta\b[^>]*name\s*=\s*["']cover["'][^>]*>/i.exec(metaXml);
    if (cm) coverId = getAttr(attrs(cm[0]), 'content');

    var metadata = {
      title: dcOne('title'),
      author: uniqueCreators.join(', '),
      publisher: dcOne('publisher'),
      rights: dcOne('rights'),
      language: dcOne('language'),
      date: dcOne('date'),
      identifier: pickId,
      description: dcOne('description'),
      subject: dcAll('subject').join(', '),
      coverId: coverId
    };

    var manifest = { items: [], byId: {}, byPath: {} };
    var manXml = findBlock(xml, 'manifest');
    var reItem = /<item\b[^>]*>/gi;
    var m;
    while ((m = reItem.exec(manXml))) {
      var a = attrs(m[0]);
      var id = getAttr(a, 'id');
      var href = getAttr(a, 'href');
      if (!id || !href) continue;
      var sp = splitHref(href);
      var path = joinPath(opfDir, sp.path);
      var it = {
        id: id,
        href: href,
        path: path,
        anchor: sp.anchor,
        mediaType: getAttr(a, 'media-type'),
        properties: getAttr(a, 'properties')
      };
      manifest.items.push(it);
      manifest.byId[id] = it;
      manifest.byPath[path] = it;
    }

    var spineTag = /<spine\b[^>]*>/i.exec(xml);
    var spineAttrs = spineTag ? attrs(spineTag[0]) : {};
    var spineXml = findBlock(xml, 'spine');
    var spine = { tocId: getAttr(spineAttrs, 'toc'), items: [] };
    var reRef = /<itemref\b[^>]*>/gi;
    while ((m = reRef.exec(spineXml))) {
      var ra = attrs(m[0]);
      var idref = getAttr(ra, 'idref');
      if (!idref) continue;
      spine.items.push({
        idref: idref,
        linear: getAttr(ra, 'linear') !== 'no',
        properties: getAttr(ra, 'properties')
      });
    }

    return { metadata: metadata, manifest: manifest, spine: spine };
  }

  /* ---------------------------------------------------------------- 목차 */
  function parseNcx(xml) {
    var map = findBlock(xml, 'navMap') || xml;
    var re = /<navPoint\b[^>]*>|<\/navPoint\s*>|<navLabel\b[^>]*>([\s\S]*?)<\/navLabel\s*>|<content\b[^>]*>/gi;
    var stack = [], out = [], m;
    while ((m = re.exec(map))) {
      var tok = m[0];
      if (/^<navPoint\b/i.test(tok)) {
        stack.push({ title: '', src: '' });
      } else if (/^<\/navPoint/i.test(tok)) {
        var p = stack.pop();
        if (p && p.src) out.push({ title: p.title, src: p.src, level: stack.length + 1 });
      } else if (/^<navLabel/i.test(tok)) {
        var lm = /<text\b[^>]*>([\s\S]*?)<\/text\s*>/i.exec(m[1] || '');
        if (lm && stack.length) stack[stack.length - 1].title = stripInline(lm[1]);
      } else {
        var a = attrs(tok);
        var src = getAttr(a, 'src');
        if (src && stack.length) stack[stack.length - 1].src = src;
      }
    }
    return out;
  }

  function parseNav(html) {
    var navRe = /<nav\b([^>]*)>([\s\S]*?)<\/nav\s*>/gi;
    var best = null, m;
    while ((m = navRe.exec(html))) {
      var a = attrs('<nav ' + m[1] + '>');
      var type = getAttr(a, 'epub:type') + ' ' + getAttr(a, 'type') + ' ' + getAttr(a, 'role');
      var cand = { body: m[2], type: type };
      if (!best) best = cand;
      if (/\btoc\b|doc-toc/i.test(type)) { best = cand; break; }
    }
    if (!best) return [];
    var s = best.body;
    var re = /<a\b[^>]*>[\s\S]*?<\/a\s*>|<span\b[^>]*>[\s\S]*?<\/span\s*>|<ol\b[^>]*>|<\/ol\s*>|<ul\b[^>]*>|<\/ul\s*>|<li\b[^>]*>|<\/li\s*>/gi;
    var stack = [], out = [], m2;
    function curEntry() {
      for (var k = stack.length - 1; k >= 0; k--) {
        if (stack[k].kind === 'li') return stack[k].entry;
      }
      return null;
    }
    while ((m2 = re.exec(s))) {
      var tok = m2[0];
      if (/^<ol\b/i.test(tok) || /^<ul\b/i.test(tok)) {
        stack.push({ kind: 'list' });
      } else if (/^<\/ol/i.test(tok) || /^<\/ul/i.test(tok)) {
        while (stack.length) { var lp = stack.pop(); if (lp.kind === 'list') break; }
      } else if (/^<li\b/i.test(tok)) {
        var lvl = 0;
        for (var q = 0; q < stack.length; q++) if (stack[q].kind === 'li') lvl++;
        var entry = { title: '', src: '', level: lvl + 1 };
        out.push(entry); /* 문서에 나온 차례대로(부모가 먼저) */
        stack.push({ kind: 'li', entry: entry });
      } else if (/^<\/li/i.test(tok)) {
        while (stack.length) { var top = stack.pop(); if (top.kind === 'li') break; }
      } else {
        var a = attrs(tok);
        var inner = tok.replace(/^<[^>]*>/, '').replace(/<\/[^>]*>$/, '');
        var text = stripInline(inner);
        var cur = curEntry();
        if (!cur) continue;
        if (/^<a\b/i.test(tok)) {
          var href = getAttr(a, 'href');
          if (href && !cur.src) { cur.src = href; cur.title = text || cur.title; }
          else if (!cur.title) cur.title = text;
        } else if (!cur.title) {
          cur.title = text;
        }
      }
    }
    return out.filter(function (e) { return !!e.src; });
  }

  function resolveTocEntries(rawEntries, baseDir) {
    var out = [];
    for (var i = 0; i < rawEntries.length; i++) {
      var e = rawEntries[i];
      if (!e || !e.src) continue;
      if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(e.src)) continue; /* 외부 링크 */
      var sp = splitHref(e.src);
      if (!sp.path) continue;
      var path = joinPath(baseDir, sp.path);
      if (!path) continue;
      out.push({
        title: (e.title || '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, ''),
        href: path,
        anchor: sp.anchor || '',
        level: e.level || 1
      });
    }
    return out;
  }

  /* ------------------------------------------------------------- 장 만들기 */
  function findAnchorIndex(html, anchor, fromIndex) {
    if (!anchor) return -1;
    var hay = fromIndex ? html.slice(fromIndex) : html;
    var re = new RegExp('<[A-Za-z][^>]*\\bid\\s*=\\s*(?:"' + escapeRe(anchor) + '"|\'' + escapeRe(anchor) + '\')[^>]*>', 'i');
    var m = re.exec(hay);
    if (m) return m.index + (fromIndex || 0);
    /* 엔티티로 적힌 id (예: id="caf&eacute;") */
    var dec = decodeEntities(anchor);
    if (dec !== anchor) {
      re = new RegExp('<[A-Za-z][^>]*\\bid\\s*=\\s*(?:"' + escapeRe(dec) + '"|\'' + escapeRe(dec) + '\')[^>]*>', 'i');
      m = re.exec(hay);
      if (m) return m.index + (fromIndex || 0);
    }
    /* name= 앵커 (구형 XHTML) */
    re = new RegExp('<(?:a|div|span|h[1-6])[^>]*\\bname\\s*=\\s*(?:"' + escapeRe(anchor) + '"|\'' + escapeRe(anchor) + '\')[^>]*>', 'i');
    m = re.exec(hay);
    if (m) return m.index + (fromIndex || 0);
    return -1;
  }

  function chaptersFromEntries(zip, entries) {
    var groups = [], byHref = {};
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      if (!e.href || !zipGet(zip, e.href)) continue;
      if (!byHref[e.href]) { byHref[e.href] = []; groups.push(e.href); }
      byHref[e.href].push(e);
    }
    var chain = Promise.resolve();
    var chapters = [];
    groups.forEach(function (href) {
      chain = chain.then(function () {
        var list = byHref[href];
        if (list.length === 1) {
          chapters.push({ title: list[0].title, href: href, anchor: list[0].anchor || '', level: list[0].level || 1 });
          return null;
        }
        return readText(zip, href).then(function (html) {
          html = html || '';
          var withAnchor = list.filter(function (ent) {
            return ent.anchor && findAnchorIndex(html, ent.anchor, 0) >= 0;
          });
          if (withAnchor.length) {
            var usedWhole = false;
            list.forEach(function (ent) {
              if (ent.anchor && findAnchorIndex(html, ent.anchor, 0) >= 0) {
                chapters.push({ title: ent.title, href: href, anchor: ent.anchor, level: ent.level || 1 });
              } else if (!ent.anchor && !usedWhole) {
                chapters.push({ title: ent.title, href: href, anchor: '', level: ent.level || 1 });
                usedWhole = true;
              }
            });
          } else {
            chapters.push({ title: list[0].title, href: href, anchor: '', level: list[0].level || 1 });
          }
        });
      });
    });
    return chain.then(function () { return chapters; });
  }

  function docTitle(html) {
    var m = /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(html);
    var t = m ? stripInline(m[1]) : '';
    if (/^(untitled|unknown|document|제목\s*없음|무제)(\b|$)/i.test(t)) t = '';
    if (!t) {
      var h = /<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1\s*>/i.exec(html);
      t = h ? stripInline(h[2]) : '';
    }
    if (t.length > 120) t = t.slice(0, 120);
    return t;
  }

  function chaptersFromSpine(zip, manifest, spine) {
    var items = [];
    for (var i = 0; i < spine.items.length; i++) {
      var ref = spine.items[i];
      var it = manifest.byId[ref.idref];
      if (!it) continue;
      if (!/\.(x?html?|xml)$/i.test(it.path) && !/html|xml/i.test(it.mediaType || '')) continue;
      if (/\bnav\b/.test(it.properties || '')) continue;
      if (/ncx/i.test(it.mediaType || '') || /\.ncx$/i.test(it.path)) continue;
      if (!ref.linear && spine.items.length > 1) continue;
      if (!zipGet(zip, it.path)) continue;
      items.push(it);
    }
    if (!items.length) {
      /* linear="no" 뿐이더라도 문서가 있으면 쓴다 */
      for (var j = 0; j < spine.items.length; j++) {
        var it2 = manifest.byId[spine.items[j].idref];
        if (it2 && /\.(x?html?)$/i.test(it2.path) && zipGet(zip, it2.path)) items.push(it2);
      }
    }
    var chain = Promise.resolve();
    var chapters = [];
    items.forEach(function (it) {
      chain = chain.then(function () {
        return readText(zip, it.path).then(function (html) {
          chapters.push({ title: docTitle(html || ''), href: it.path, anchor: '', level: 1 });
        });
      });
    });
    return chain.then(function () { return chapters; });
  }

  /* --------------------------------------------------- HTML → 구조 보존 텍스트 */
  var BR = '\uE000'; /* <br> 임시 표식 */

  function inlineClean(raw) {
    var t = decodeEntities(raw);
    t = t.replace(/&nbsp;|\u00a0/g, ' ');
    t = t.replace(/[\t\r\n ]+/g, ' ');
    t = t.replace(/ *\uE000 */g, '\uE000');
    t = t.replace(/^\s+|\s+$/g, '');
    t = t.replace(/\uE000+/g, '\n');
    return t;
  }

  function prefixQuote(text) {
    var lines = String(text).split('\n');
    var out = [];
    for (var i = 0; i < lines.length; i++) out.push(lines[i] ? '> ' + lines[i] : '>');
    return out.join('\n');
  }

  function normCmp(s) {
    return stripInline(s).replace(/\s+/g, '').toLowerCase();
  }

  /* html → 텍스트 ("### 소제목" 줄은 CE.parseBlocks 에서 소제목 블록이 된다)
     opts.title 이 있으면 맨 앞의 같은 제목 h1 은 중복이므로 건너뛴다. */
  function htmlToText(html, opts) {
    opts = opts || {};
    var s = String(html || '');
    s = s.replace(/<\?xml[\s\S]*?\?>/gi, ' ');
    s = s.replace(/<!DOCTYPE[\s\S]*?>/gi, ' ');
    s = s.replace(/<!--[\s\S]*?-->/g, '');
    var bodyM = /<body\b[^>]*>([\s\S]*?)<\/body\s*>/i.exec(s);
    if (bodyM) s = bodyM[1];
    s = s.replace(/<(script|style|noscript|svg|math|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ');
    s = s.replace(/<rt\b[^>]*>[\s\S]*?<\/rt\s*>/gi, '');
    s = s.replace(/<rp\b[^>]*>[\s\S]*?<\/rp\s*>/gi, '');

    var tokens = s.match(/<[^>]+>|[^<]+/g) || [];
    var blocks = [];
    var buf = '';
    var quoteDepth = 0;
    var heading = 0;
    var preDepth = 0;
    var skipDepth = 0;
    var listStack = []; /* { ordered, n, liEmitted } */
    var tableRow = null;
    var imgAlts = [];

    function cleanBuf() {
      var t = inlineClean(buf);
      buf = '';
      return t;
    }

    function emitBlock(kind, text) {
      if (!text) return;
      if (kind === 'h') {
        blocks.push({ type: 'h', text: text, level: heading || 1 });
        return;
      }
      if (kind === 'li') {
        var top = listStack.length ? listStack[listStack.length - 1] : null;
        var indent = '';
        for (var ii = 1; ii < listStack.length; ii++) indent += '  ';
        var marker = (top && top.ordered) ? ((top.n || 1) + '. ') : '\u2022 ';
        blocks.push({ type: 'p', text: indent + marker + text });
        return;
      }
      var body = quoteDepth > 0 ? prefixQuote(text) : text;
      blocks.push({ type: 'p', text: body });
    }

    function flushAny() {
      var t = cleanBuf();
      if (!t) return;
      if (heading) emitBlock('h', t);
      else if (listStack.length && !listStack[listStack.length - 1].liEmitted) {
        listStack[listStack.length - 1].liEmitted = true;
        emitBlock('li', t);
      } else emitBlock('p', t);
    }

    for (var ti = 0; ti < tokens.length; ti++) {
      var tok = tokens[ti];
      if (tok.charAt(0) !== '<') {
        if (skipDepth > 0) continue;
        var piece = tok.replace(/\r\n?/g, '\n');
        if (preDepth > 0) piece = piece.replace(/\n/g, BR);
        buf += piece;
        continue;
      }
      /* 주석/선언/CDATA 는 이미 대부분 걸러졌다 */
      if (/^<!/.test(tok) || /^<\?/.test(tok)) continue;
      var close = tok.charAt(1) === '/';
      var nameM = /^<\/?\s*([A-Za-z][A-Za-z0-9:-]*)/.exec(tok);
      if (!nameM) continue;
      var tag = nameM[1].toLowerCase();
      var selfClose = /\/\s*>$/.test(tok);

      if (tag === 'rt' || tag === 'rp') { skipDepth = Math.max(0, skipDepth + (close ? -1 : (selfClose ? 0 : 1))); continue; }
      if (skipDepth > 0) continue;

      if (tag === 'br') { buf += BR; continue; }
      if (tag === 'img') {
        var ia = attrs(tok);
        var alt = getAttr(ia, 'alt');
        if (alt) { var altClean = stripInline(alt); if (altClean) imgAlts.push(altClean); }
        continue;
      }
      if (tag === 'hr') { flushAny(); continue; }
      if (tag === 'wbr') continue;

      if (tag === 'script' || tag === 'style') continue; /* 내용은 위에서 이미 제거 */

      var hMatch = /^h([1-6])$/.exec(tag);
      if (hMatch) {
        if (!close) { flushAny(); heading = Math.min(4, parseInt(hMatch[1], 10)); }
        else { var ht = cleanBuf(); emitBlock('h', ht); heading = 0; }
        continue;
      }
      if (tag === 'blockquote') {
        if (!close) { flushAny(); quoteDepth++; }
        else { flushAny(); quoteDepth = Math.max(0, quoteDepth - 1); }
        continue;
      }
      if (tag === 'pre') {
        if (!close) { flushAny(); preDepth++; }
        else { flushAny(); preDepth = Math.max(0, preDepth - 1); }
        continue;
      }
      if (tag === 'ul' || tag === 'ol') {
        if (!close) {
          flushAny();
          listStack.push({ ordered: tag === 'ol', n: 0, liEmitted: false });
        } else {
          flushAny();
          listStack.pop();
        }
        continue;
      }
      if (tag === 'li') {
        if (!close) {
          flushAny();
          if (listStack.length) {
            var lt = listStack[listStack.length - 1];
            lt.n++;
            lt.liEmitted = false;
            /* 중첩 목록에서 돌아오면 바깥 li 는 이미 출력됨 */
            for (var lj = 0; lj < listStack.length - 1; lj++) listStack[lj].liEmitted = true;
          }
        } else {
          var lit = cleanBuf();
          if (lit && listStack.length && !listStack[listStack.length - 1].liEmitted) {
            listStack[listStack.length - 1].liEmitted = true;
            emitBlock('li', lit);
          } else if (lit) emitBlock('p', lit);
          for (var lk = 0; lk < listStack.length; lk++) listStack[lk].liEmitted = true;
        }
        continue;
      }
      if (tag === 'table') { flushAny(); continue; }
      if (tag === 'tr') {
        if (!close) { flushAny(); tableRow = []; }
        else {
          flushAny();
          if (tableRow && tableRow.length) {
            var rowText = tableRow.filter(function (c) { return c; }).join(' | ');
            if (rowText) emitBlock('p', rowText);
          }
          tableRow = null;
        }
        continue;
      }
      if (tag === 'td' || tag === 'th') {
        if (!close) flushAny();
        else {
          var cell = cleanBuf();
          if (tableRow) tableRow.push(cell);
          else if (cell) emitBlock('p', cell);
        }
        continue;
      }
      if (tag === 'p' || tag === 'div' || tag === 'section' || tag === 'article' ||
          tag === 'header' || tag === 'footer' || tag === 'aside' || tag === 'main' ||
          tag === 'figure' || tag === 'figcaption' || tag === 'dt' || tag === 'dd' ||
          tag === 'address' || tag === 'center') {
        flushAny();
        continue;
      }
      /* 인라인 태그(strong, em, span, a, sup, sub, code, ruby, b, i, u, small ...) */
      if (selfClose) continue;
    }
    flushAny();

    /* 블록 → 텍스트 */
    var out = [];
    var titleNorm = opts.title ? normCmp(opts.title) : '';
    var skippedTitle = false;
    for (var bi = 0; bi < blocks.length; bi++) {
      var b = blocks[bi];
      if (b.type === 'h') {
        if (!skippedTitle && titleNorm && !out.length && normCmp(b.text) === titleNorm) {
          skippedTitle = true;
          continue;
        }
        out.push('### ' + b.text);
      } else {
        out.push(b.text);
      }
    }
    if (!out.length && imgAlts.length) {
      /* 그림만 있는 쪽(앞표지·판권지)은 그림 설명(alt)을 본문으로 쓴다 */
      return imgAlts.join('\n\n');
    }
    return out.join('\n\n').replace(/\n{3,}/g, '\n\n').replace(/^\s+|\s+$/g, '');
  }

  /* 문서 잘라내기 (TOC 앵커가 같은 파일에 여러 개 있을 때) */
  function sliceDocument(html, anchor, nextAnchor) {
    var start = 0;
    if (anchor) {
      var idx = findAnchorIndex(html, anchor, 0);
      if (idx >= 0) start = idx;
    }
    var end = html.length;
    if (nextAnchor) {
      var idx2 = findAnchorIndex(html, nextAnchor, start + 1);
      if (idx2 > start) end = idx2;
    }
    return html.slice(start, end);
  }

  /* ------------------------------------------------------------------ 열기 */
  function buildBook(zip, opfPath, opfXml, hadEncryptionXml) {
    var parsed = parseOpf(opfXml, opfPath);
    var meta = parsed.metadata;
    var manifest = parsed.manifest;
    var spine = parsed.spine;

    /* NCX 경로 */
    var ncxPath = '';
    if (spine.tocId && manifest.byId[spine.tocId]) ncxPath = manifest.byId[spine.tocId].path;
    if (!ncxPath) {
      for (var ni = 0; ni < manifest.items.length; ni++) {
        var nit = manifest.items[ni];
        if (/dtbncx|ncx/i.test(nit.mediaType) || /\.ncx$/i.test(nit.path)) { ncxPath = nit.path; break; }
      }
    }
    if (!ncxPath) {
      var ncxGuess = zipGet(zip, joinPath(dirname(opfPath), 'toc.ncx'));
      if (ncxGuess) ncxPath = joinPath(dirname(opfPath), 'toc.ncx');
    }

    /* EPUB3 nav 경로 */
    var navPath = '';
    for (var vi = 0; vi < manifest.items.length; vi++) {
      var vit = manifest.items[vi];
      if (/\bnav\b/.test(vit.properties || '')) { navPath = vit.path; break; }
    }
    if (!navPath) {
      for (var vj = 0; vj < manifest.items.length; vj++) {
        var vjItem = manifest.items[vj];
        if (/(^|\/)(nav|toc)\.x?html?$/i.test(vjItem.path) && /html/i.test(vjItem.mediaType || '')) {
          navPath = vjItem.path; break;
        }
      }
    }

    function tryNav() {
      if (!navPath) return Promise.resolve(null);
      return readText(zip, navPath).then(function (html) {
        if (!html) return null;
        var raw = parseNav(html);
        var entries = resolveTocEntries(raw, dirname(navPath));
        if (!entries.length) return null;
        return chaptersFromEntries(zip, entries).then(function (chs) {
          return chs.length ? { source: 'nav', chapters: chs } : null;
        });
      }).catch(function () { return null; });
    }
    function tryNcx() {
      if (!ncxPath) return Promise.resolve(null);
      return readText(zip, ncxPath).then(function (xml) {
        if (!xml) return null;
        var raw = parseNcx(xml);
        var entries = resolveTocEntries(raw, dirname(ncxPath));
        if (!entries.length) return null;
        return chaptersFromEntries(zip, entries).then(function (chs) {
          return chs.length ? { source: 'ncx', chapters: chs } : null;
        });
      }).catch(function () { return null; });
    }

    /* EPUB3 nav 가 있으면 먼저, 없거나 비면 NCX */
    return tryNav().then(function (res) {
      if (res) return res;
      return tryNcx();
    }).then(function (res) {
      if (res) return res;
      return chaptersFromSpine(zip, manifest, spine).then(function (chs) {
        if (!chs.length) throw fail('EMPTY', 'No readable chapters found');
        return { source: 'spine', chapters: chs };
      });
    }).then(function (res) {
      var chapters = res.chapters;
      /* 다음 장의 앵커(같은 파일 안에서 조각내기용) */
      var nextAnchors = [];
      for (var i = 0; i < chapters.length; i++) {
        nextAnchors[i] = '';
        for (var j = i + 1; j < chapters.length; j++) {
          if (chapters[j].href === chapters[i].href) {
            if (chapters[j].anchor) nextAnchors[i] = chapters[j].anchor;
            break;
          }
        }
      }

      var docCache = {};
      function readDoc(href) {
        if (Object.prototype.hasOwnProperty.call(docCache, href)) return Promise.resolve(docCache[href]);
        return readText(zip, href).then(function (s) {
          docCache[href] = s || '';
          return docCache[href];
        });
      }

      var book = {
        meta: meta,
        chapters: chapters,
        tocSource: res.source,
        fontsObfuscated: !!hadEncryptionXml,
        fileCount: Object.keys(zip.files).length,
        readHtml: function (i) {
          var ch = chapters[i];
          if (!ch) return Promise.resolve('');
          return readDoc(ch.href).then(function (html) {
            return sliceDocument(html, ch.anchor || '', nextAnchors[i] || '');
          });
        },
        readText: function (i) {
          var ch = chapters[i];
          if (!ch) return Promise.resolve('');
          return book.readHtml(i).then(function (html) {
            return htmlToText(html, { title: ch.title });
          });
        }
      };
      return book;
    });
  }

  function isZipLike(x) {
    if (!x || typeof x.file !== 'function' || !x.files) return false;
    if (typeof ArrayBuffer !== 'undefined') {
      if (x instanceof ArrayBuffer) return false;
      if (ArrayBuffer.isView && ArrayBuffer.isView(x)) return false;
    }
    return true;
  }

  /* input: Uint8Array | ArrayBuffer | JSZip 인스턴스(또는 같은 모양의 zip 어댑터) */
  function open(input, opts) {
    opts = opts || {};
    if (isZipLike(input)) {
      return readBookFromZip(input, opts);
    }
    if (typeof JSZip === 'undefined') {
      return Promise.reject(fail('NO_ENGINE', 'JSZip is not loaded'));
    }
    return JSZip.loadAsync(input).then(function (zip) {
      return readBookFromZip(zip, opts);
    });
  }

  function readBookFromZip(zip, opts) {
    return readText(zip, 'META-INF/container.xml').then(function (container) {
      if (!container) throw fail('NOT_EPUB', 'META-INF/container.xml not found');
      var rootM = /<rootfile\b[^>]*>/i.exec(container);
      if (!rootM) throw fail('NOT_EPUB', 'rootfile not found');
      var rootAttrs = attrs(rootM[0]);
      var opfPath = getAttr(rootAttrs, 'full-path');
      if (!opfPath) throw fail('NOT_EPUB', 'OPF path missing');
      opfPath = safeDecode(opfPath).replace(/^\.\//, '');

      return readText(zip, 'META-INF/encryption.xml').then(function (enc) {
        if (isDrmEncrypted(enc)) throw fail('DRM', 'This EPUB is encrypted');
        return readText(zip, opfPath).then(function (opfXml) {
          if (!opfXml) throw fail('NOT_EPUB', 'OPF not found: ' + opfPath);
          return buildBook(zip, opfPath, opfXml, !!enc);
        });
      });
    });
  }

  /* ------------------------------------------------------------------ 공개 */
  return {
    open: open,
    htmlToText: htmlToText,
    decodeEntities: decodeEntities,
    parseOpf: parseOpf,
    parseNcx: parseNcx,
    parseNav: parseNav,
    isDrmEncrypted: isDrmEncrypted,
    sliceDocument: sliceDocument,
    joinPath: joinPath,
    dirname: dirname,
    basename: basename,
    docTitle: docTitle
  };
})();
