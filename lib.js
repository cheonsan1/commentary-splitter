/* ============================================================================
 * 성경 주석 범위 추출 — 공용 로직 (브라우저 + 테스트 양쪽에서 사용)
 *  - UTF-8 / CRC32 / ZIP(무압축) 작성
 *  - 본문 → 문단 블록 변환
 *  - Markdown / Word(.docx) / Word 호환 HTML(.doc) 생성
 *  - PDF 목차(outline)에서 책·장 인덱스 만들기
 *  - pdf.js 텍스트 아이템 → 문단
 * 의존성 없음(ES5 문법). 브라우저에서는 window.CE, 테스트에서는 전역 CE.
 * ========================================================================== */
var CE = (function () {
  'use strict';

  /* ------------------------------------------------------------------ 성경 */
  var BIBLE = [
    ['genesis', '창세기', 'Genesis', '창', 50, 'ot'],
    ['exodus', '출애굽기', 'Exodus', '출', 40, 'ot'],
    ['leviticus', '레위기', 'Leviticus', '레', 27, 'ot'],
    ['numbers', '민수기', 'Numbers', '민', 36, 'ot'],
    ['deuteronomy', '신명기', 'Deuteronomy', '신', 34, 'ot'],
    ['joshua', '여호수아', 'Joshua', '수', 24, 'ot'],
    ['judges', '사사기', 'Judges', '삿', 21, 'ot'],
    ['ruth', '룻기', 'Ruth', '룻', 4, 'ot'],
    ['1samuel', '사무엘상', '1 Samuel', '삼상', 31, 'ot'],
    ['2samuel', '사무엘하', '2 Samuel', '삼하', 24, 'ot'],
    ['1kings', '열왕기상', '1 Kings', '왕상', 22, 'ot'],
    ['2kings', '열왕기하', '2 Kings', '왕하', 25, 'ot'],
    ['1chronicles', '역대상', '1 Chronicles', '대상', 29, 'ot'],
    ['2chronicles', '역대하', '2 Chronicles', '대하', 36, 'ot'],
    ['ezra', '에스라', 'Ezra', '스', 10, 'ot'],
    ['nehemiah', '느헤미야', 'Nehemiah', '느', 13, 'ot'],
    ['esther', '에스더', 'Esther', '에', 10, 'ot'],
    ['job', '욥기', 'Job', '욥', 42, 'ot'],
    ['psalms', '시편', 'Psalms', '시', 150, 'ot'],
    ['proverbs', '잠언', 'Proverbs', '잠', 31, 'ot'],
    ['ecclesiastes', '전도서', 'Ecclesiastes', '전', 12, 'ot'],
    ['song', '아가', 'Song of Solomon', '아', 8, 'ot'],
    ['isaiah', '이사야', 'Isaiah', '사', 66, 'ot'],
    ['jeremiah', '예레미야', 'Jeremiah', '렘', 52, 'ot'],
    ['lamentations', '예레미야애가', 'Lamentations', '애', 5, 'ot'],
    ['ezekiel', '에스겔', 'Ezekiel', '겔', 48, 'ot'],
    ['daniel', '다니엘', 'Daniel', '단', 12, 'ot'],
    ['hosea', '호세아', 'Hosea', '호', 14, 'ot'],
    ['joel', '요엘', 'Joel', '욜', 3, 'ot'],
    ['amos', '아모스', 'Amos', '암', 9, 'ot'],
    ['obadiah', '오바댜', 'Obadiah', '옵', 1, 'ot'],
    ['jonah', '요나', 'Jonah', '욘', 4, 'ot'],
    ['micah', '미가', 'Micah', '미', 7, 'ot'],
    ['nahum', '나훔', 'Nahum', '나', 3, 'ot'],
    ['habakkuk', '하박국', 'Habakkuk', '합', 3, 'ot'],
    ['zephaniah', '스바냐', 'Zephaniah', '습', 3, 'ot'],
    ['haggai', '학개', 'Haggai', '학', 2, 'ot'],
    ['zechariah', '스가랴', 'Zechariah', '슥', 14, 'ot'],
    ['malachi', '말라기', 'Malachi', '말', 4, 'ot'],
    ['matthew', '마태복음', 'Matthew', '마', 28, 'nt'],
    ['mark', '마가복음', 'Mark', '막', 16, 'nt'],
    ['luke', '누가복음', 'Luke', '눅', 24, 'nt'],
    ['john', '요한복음', 'John', '요', 21, 'nt'],
    ['acts', '사도행전', 'Acts', '행', 28, 'nt'],
    ['romans', '로마서', 'Romans', '롬', 16, 'nt'],
    ['1corinthians', '고린도전서', '1 Corinthians', '고전', 16, 'nt'],
    ['2corinthians', '고린도후서', '2 Corinthians', '고후', 13, 'nt'],
    ['galatians', '갈라디아서', 'Galatians', '갈', 6, 'nt'],
    ['ephesians', '에베소서', 'Ephesians', '엡', 6, 'nt'],
    ['philippians', '빌립보서', 'Philippians', '빌', 4, 'nt'],
    ['colossians', '골로새서', 'Colossians', '골', 4, 'nt'],
    ['1thessalonians', '데살로니가전서', '1 Thessalonians', '살전', 5, 'nt'],
    ['2thessalonians', '데살로니가후서', '2 Thessalonians', '살후', 3, 'nt'],
    ['1timothy', '디모데전서', '1 Timothy', '딤전', 6, 'nt'],
    ['2timothy', '디모데후서', '2 Timothy', '딤후', 4, 'nt'],
    ['titus', '디도서', 'Titus', '딛', 3, 'nt'],
    ['philemon', '빌레몬서', 'Philemon', '몬', 1, 'nt'],
    ['hebrews', '히브리서', 'Hebrews', '히', 13, 'nt'],
    ['james', '야고보서', 'James', '약', 5, 'nt'],
    ['1peter', '베드로전서', '1 Peter', '벧전', 5, 'nt'],
    ['2peter', '베드로후서', '2 Peter', '벧후', 3, 'nt'],
    ['1john', '요한일서', '1 John', '요일', 5, 'nt'],
    ['2john', '요한이서', '2 John', '요이', 1, 'nt'],
    ['3john', '요한삼서', '3 John', '요삼', 1, 'nt'],
    ['jude', '유다서', 'Jude', '유', 1, 'nt'],
    ['revelation', '요한계시록', 'Revelation', '계', 22, 'nt']
  ];

  var BOOK_BY_ID = {}, ORDER = {}, CHAPTERS = {};
  for (var bi = 0; bi < BIBLE.length; bi++) {
    BOOK_BY_ID[BIBLE[bi][0]] = BIBLE[bi];
    ORDER[BIBLE[bi][0]] = bi;
    CHAPTERS[BIBLE[bi][0]] = BIBLE[bi][4];
  }

  /* 책 이름 별칭(대소문자 무시) */
  var ALIAS = [
    ['genesis', ['genesis', 'gen', 'the first book of moses']],
    ['exodus', ['exodus', 'exo', 'ex']],
    ['leviticus', ['leviticus', 'lev']],
    ['numbers', ['numbers', 'num', 'nu']],
    ['deuteronomy', ['deuteronomy', 'deut', 'deu']],
    ['joshua', ['joshua', 'josh', 'jos']],
    ['judges', ['judges', 'judg', 'jdg']],
    ['ruth', ['ruth', 'rut']],
    ['1samuel', ['1 samuel', 'first samuel', 'i samuel', '1samuel', '1 sa', '1sam']],
    ['2samuel', ['2 samuel', 'second samuel', 'ii samuel', '2samuel', '2 sa', '2sam']],
    ['1kings', ['1 kings', 'first kings', 'i kings', '1kings', '1 kgs', '1ki']],
    ['2kings', ['2 kings', 'second kings', 'ii kings', '2kings', '2 kgs', '2ki']],
    ['1chronicles', ['1 chronicles', 'first chronicles', 'i chronicles', '1chronicles', '1 chr', '1ch']],
    ['2chronicles', ['2 chronicles', 'second chronicles', 'ii chronicles', '2chronicles', '2 chr', '2ch']],
    ['ezra', ['ezra', 'ezr']],
    ['nehemiah', ['nehemiah', 'neh']],
    ['esther', ['esther', 'esth', 'est']],
    ['job', ['job']],
    ['psalms', ['psalms', 'psalm', 'psa', 'ps']],
    ['proverbs', ['proverbs', 'prov', 'pro']],
    ['ecclesiastes', ['ecclesiastes', 'eccles', 'eccl', 'ecc']],
    ['song', ['song of solomon', 'song of songs', 'canticles', 'song', 'sng']],
    ['isaiah', ['isaiah', 'isa']],
    ['jeremiah', ['jeremiah', 'jer']],
    ['lamentations', ['lamentations', 'lam']],
    ['ezekiel', ['ezekiel', 'ezek', 'eze']],
    ['daniel', ['daniel', 'dan']],
    ['hosea', ['hosea', 'hos']],
    ['joel', ['joel', 'jol']],
    ['amos', ['amos', 'amo']],
    ['obadiah', ['obadiah', 'obad', 'oba']],
    ['jonah', ['jonah', 'jon']],
    ['micah', ['micah', 'mic', 'mi']],
    ['nahum', ['nahum', 'nah']],
    ['habakkuk', ['habakkuk', 'hab']],
    ['zephaniah', ['zephaniah', 'zeph', 'zep']],
    ['haggai', ['haggai', 'hag']],
    ['zechariah', ['zechariah', 'zech', 'zec', 'zecharias']],
    ['malachi', ['malachi', 'mal']],
    ['matthew', ['matthew', 'matt', 'mat']],
    ['mark', ['mark', 'marcus', 'mrk']],
    ['luke', ['luke', 'luk']],
    ['john', ['john', 'jhn', 'the gospel of john']],
    ['acts', ['acts', 'the acts of the apostles', 'act']],
    ['romans', ['romans', 'rom']],
    ['1corinthians', ['1 corinthians', 'first corinthians', 'i corinthians', '1cor', '1co']],
    ['2corinthians', ['2 corinthians', 'second corinthians', 'ii corinthians', '2cor', '2co']],
    ['galatians', ['galatians', 'gal']],
    ['ephesians', ['ephesians', 'eph']],
    ['philippians', ['philippians', 'phil', 'php']],
    ['colossians', ['colossians', 'col']],
    ['1thessalonians', ['1 thessalonians', 'first thessalonians', 'i thessalonians', '1thess', '1th']],
    ['2thessalonians', ['2 thessalonians', 'second thessalonians', 'ii thessalonians', '2thess', '2th']],
    ['1timothy', ['1 timothy', 'first timothy', 'i timothy', '1tim', '1ti']],
    ['2timothy', ['2 timothy', 'second timothy', 'ii timothy', '2tim', '2ti']],
    ['titus', ['titus', 'tit']],
    ['philemon', ['philemon', 'philem', 'phm']],
    ['hebrews', ['hebrews', 'heb']],
    ['james', ['james', 'jas']],
    ['1peter', ['1 peter', 'first peter', 'i peter', '1 pet', '1pe']],
    ['2peter', ['2 peter', 'second peter', 'ii peter', '2 pet', '2pe']],
    ['1john', ['1 john', 'first john', 'i john', 'first epistle of john', '1 jn', '1jn']],
    ['2john', ['2 john', 'second john', 'ii john', 'second epistle of john', '2 jn', '2jn']],
    ['3john', ['3 john', 'third john', 'iii john', 'third epistle of john', '3 jn', '3jn']],
    ['jude', ['jude', 'jud']],
    ['revelation', ['revelation', 'rev', 'apocalypse', 'the revelation of john']]
  ];
  var ALIAS_MAP = {};
  for (var ai = 0; ai < ALIAS.length; ai++) {
    for (var aj = 0; aj < ALIAS[ai][1].length; aj++) ALIAS_MAP[ALIAS[ai][1][aj]] = ALIAS[ai][0];
  }
  /* 한글 책 이름 */
  var KO_MAP = {};
  for (var ki = 0; ki < BIBLE.length; ki++) {
    KO_MAP[BIBLE[ki][1]] = BIBLE[ki][0];
    KO_MAP[BIBLE[ki][3]] = BIBLE[ki][0];
  }
  KO_MAP['시편'] = 'psalms';
  KO_MAP['아가서'] = 'song';
  KO_MAP['요한계시록'] = 'revelation';
  KO_MAP['계시록'] = 'revelation';

  /* ------------------------------------------------ 영문 표기(영어 모드) */
  /* 한글 책 이름·약자 → 영문 책 이름. 영어 모드 추출물에 한글이 남지 않게 치환한다. */
  var KO_TO_EN = {};
  for (var ke = 0; ke < BIBLE.length; ke++) {
    KO_TO_EN[BIBLE[ke][1]] = BIBLE[ke][2];
    KO_TO_EN[BIBLE[ke][3]] = BIBLE[ke][2];
  }
  KO_TO_EN['시편'] = 'Psalms';
  KO_TO_EN['아가서'] = 'Song of Solomon';
  KO_TO_EN['요한계시록'] = 'Revelation';
  KO_TO_EN['계시록'] = 'Revelation';
  var KO_KEYS = Object.keys(KO_TO_EN).sort(function (a, b) { return b.length - a.length; });

  function hasKorean(s) { return /[가-힣]/.test(String(s === null || s === undefined ? '' : s)); }

  /* 한글 책 이름을 영문 책 이름으로 (+ "3장" → "Ch. 3", "서론" → "Introduction")
     짧은 약자(1~2음절, 예: '마' = 마태복음, '고전' = 고린도전서)는 낱말 안에서 바꾸지 않는다.
     (예: "감마"의 '마', "고전적인"의 '고전'을 책 이름으로 오인하지 않게) */
  function toEnglish(s) {
    if (s === null || s === undefined) return s;
    var t = String(s);
    if (!hasKorean(t)) return t;
    for (var i = 0; i < KO_KEYS.length; i++) {
      var ko = KO_KEYS[i];
      if (t.indexOf(ko) < 0) continue;
      var en = KO_TO_EN[ko];
      if (ko.length <= 2) {
        var out = '', idx = 0;
        while (idx < t.length) {
          var at = t.indexOf(ko, idx);
          if (at < 0) { out += t.slice(idx); break; }
          var before = at > 0 ? t.charAt(at - 1) : '';
          var after = t.charAt(at + ko.length);
          var okBefore = !before || !/[가-힣]/.test(before);
          var okAfter = !after || !/[가-힣]/.test(after);
          if (okBefore && okAfter) {
            out += t.slice(idx, at) + en;
            idx = at + ko.length;
          } else {
            out += t.slice(idx, at + ko.length);
            idx = at + ko.length;
          }
        }
        t = out;
      } else {
        t = t.split(ko).join(en);
      }
    }
    t = t.replace(/제?\s*([0-9]+)\s*장/g, 'Ch. $1');
    t = t.split('서론').join('Introduction');
    return t;
  }

  /* -------------------------------------------------------- 언어 문자열 */
  var STR = {
    ko: {
      author: '저자', publisher: '출판', edition: '판본', firstPublished: '초판',
      publicationHistory: '간행', printBasis: '저본', electronicEdition: '전자본',
      sourceUrl: '원문', copyright: '저작권', terms: '이용 조건', scope: '인용 범위',
      downloaded: '내려받은 날', commentary: '주석', range: '범위', source: '출처',
      frontHeading: '원본 표지·저작권 (PDF 앞부분',
      intro: '서론', chapter: '장'
    },
    en: {
      author: 'Author', publisher: 'Publisher', edition: 'Edition',
      firstPublished: 'First published', publicationHistory: 'Publication history',
      printBasis: 'Print basis', electronicEdition: 'Electronic Edition',
      sourceUrl: 'Source', copyright: 'Copyright', terms: 'Terms of Use',
      scope: 'Extracted Scope', downloaded: 'Downloaded', commentary: 'Commentary',
      range: 'Scope', source: 'Source',
      frontHeading: 'Original title & copyright pages (PDF front matter',
      intro: 'Introduction', chapter: 'Chapter'
    }
  };

  function langOf(meta) { return (meta && meta.lang === 'en') ? 'en' : 'ko'; }
  function strings(lang) { return STR[lang === 'en' ? 'en' : 'ko']; }

  /* 영어 모드에서 쓰는 내장 주석 3종의 영문 이름·소개·표지 서지 */
  var COMMENTARY_EN = {
    calvin: {
      name: "Calvin's Commentaries",
      full: "Calvin's Commentaries (complete, Calvin Translation Society edition)",
      note: 'Extracted from the complete 45-volume set. Exodus–Deuteronomy are taken from the Harmony of the Law, and Matthew–Luke from the Harmony of the Gospels.',
      source: '01.Calvins Commentaries - Complete (John Calvin) allvols.pdf · 16,461 pages',
      short: 'Calvin',
      cover: {
        title: "Calvin's Commentaries",
        subtitle: 'Complete — from the Calvin Translation Society edition',
        author: 'John Calvin (1509–1564)',
        publisher: 'Grand Rapids, MI: Christian Classics Ethereal Library',
        edition: 'Calvin Translation Society English edition',
        source: 'Christian Classics Ethereal Library (ccel.org) · 45 volumes, 16,461 pages',
        url: 'https://www.ccel.org/ccel/calvin',
        rights: 'Copyright Christian Classics Ethereal Library',
        terms: 'This PDF file is copyrighted by the Christian Classics Ethereal Library. It may be freely copied for non-commercial purposes as long as it is not modified. All other rights are reserved. Written permission is required for commercial use.',
        note: 'The text is the English of the CCEL electronic edition (calcom01–45), unchanged. The original is Calvin’s Latin commentary as translated by the Calvin Translation Society.'
      }
    },
    kd: {
      name: 'Keil & Delitzsch Commentary on the Old Testament',
      full: 'Keil & Delitzsch Commentary on the Old Testament',
      note: 'All 39 books of the Old Testament. Each book’s Introduction is included as “Introduction”.',
      source: '02.Commentary-on-the-Old-Testament (Keil & Delitzsch).pdf · 11,702 pages',
      short: 'Keil-Delitzsch',
      cover: {
        title: 'Commentary on the Old Testament',
        subtitle: 'All 39 books of the Old Testament',
        author: 'C. F. Keil and Franz Delitzsch',
        publisher: 'English translation of the 19th-century German original — this PDF carries no publisher or copyright notice',
        edition: 'English translation (late 19th century)',
        source: '02.Commentary-on-the-Old-Testament (Keil & Delitzsch).pdf · 11,702 pages',
        url: '',
        rights: 'Public Domain',
        terms: 'Keil and Delitzsch’s commentary on the Old Testament was published in the 19th century, and its copyright has expired; it is in the public domain. This PDF has no separate copyright page.',
        note: 'Original title page: “Commentary on the Old Testament — C. F. Keil and Franz Delitzsch” (PDF p. 2). Authors: Carl Friedrich Keil (1807–1888), Franz Delitzsch (1813–1890).'
      }
    },
    mh: {
      name: "Matthew Henry's Commentary on the Whole Bible",
      full: "Matthew Henry's Commentary on the Whole Bible (unabridged)",
      note: 'All 66 books of the Old and New Testaments.',
      source: "03.Unabridged-Matthew-Henry's Commentary (Matthew Henry).pdf",
      short: 'Matthew Henry',
      cover: {
        title: "Unabridged Matthew Henry's Commentary on the Whole Bible",
        subtitle: 'All 66 books of the Old and New Testaments',
        author: 'Matthew Henry (1662–1714)',
        publisher: 'Public Domain — original published 1706–1721',
        edition: 'Unabridged',
        source: "03.Unabridged-Matthew-Henry's Commentary (Matthew Henry).pdf · 66 books",
        url: '',
        rights: 'Public Domain',
        terms: 'Based on Matthew Henry’s (1662–1714) “An Exposition of the Old and New Testament” (1706–1721), this work is in the public domain. It may be quoted and distributed without copyright restriction.',
        note: 'Original title page: “MATTHEW HENRY’S COMPLETE COMMENTARY ON THE WHOLE BIBLE” (36.Matthew-Henrys-Philippians PDF p. 2).'
      }
    }
  };

  function commentaryEn(id) { return COMMENTARY_EN[id] || null; }

  var ROMAN = { i: 1, v: 4, x: 9, l: 50, c: 100, d: 500, m: 1000 };

  function romanToInt(s) {
    s = String(s).toLowerCase();
    if (!/^[ivxlcdm]+$/.test(s)) return NaN;
    var total = 0;
    for (var i = 0; i < s.length; i++) {
      var v = ROMAN[s.charAt(i)];
      var nv = ROMAN[s.charAt(i + 1)] || 0;
      total += v < nv ? -v : v;
    }
    return total;
  }

  function normTitle(t) {
    return String(t || '')
      .replace(/[\u2018\u2019\u201c\u201d]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  var KO_KEYS_SORTED = Object.keys(KO_MAP).sort(function (a, b) { return b.length - a.length; });
  /* 한글 책 이름/약자 찾기. 긴 이름을 먼저 보고, 뒤에 한글이 이어지면(예: "나의 책"의 '나',
     "마음을"의 '마') 책 이름으로 보지 않는다. "사도행전"이 '사'(이사야)로 잡히지 않게 한다. */
  function koBook(title) {
    var s = normTitle(title);
    if (KO_MAP[s]) return KO_MAP[s];
    for (var i = 0; i < KO_KEYS_SORTED.length; i++) {
      var k = KO_KEYS_SORTED[i];
      if (s.indexOf(k) !== 0) continue;
      var after = s.charAt(k.length);
      if (after && !/[\s\d.:：,;()\[\]·\-–~]/.test(after)) continue;
      return KO_MAP[k];
    }
    return null;
  }

  /* 제목에서 성경 책 찾기: "Commentary on the First Epistle of John" → 1john */
  function findBook(title) {
    var t = normTitle(title).toLowerCase();
    t = t.replace(/^(commentary on|commentaries on|the commentary of|commentary upon)\s+/, '');
    var kb = koBook(title);
    if (kb) return kb;
    var best = null, bestLen = 0;
    for (var key in ALIAS_MAP) {
      if (!Object.prototype.hasOwnProperty.call(ALIAS_MAP, key)) continue;
      var re = new RegExp('(^|[^a-z])' + key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(s)?($|[^a-z])');
      if (re.test(t)) {
        var isNumStart = /^[1-3] /.test(key);
        if (isNumStart && !/^\s*(1|2|3|first|second|third|i|ii|iii)\s/.test(t)) continue;
        if (key.length > bestLen) { best = ALIAS_MAP[key]; bestLen = key.length; }
      }
    }
    return best;
  }

  /* 제목이 책 이름으로 '시작'하는지 (문장 속에 책 이름이 들어간 경우와 구분) */
  var BOOK_PREFIX_RE = /^(commentary on|commentaries on|commentary upon|an exposition of|the book of|the gospel according to|the gospel of|the epistle of)\s+/;
  function startBook(title) {
    var t = normTitle(title).toLowerCase();
    for (var pass = 0; pass < 3; pass++) {
      t = t.replace(/^the\s+/, '');
      t = t.replace(BOOK_PREFIX_RE, '');
    }
    var kb = koBook(t);
    if (kb) return kb;
    var keys = Object.keys(ALIAS_MAP).sort(function (a, b) { return b.length - a.length; });
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      if (t.indexOf(key) !== 0) continue;
      var after = t.charAt(key.length);
      if (after && !/[\s:.,;\-–0-9]/.test(after)) continue;
      return ALIAS_MAP[key];
    }
    return null;
  }

  /* 항목이 '책' 머리글인지 (장 번호가 붙지 않은 책 이름) */
  function isBookHeading(title) {
    var b = startBook(title);
    if (!b) return null;
    var t = normTitle(title);
    if (chapterNumber(t, b) !== null) return null;
    if (t.length > 70) return null;
    return b;
  }

  var EXCLUDE_RE = /^(cover|about this book|table of contents|translation of|translations?|scripture translations?|a translation of|indexes?|index of|footnotes?|notes|addenda|bibliography|list of|ancient |analysis of|appendix|tables and indices|dissertations?|preface to the law)/i;

  /* 장 번호 뽑기: "Chapter 3", "CHAPTER IV", "제3장", "3장", "Genesis 12:1-9" 등 */
  function chapterNumber(title, book) {
    var t = normTitle(title);
    var m = t.match(/^(?:chapter|chap\.?)\s+([0-9]+|[IVXLCDM]+)\b/i);
    if (m) {
      var n = /^[0-9]+$/.test(m[1]) ? parseInt(m[1], 10) : romanToInt(m[1]);
      return isNaN(n) ? null : n;
    }
    m = t.match(/^제?\s*([0-9]+)\s*장/);
    if (m) return parseInt(m[1], 10);
    m = t.match(/^(.*?)\s*제?\s*([0-9]+)\s*장/);
    if (m && KO_MAP[m[1].replace(/\s+$/, '')]) return parseInt(m[2], 10);
    m = t.match(/^([0-9]+)\.\s+\S/);   /* "3. The healing ..." 은 장으로 보지 않는다 */
    if (m) return null;
    if (book) {
      var en = BOOK_BY_ID[book] ? BOOK_BY_ID[book][2] : null;
      if (en) {
        var names = [en];
        if (/s$/.test(en)) names.push(en.replace(/s$/, ''));
        else names.push(en + 's');
        if (en === 'Psalms') names.push('Psalm');
        for (var ni = 0; ni < names.length; ni++) {
          var re = new RegExp('^' + names[ni].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
            '\\s+([0-9]+)(?=$|[\\s:.,;–-])', 'i');
          var mm = t.match(re);
          if (mm) {
            var num = parseInt(mm[1], 10);
            if (!(num > CHAPTERS[book])) return num;
          }
        }
      }
    }
    return null;
  }

  /* 일반 책(주석이 아닌 책)의 장·부·서론 표제. 예: "제1장", "1장", "1부", "Chapter 1",
     "Part 2", "I. 서론", "서론", "프롤로그", "부록 1", "Prologue" ... */
  var GENERIC_NAMED_RE = /^(?:서론|머리말|지은이의\s*말|옮긴이의\s*말|들어가는\s*말|나가는\s*말|프롤로그|에필로그|결론|맺음말|추천사|감사의\s*말|부록(?:\s*[0-9]+|[A-Z])?|Introduction|Prologue|Epilogue|Conclusion|Preface|Foreword|Afterword|Appendix(?:\s+[A-Z0-9]+)?)(?=$|[\s.:：\-–·])/i;

  function genericHeading(line) {
    var t = normTitle(line);
    if (!t || t.length > 90) return null;
    var m;
    m = t.match(/^(?:제\s*)?([0-9]+)\s*장(?=$|[\s.:：\-–·])/);
    if (m) return { n: parseInt(m[1], 10), kind: 'num', label: t };
    m = t.match(/^(?:제\s*)?([0-9]+)\s*(?:부|편|강|과)(?=$|[\s.:：\-–·])/);
    if (m) return { n: parseInt(m[1], 10), kind: 'num', label: t };
    m = t.match(/^(?:chapter|chap\.?|part|section|lesson)\s+([0-9]+|[IVXLCDM]+)(?=$|[\s.:：\-–·])/i);
    if (m) {
      var en = /^[0-9]+$/.test(m[1]) ? parseInt(m[1], 10) : romanToInt(m[1]);
      if (!isNaN(en) && en > 0) return { n: en, kind: 'num', label: t };
    }
    m = t.match(/^([IVXLCDM]{1,7})\s*[.)]\s+\S/);
    if (m) {
      var rn = romanToInt(m[1]);
      if (!isNaN(rn) && rn > 0 && rn <= 100) return { n: rn, kind: 'num', label: t };
    }
    if (GENERIC_NAMED_RE.test(t)) return { n: 0, kind: 'named', label: t };
    return null;
  }

  /* ------------------------------------------------------ 목차 → 책·장 인덱스 */
  /* toc: [[level, title, page], ...]  →  [{id,name,chapters:[{n,label,start,end}]}] */
  function indexFromOutline(toc) {
    var order = [], byId = {}, cur = null, generic = null, suppressed = false;
    function bookFor(id, fallbackName, page) {
      if (byId[id]) return byId[id];
      var nm = BOOK_BY_ID[id] ? BOOK_BY_ID[id][1] : (fallbackName || '본문');
      var b = { id: id, name: nm, chapters: [], seen: {}, startPage: page };
      byId[id] = b; order.push(b);
      return b;
    }
    for (var i = 0; i < toc.length; i++) {
      var lvl = toc[i][0], title = normTitle(toc[i][1]), page = toc[i][2];
      if (lvl < 1 || page < 1) continue;
      var book = findBook(title);
      var isHead = isBookHeading(title);
      if (!isHead && lvl === 1 && book && chapterNumber(title, null) === null) isHead = book;
      if (isHead) { cur = bookFor(book, title, page); generic = null; suppressed = false; continue; }
      if (EXCLUDE_RE.test(title) && chapterNumber(title, null) === null) { suppressed = true; cur = null; continue; }
      var n = chapterNumber(title, book || (cur ? cur.id : null));
      if (n !== null) {
        if (suppressed && !book) continue;
        var target = book ? bookFor(book, title, page) : cur;
        var isGenericTarget = false;
        if (!target) {
          target = generic || (generic = bookFor('_sections', '', page));
          isGenericTarget = true;
        }
        if (!target.seen[n]) {
          target.seen[n] = 1;
          var chp = { n: n, label: title, start: page };
          if (isGenericTarget) chp.custom = true;
          target.chapters.push(chp);
        }
        continue;
      }
      /* 주석이 아닌 일반 책: 1부 · Part 2 · I. · 서론 · 프롤로그 · 부록 ... */
      var gh = (!book && !isHead) ? genericHeading(title) : null;
      if (gh && !(EXCLUDE_RE.test(title) && gh.kind === 'named')) {
        if (suppressed) continue;
        var gtarget = generic || (generic = bookFor('_sections', '', page));
        var gkey = 'g:' + normTitle(title).toLowerCase();
        if (!gtarget.seen[gkey]) {
          gtarget.seen[gkey] = 1;
          gtarget.chapters.push({ n: gtarget.chapters.length + 1, label: title, start: page, custom: true });
        }
        continue;
      }
      if (lvl <= 2 && !/argument|preface|dedicat|translator|epistle|to the reader/i.test(title)) {
        cur = null; generic = null;
      }
    }
    /* 같은 책이 두 번 나오면 합치고, 끝 페이지를 계산한다 */
    var list = [];
    for (var b = 0; b < order.length; b++) if (order[b].chapters.length) list.push(order[b]);
    var all = [];
    for (var c = 0; c < list.length; c++) {
      list[c].chapters.sort(function (x, y) { return x.start - y.start; });
      for (var d = 0; d < list[c].chapters.length; d++) all.push(list[c].chapters[d]);
    }
    all.sort(function (x, y) { return x.start - y.start; });
    for (var e = 0; e < all.length; e++) {
      all[e].end = (e + 1 < all.length && all[e + 1].start > all[e].start) ? all[e + 1].start - 1 : all[e].start;
    }
    return list;
  }

  /* 본문 머리글에서 '책 N장' 만 깔끔하게 남긴다 (예: "Philippians 1:1-6 1. Paulus ...") */
  function cleanChapterLabel(line, bookId, n) {
    var en = BOOK_BY_ID[bookId] ? BOOK_BY_ID[bookId][2] : null;
    if (en) {
      var names = [en];
      if (/s$/.test(en)) names.push(en.replace(/s$/, ''));
      else names.push(en + 's');
      if (en === 'Psalms') names.push('Psalm');
      for (var i = 0; i < names.length; i++) {
        var re = new RegExp('^' + names[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
          '\\s+' + n + '(:[0-9]+(\\s*[-–]\\s*[0-9]+)?)?', 'i');
        var m = re.exec(line);
        if (m) return m[0].replace(/\s+/g, ' ');
      }
    }
    return line.length > 40 ? line.slice(0, 40) : line;
  }

  /* 목차가 없을 때: 페이지 텍스트에서 장 머리글 찾기
     pages: [{page, text}] → indexFromOutline 과 같은 모양 */
  function indexFromText(pages) {
    var books = [], byBook = {}, curBook = null, generic = null;
    var i, j;
    function addBook(id, page, name) {
      if (!byBook[id]) {
        byBook[id] = {
          id: id,
          name: name !== undefined ? name : (BOOK_BY_ID[id] ? BOOK_BY_ID[id][1] : id),
          chapters: [], seen: {}
        };
        books.push(byBook[id]);
      }
      return byBook[id];
    }
    function addGeneric(page, label) {
      if (!generic) generic = addBook('_sections', page, '');
      var key = 'g:' + label.toLowerCase();
      if (generic.seen[key]) return;
      generic.seen[key] = 1;
      generic.chapters.push({ n: generic.chapters.length + 1, label: label, start: page, custom: true });
    }
    for (i = 0; i < pages.length; i++) {
      var text = String(pages[i].text || '');
      var cands = [];
      var lines = text.split('\n');
      for (j = 0; j < Math.min(lines.length, 8); j++) {
        var l = normTitle(lines[j]);
        if (l && l.length <= 90) cands.push(l);
      }
      var head = text.replace(/\s+/g, ' ').slice(0, 80).replace(/^\s+|\s+$/g, '');
      if (head && cands.indexOf(head) < 0) cands.push(head);
      var handledBook = false;
      for (j = 0; j < cands.length; j++) {
        var line = cands[j];
        var bk = findBook(line);
        if (bk && isBookHeading(line)) {
          curBook = bk;
          addBook(bk, pages[i].page);
          handledBook = true;
          break;
        }
      }
      if (handledBook) continue;
      /* 1) 성경 주석: 책 이름이 있거나 앞에서 책을 이어 가는 중이면 장 번호로 */
      var matched = false;
      for (j = 0; j < cands.length; j++) {
        var ln = cands[j];
        var lbk = findBook(ln);
        if (!curBook && !lbk) continue;
        var n = chapterNumber(ln, lbk || curBook);
        if (n === null || n <= 0) continue;
        var bookId = lbk || curBook;
        if (!bookId) continue;
        var b = addBook(bookId, pages[i].page);
        var canon = BOOK_BY_ID[bookId] ? CHAPTERS[bookId] : 999;
        if (n > canon) continue;
        if (!b.seen[n]) {
          b.seen[n] = 1;
          b.chapters.push({ n: n, label: cleanChapterLabel(ln, bookId, n), start: pages[i].page });
        }
        matched = true;
        break;
      }
      if (matched) continue;
      /* 2) 일반 책: 확장된 장 표제 패턴 (1장 · 제1부 · Chapter 1 · I. · 서론 · 프롤로그 ...) */
      for (j = 0; j < cands.length; j++) {
        var gl = cands[j];
        if (findBook(gl) && isBookHeading(gl)) continue;
        if (genericHeading(gl)) {
          addGeneric(pages[i].page, gl);
          break;
        }
      }
    }
    for (i = 0; i < books.length; i++) {
      books[i].chapters.sort(function (x, y) { return x.start - y.start; });
      for (j = 0; j < books[i].chapters.length; j++) {
        books[i].chapters[j].end = (j + 1 < books[i].chapters.length)
          ? books[i].chapters[j + 1].start - 1
          : pages[pages.length - 1].page;
      }
    }
    return books.filter(function (bk) { return bk.chapters.length > 0; });
  }

  /* --------------------------------------------------------- 텍스트 → 블록 */
  /* "### 소제목" 줄을 소제목 블록으로 나눈다 */
  function parseBlocks(text) {
    var out = [], buf = [];
    var lines = String(text || '').split(/\r?\n/);
    function flush() {
      if (buf.length) {
        var p = buf.join('\n').replace(/^\s+|\s+$/g, '');
        if (p) out.push({ type: 'p', text: p });
        buf = [];
      }
    }
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i];
      var m = ln.match(/^\s*###\s+(.+?)\s*$/);
      if (m) { flush(); out.push({ type: 'h3', text: m[1] }); }
      else if (/^\s*$/.test(ln)) { flush(); }
      else buf.push(ln);
    }
    flush();
    return out;
  }

  /* ---------------------------------------------------------------- UTF-8 */
  function utf8Bytes(str) {
    var s = String(str), out = [], i, c;
    for (i = 0; i < s.length; i++) {
      c = s.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) {
        out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      } else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
        var c2 = s.charCodeAt(i + 1);
        if (c2 >= 0xdc00 && c2 <= 0xdfff) {
          var cp = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
          out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
          i++;
        } else out.push(0xef, 0xbf, 0xbd);
      } else if (c >= 0xdc00 && c <= 0xdfff) {
        out.push(0xef, 0xbf, 0xbd);
      } else {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return out;
  }

  /* ---------------------------------------------------------------- CRC32 */
  var CRC_TABLE = null;
  function crc32(bytes) {
    if (!CRC_TABLE) {
      CRC_TABLE = [];
      for (var n = 0; n < 256; n++) {
        var c = n;
        for (var k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        CRC_TABLE[n] = c >>> 0;
      }
    }
    var crc = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) {
      crc = (CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8)) >>> 0;
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  /* ------------------------------------------------------- ZIP (무압축) */
  function u16(n) { return [n & 0xff, (n >>> 8) & 0xff]; }
  function u32(n) { return [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff]; }

  function dosTime(d) {
    var year = d.getFullYear();
    if (year < 1980) year = 1980;
    return {
      time: ((d.getHours() << 11) | (d.getMinutes() << 5) | (Math.floor(d.getSeconds() / 2))) & 0xffff,
      date: (((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xffff
    };
  }

  /* files: [{name, data(문자열 또는 바이트 배열)}] → byte[] */
  function zipFiles(files, when) {
    var out = [], central = [], offset = 0;
    var dt = dosTime(when || new Date());
    for (var i = 0; i < files.length; i++) {
      var nameBytes = utf8Bytes(files[i].name);
      var data = typeof files[i].data === 'string' ? utf8Bytes(files[i].data) : files[i].data;
      var crc = crc32(data);
      var local = [];
      local = local.concat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(dt.time), u16(dt.date),
        u32(crc), u32(data.length), u32(data.length), u16(nameBytes.length), u16(0));
      var head = local;
      out = out.concat(head, nameBytes, data);
      central = central.concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0),
        u16(dt.time), u16(dt.date), u32(crc), u32(data.length), u32(data.length),
        u16(nameBytes.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset));
      central = central.concat(nameBytes);
      offset += head.length + nameBytes.length + data.length;
    }
    var cdStart = offset;
    out = out.concat(central);
    out = out.concat(u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length),
      u32(central.length), u32(cdStart), u16(0));
    return out;
  }

  /* ------------------------------------------------------------- 파일 이름 */
  function safeName(s) {
    return String(s).replace(/[\\/:*?"<>|\n\r\t]/g, ' ').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '').slice(0, 80);
  }

  function rangeLabel(nums, bookKo) {
    if (!nums.length) return '';
    if (nums.length === 1) return bookKo + ' ' + nums[0] + '장';
    var consecutive = true;
    for (var i = 1; i < nums.length; i++) if (nums[i] !== nums[i - 1] + 1) { consecutive = false; break; }
    if (consecutive) return bookKo + ' ' + nums[0] + '-' + nums[nums.length - 1] + '장';
    return bookKo + ' ' + nums[0] + '장 외 ' + (nums.length - 1) + '장';
  }

  /* ------------------------------------------------ 표지·저작권(맨 앞장) */
  /* meta.cover = {
       title, subtitle, author, publisher, edition, firstPublished, publicationHistory,
       source, url, rights, terms, note, range, created,
       front, frontPages   // 직접 올린 PDF 에서 읽은 앞부분 원문(선택)
     } */
  function coverFields(cv, lang) {
    var L = strings(lang);
    var out = [];
    function add(label, value) {
      if (value === null || value === undefined) return;
      var v = String(value).replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
      if (v) out.push([label, v]);
    }
    add(L.author, cv.author);
    add(L.publisher, cv.publisher);
    add(L.edition, cv.edition);
    add(L.firstPublished, cv.firstPublished);
    add(L.publicationHistory, cv.publicationHistory);
    add(L.printBasis, cv.printBasis);
    add(L.electronicEdition, cv.source);
    add(L.sourceUrl, cv.url);
    add(L.copyright, cv.rights);
    add(L.terms, cv.terms);
    add(L.scope, cv.range);
    add(L.downloaded, cv.created);
    return out;
  }

  function coverTitle(cv) {
    return (cv && (cv.title || cv.subtitle)) || '';
  }

  /* Markdown 표지 블록(줄 배열). 끝에 구분선 --- 을 붙인다. */
  function coverMarkdown(cv, lang) {
    var L = [];
    if (!cv) return L;
    var S = strings(lang);
    L.push('# ' + (lang === 'en' ? toEnglish(coverTitle(cv)) : coverTitle(cv)));
    L.push('');
    if (cv.subtitle) { L.push('**' + (lang === 'en' ? toEnglish(cv.subtitle) : cv.subtitle) + '**'); L.push(''); }
    var f = coverFields(cv, lang);
    for (var i = 0; i < f.length; i++) L.push('- ' + f[i][0] + ': ' + f[i][1]);
    if (cv.note) { L.push(''); L.push('> ' + (lang === 'en' ? toEnglish(cv.note) : cv.note)); }
    if (cv.front) {
      L.push('');
      L.push('### ' + S.frontHeading + (cv.frontPages ? ' · ' + cv.frontPages : '') + ')');
      L.push('');
      L.push(String(cv.front).replace(/\s+$/g, ''));
      if (cv.frontNote) { L.push(''); L.push('> ' + cv.frontNote); }
    }
    L.push('');
    L.push('---');
    return L;
  }

  /* ------------------------------------------------------------ Markdown */
  function escapeMd(s) { return String(s); }

  function renderMarkdown(meta, chapters) {
    var lang = langOf(meta), S = strings(lang);
    function loc(s) { return lang === 'en' ? toEnglish(s) : s; }
    var L = [];
    if (meta.cover) {
      L = L.concat(coverMarkdown(meta.cover, lang));
      L.push('');
    } else {
      L.push('# ' + loc(meta.title));
      L.push('');
      if (meta.subtitle) { L.push('> ' + loc(meta.subtitle)); L.push(''); }
      L.push('- ' + S.commentary + ': ' + loc(meta.commentary));
      if (meta.book) L.push('- ' + S.range + ': ' + loc(meta.book));
      L.push('- ' + S.source + ': ' + loc(meta.source));
      L.push('- ' + S.downloaded + ': ' + meta.created);
      L.push('');
      L.push('---');
      L.push('');
    }
    for (var i = 0; i < chapters.length; i++) {
      var ch = chapters[i];
      L.push('## ' + loc(ch.heading));
      L.push('');
      var blocks = ch.blocks || [];
      for (var b = 0; b < blocks.length; b++) {
        if (blocks[b].type === 'h3') { L.push('### ' + loc(blocks[b].text)); L.push(''); }
        else { L.push(loc(blocks[b].text)); L.push(''); }
      }
      if (i < chapters.length - 1) { L.push('---'); L.push(''); }
    }
    return L.join('\n');
  }

  function chapterMarkdown(meta, ch) {
    var lang = langOf(meta), S = strings(lang);
    function loc(s) { return lang === 'en' ? toEnglish(s) : s; }
    var L = [];
    if (meta.cover) {
      L = L.concat(coverMarkdown(meta.cover, lang));
      L.push('');
    } else {
      L.push('# ' + loc(meta.title));
      L.push('');
      L.push('> ' + loc(meta.commentary) + ' · ' + S.source + ': ' + loc(meta.source));
      L.push('');
    }
    if (meta.title.indexOf(ch.heading) < 0 && loc(meta.title).indexOf(ch.heading) < 0) {
      L.push('## ' + loc(ch.heading));
      L.push('');
    }
    for (var b = 0; b < (ch.blocks || []).length; b++) {
      if (ch.blocks[b].type === 'h3') { L.push('### ' + loc(ch.blocks[b].text)); L.push(''); }
      else { L.push(loc(ch.blocks[b].text)); L.push(''); }
    }
    return L.join('\n');
  }

  /* -------------------------------------------------- Word 호환 HTML(.doc) */
  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  /* .doc(HTML) 표지 블록 + 페이지 나눔 */
  function coverHtml(cv, lang) {
    var S = strings(lang);
    function loc(s) { return lang === 'en' ? toEnglish(s) : s; }
    var H = [];
    H.push('<div class="cover">');
    H.push('<p class="ctitle">' + escapeHtml(loc(coverTitle(cv))) + '</p>');
    if (cv.subtitle) H.push('<p class="csub">' + escapeHtml(loc(cv.subtitle)) + '</p>');
    var f = coverFields(cv, lang);
    if (f.length) {
      H.push('<table class="cmeta">');
      for (var i = 0; i < f.length; i++) {
        H.push('<tr><td class="ck">' + escapeHtml(f[i][0]) + '</td><td class="cv">' +
          escapeHtml(f[i][1]) + '</td></tr>');
      }
      H.push('</table>');
    }
    if (cv.note) H.push('<p class="cnote">' + escapeHtml(loc(cv.note)) + '</p>');
    if (cv.front) {
      H.push('<div class="cfront">');
      H.push('<h3>' + escapeHtml(S.frontHeading + (cv.frontPages ? ' · ' + cv.frontPages : '') + ')') + '</h3>');
      var paras = String(cv.front).split(/\n{2,}/);
      for (var p = 0; p < paras.length; p++) {
        var t = paras[p].replace(/\s+$/, '');
        if (t) H.push('<p>' + escapeHtml(t).replace(/\n/g, '<br>') + '</p>');
      }
      if (cv.frontNote) H.push('<p>' + escapeHtml(cv.frontNote) + '</p>');
      H.push('</div>');
    }
    H.push('</div>');
    H.push('<br clear="all" style="page-break-before:always">');
    return H;
  }

  function renderDocHtml(meta, chapters) {
    var lang = langOf(meta), S = strings(lang);
    function loc(s) { return lang === 'en' ? toEnglish(s) : s; }
    var fontFamily = lang === 'en' ?
      'Georgia,"Times New Roman",serif' :
      '"Malgun Gothic","맑은 고딕",AppleSDGothicNeo,"Times New Roman",serif';
    var css =
      'body{font-family:' + fontFamily + ';font-size:10.5pt;line-height:165%;color:#111}' +
      'h1{font-size:19pt;margin:0 0 6pt 0}' +
      'h2{font-size:14pt;margin:18pt 0 6pt 0;border-bottom:0.5pt solid #999;padding-bottom:3pt}' +
      'h3{font-size:11pt;margin:12pt 0 4pt 0;color:#333}' +
      'p{margin:0 0 7pt 0;text-align:justify}' +
      '.meta{font-size:9pt;color:#666;margin:0 0 2pt 0}' +
      '.lead{border-left:3pt solid #b9a06a;padding:4pt 8pt;background:#faf7ef;margin:8pt 0 14pt 0}' +
      '.cover{text-align:center;margin-top:120pt}' +
      '.cover .ctitle{font-size:23pt;font-weight:bold;color:#1f3864;margin:0 0 8pt 0;line-height:135%;text-align:center}' +
      '.cover .csub{font-size:12pt;color:#555;margin:0 0 30pt 0;text-align:center}' +
      '.cover table.cmeta{margin:0 auto;border-collapse:collapse;width:82%}' +
      '.cover table.cmeta td{font-size:9.5pt;padding:2.5pt 6pt;vertical-align:top;line-height:150%}' +
      '.cover table.cmeta td.ck{width:88pt;text-align:right;color:#1f3864;font-weight:bold;white-space:nowrap}' +
      '.cover table.cmeta td.cv{text-align:left;color:#222}' +
      '.cover .cnote{font-size:9pt;color:#666;margin:18pt 12% 0 12%;text-align:center}' +
      '.cover .cfront{margin:22pt 8% 0 8%;text-align:left}' +
      '.cover .cfront h3{font-size:10pt;color:#7f6000;margin:0 0 6pt 0}' +
      '.cover .cfront p{font-size:9pt;color:#333;line-height:150%;margin:0 0 6pt 0;text-align:left}';
    var H = [];
    H.push('<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">');
    H.push('<head><meta http-equiv="Content-Type" content="text/html; charset=utf-8">');
    H.push('<title>' + escapeHtml(meta.title) + '</title>');
    H.push('<style>' + css + '</style></head><body>');
    if (meta.cover) {
      H = H.concat(coverHtml(meta.cover, lang));
    } else {
      H.push('<h1>' + escapeHtml(loc(meta.title)) + '</h1>');
      H.push('<div class="lead"><p class="meta">' + S.commentary + ': ' + escapeHtml(loc(meta.commentary)) + '</p>');
      if (meta.book) H.push('<p class="meta">' + S.range + ': ' + escapeHtml(loc(meta.book)) + '</p>');
      H.push('<p class="meta">' + S.source + ': ' + escapeHtml(loc(meta.source)) + '</p>');
      H.push('<p class="meta">' + S.downloaded + ': ' + escapeHtml(meta.created) + '</p></div>');
    }
    for (var i = 0; i < chapters.length; i++) {
      H.push('<h2>' + escapeHtml(loc(chapters[i].heading)) + '</h2>');
      var blocks = chapters[i].blocks || [];
      for (var b = 0; b < blocks.length; b++) {
        if (blocks[b].type === 'h3') H.push('<h3>' + escapeHtml(loc(blocks[b].text)) + '</h3>');
        else H.push('<p>' + escapeHtml(loc(blocks[b].text)).replace(/\n/g, '<br>') + '</p>');
      }
    }
    H.push('</body></html>');
    return H.join('\n');
  }

  /* --------------------------------------------------------- Word(.docx) */
  function xmlEsc(s) {
    return String(s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  }

  function wp(text, opts) {
    opts = opts || {};
    var pr = ['<w:pPr>'];
    if (opts.style) pr.push('<w:pStyle w:val="' + opts.style + '"/>');
    if (opts.align) pr.push('<w:jc w:val="' + opts.align + '"/>');
    pr.push('<w:spacing w:before="' + (opts.before || 0) + '" w:after="' + (opts.after || 0) + '" w:line="' + (opts.line || 300) + '" w:lineRule="auto"/>');
    if (opts.indent) pr.push('<w:ind w:left="' + opts.indent + '"/>');
    pr.push('</w:pPr>');
    var rpr = ['<w:rPr>'];
    rpr.push('<w:rFonts w:ascii="' + (opts.ascii || 'Times New Roman') + '" w:hAnsi="' + (opts.ascii || 'Times New Roman') + '" w:eastAsia="' + (opts.eastAsia || 'Malgun Gothic') + '"/>');
    if (opts.bold) rpr.push('<w:b/>');
    if (opts.italic) rpr.push('<w:i/>');
    if (opts.size) rpr.push('<w:sz w:val="' + opts.size + '"/><w:szCs w:val="' + opts.size + '"/>');
    if (opts.color) rpr.push('<w:color w:val="' + opts.color + '"/>');
    rpr.push('</w:rPr>');
    var runs = [];
    var parts = String(text).split('\n');
    for (var i = 0; i < parts.length; i++) {
      if (i > 0) runs.push('<w:r>' + rpr.join('') + '<w:br/></w:r>');
      runs.push('<w:r>' + rpr.join('') + '<w:t xml:space="preserve">' + xmlEsc(parts[i]) + '</w:t></w:r>');
    }
    return '<w:p>' + pr.join('') + runs.join('') + '</w:p>';
  }

  /* 라벨(굵게) + 값 문단 — 표지의 서지 항목용 */
  function wpKV(label, value, opts) {
    opts = opts || {};
    var size = opts.size || 19;
    var pr = ['<w:pPr><w:spacing w:before="0" w:after="' + (opts.after || 40) +
      '" w:line="280" w:lineRule="auto"/>'];
    if (opts.indent) pr.push('<w:ind w:left="' + opts.indent + '"/>');
    pr.push('</w:pPr>');
    function run(text, bold, color) {
      var rpr = '<w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Malgun Gothic"/>' +
        (bold ? '<w:b/>' : '') + '<w:sz w:val="' + size + '"/><w:szCs w:val="' + size + '"/>' +
        (color ? '<w:color w:val="' + color + '"/>' : '') + '</w:rPr>';
      return '<w:r>' + rpr + '<w:t xml:space="preserve">' + xmlEsc(text) + '</w:t></w:r>';
    }
    return '<w:p>' + pr.join('') + run(label + ':', true, '1F3864') + run(' ' + value, false, '222222') + '</w:p>';
  }

  var PAGE_BREAK = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';

  /* ------------------------------------------- OOXML 실행·문단·구역(공용 확장)
   * wp() 의 상위 호환 확장. 역본 문서·비교표처럼 여러 서식이 섞이는 문서를
   * 만들 때 쓴다. 기존 wp()·docxParts() 동작은 그대로 둔다.
   *
   *   wpRun({text, bold, italic, smallCaps, color, size, sizeCs, font, eastAsia, cs,
   *          superscript, rtl, br})
   *   wpPara({style, keepNext, bidi, align, before, after, line, lineRule,
   *           indLeft, indRight}, runsXml)
   *   wpSection({w, h, orient, top, right, bottom, left, header, footer})
   * ------------------------------------------------------------------------ */
  function runProps(o) {
    o = o || {};
    var font = o.font || o.ascii || 'Times New Roman';
    var ea = o.eastAsia || 'Malgun Gothic';
    var r = ['<w:rPr><w:rFonts w:ascii="' + xmlEsc(font) + '" w:hAnsi="' + xmlEsc(font) +
      '" w:eastAsia="' + xmlEsc(ea) + '" w:cs="' + xmlEsc(o.cs || font) + '"/>'];
    if (o.bold) r.push('<w:b/>');
    if (o.italic) r.push('<w:i/>');
    if (o.smallCaps) r.push('<w:smallCaps/>');
    if (o.color) r.push('<w:color w:val="' + o.color + '"/>');
    if (o.size) {
      r.push('<w:sz w:val="' + o.size + '"/><w:szCs w:val="' + (o.sizeCs || o.size) + '"/>');
    }
    if (o.superscript) r.push('<w:vertAlign w:val="superscript"/>');
    if (o.rtl) r.push('<w:rtl/>');
    r.push('</w:rPr>');
    return r.join('');
  }

  function wpRun(o) {
    o = o || {};
    var rpr = runProps(o);
    if (o.br) return '<w:r>' + rpr + '<w:br/></w:r>';
    var parts = String(o.text === null || o.text === undefined ? '' : o.text).split('\n');
    var out = [];
    for (var i = 0; i < parts.length; i++) {
      if (i > 0) out.push('<w:r>' + rpr + '<w:br/></w:r>');
      out.push('<w:r>' + rpr + '<w:t xml:space="preserve">' + xmlEsc(parts[i]) + '</w:t></w:r>');
    }
    return out.join('');
  }

  /* 문단 하나. runsXml 은 wpRun() 을 이어 붙인 문자열 */
  function wpPara(o, runsXml) {
    o = o || {};
    var pr = ['<w:pPr>'];
    if (o.style) pr.push('<w:pStyle w:val="' + o.style + '"/>');
    if (o.keepNext) pr.push('<w:keepNext/>');
    if (o.bidi) pr.push('<w:bidi/>');
    pr.push('<w:spacing w:before="' + (o.before || 0) + '" w:after="' + (o.after || 0) +
      '" w:line="' + (o.line || 300) + '" w:lineRule="' + (o.lineRule || 'auto') + '"/>');
    if (o.indLeft || o.indRight) {
      pr.push('<w:ind w:left="' + (o.indLeft || 0) + '" w:right="' + (o.indRight || 0) + '"/>');
    }
    if (o.align) pr.push('<w:jc w:val="' + o.align + '"/>');
    pr.push('</w:pPr>');
    return '<w:p>' + pr.join('') + (runsXml || '') + '</w:p>';
  }

  /* 구역(페이지) 설정. 단위는 twips (1cm ≈ 567) */
  function wpSection(o) {
    o = o || {};
    var w = o.w || 11906, h = o.h || 16838;
    var pg = '<w:pgSz w:w="' + w + '" w:h="' + h + '"' +
      (o.orient === 'landscape' ? ' w:orient="landscape"' : '') + '/>';
    var mar = '<w:pgMar w:top="' + (o.top || 1134) + '" w:right="' + (o.right || 1134) +
      '" w:bottom="' + (o.bottom || 1134) + '" w:left="' + (o.left || 1134) +
      '" w:header="' + (o.header || 720) + '" w:footer="' + (o.footer || 720) + '" w:gutter="0"/>';
    return '<w:sectPr>' + pg + mar + '</w:sectPr>';
  }

  /* .docx 표지 블록 — 끝에 페이지 나눔을 붙인다 */
  function coverDocxParts(cv, lang) {
    var S = strings(lang);
    function loc(s) { return lang === 'en' ? toEnglish(s) : s; }
    var body = [];
    body.push(wp('', { after: 0, line: 240 }));
    body.push(wp(loc(coverTitle(cv)), { align: 'center', bold: true, size: 44, color: '1F3864', after: 120, line: 320 }));
    if (cv.subtitle) body.push(wp(loc(cv.subtitle), { align: 'center', size: 22, color: '555555', after: 280 }));
    var f = coverFields(cv, lang);
    for (var i = 0; i < f.length; i++) body.push(wpKV(f[i][0], f[i][1], { indent: 900 }));
    if (cv.note) body.push(wp(loc(cv.note), { size: 18, italic: true, color: '666666', before: 200, after: 80, indent: 900 }));
    if (cv.front) {
      body.push(wp(S.frontHeading + (cv.frontPages ? ' · ' + cv.frontPages : '') + ')',
        { bold: true, size: 20, color: '7F6000', before: 280, after: 100 }));
      var paras = String(cv.front).split(/\n{2,}/);
      for (var p = 0; p < paras.length; p++) {
        var t = paras[p].replace(/\s+$/, '');
        if (t) body.push(wp(t, { size: 18, after: 60, line: 280 }));
      }
      if (cv.frontNote) body.push(wp(cv.frontNote, { size: 17, italic: true, color: '666666', before: 60, after: 60 }));
    }
    body.push(PAGE_BREAK);
    return body;
  }

  /* 문서 본문 XML 을 받아 .docx 꾸러미(parts)를 만든다 */
  function packageFromBody(documentXml, opts) {
    opts = opts || {};
    var stylesXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:docDefaults><w:rPrDefault><w:rPr>' +
      '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Malgun Gothic" w:cs="Times New Roman"/>' +
      '<w:sz w:val="21"/><w:szCs w:val="21"/></w:rPr></w:rPrDefault>' +
      '<w:pPrDefault><w:pPr><w:spacing w:after="80" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault>' +
      '</w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/>' +
      '<w:qFormat/><w:pPr><w:outlineLvl w:val="0"/></w:pPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/>' +
      '<w:qFormat/><w:pPr><w:outlineLvl w:val="1"/></w:pPr></w:style>' +
      '</w:styles>';

    var contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
      '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
      '</Types>';

    var rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
      '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
      '</Relationships>';

    var docRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>';

    var core = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
      'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" ' +
      'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      '<dc:title>' + xmlEsc(opts.title || '') + '</dc:title>' +
      '<dc:subject>' + xmlEsc(opts.subject || '') + '</dc:subject>' +
      '<cp:lastModifiedBy>' + xmlEsc(opts.author || 'Commentary Extractor') + '</cp:lastModifiedBy>' +
      '</cp:coreProperties>';

    var app = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">' +
      '<Application>' + xmlEsc(opts.author || 'Commentary Extractor') + '</Application></Properties>';

    return [
      { name: '[Content_Types].xml', data: contentTypes },
      { name: '_rels/.rels', data: rels },
      { name: 'word/document.xml', data: documentXml },
      { name: 'word/styles.xml', data: stylesXml },
      { name: 'word/_rels/document.xml.rels', data: docRels },
      { name: 'docProps/core.xml', data: core },
      { name: 'docProps/app.xml', data: app }
    ];
  }

  /* 본문 XML → .docx 바이트 */
  function docxFromBody(bodyXml, opts) {
    opts = opts || {};
    var documentXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:body>' + bodyXml + (opts.sectPr || '') + '</w:body></w:document>';
    return zipFiles(packageFromBody(documentXml, opts), new Date());
  }

  function docxParts(meta, chapters) {
    var lang = langOf(meta), S = strings(lang);
    function loc(s) { return lang === 'en' ? toEnglish(s) : s; }
    var body = [];
    if (meta.cover) {
      body = body.concat(coverDocxParts(meta.cover, lang));
    } else {
      body.push(wp(loc(meta.title), { align: 'center', bold: true, size: 36, after: 120, line: 320 }));
      var metaLine = [];
      metaLine.push(S.commentary + ': ' + loc(meta.commentary));
      if (meta.book) metaLine.push(S.range + ': ' + loc(meta.book));
      metaLine.push(S.source + ': ' + loc(meta.source));
      metaLine.push(S.downloaded + ': ' + meta.created);
      body.push(wp(metaLine.join('   |   '), { align: 'center', size: 18, color: '666666', after: 240 }));
    }
    for (var i = 0; i < chapters.length; i++) {
      var ch = chapters[i];
      body.push(wp(loc(ch.heading), {
        style: 'Heading1', bold: true, size: 28, color: '1F3864',
        before: i === 0 ? 120 : 360, after: 120, line: 300
      }));
      var blocks = ch.blocks || [];
      for (var b = 0; b < blocks.length; b++) {
        if (blocks[b].type === 'h3') {
          body.push(wp(loc(blocks[b].text), { style: 'Heading2', bold: true, size: 21, color: '7F6000', before: 160, after: 60 }));
        } else {
          body.push(wp(loc(blocks[b].text), { size: 21, after: 80, line: 320, align: 'both' }));
        }
      }
    }
    var sectPr = wpSection({ w: 11906, h: 16838, top: 1134, right: 1134, bottom: 1134, left: 1134 });
    var documentXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:body>' + body.join('') + sectPr + '</w:body></w:document>';
    return packageFromBody(documentXml, {
      title: meta.title, subject: meta.commentary, author: 'Commentary Extractor'
    });
  }

  function renderDocx(meta, chapters) {
    return zipFiles(docxParts(meta, chapters), new Date());
  }

  /* ------------------------------------------------- pdf.js 텍스트 → 문단 */
  /* items: pdf.js TextContent.items (transform, str, height) → [{y, text}] */
  function itemLines(items) {
    var lines = [], cur = null, i;
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it || typeof it.str !== 'string') continue;
      var y = it.transform ? Math.round(it.transform[5] * 2) / 2 : 0;
      var x = it.transform ? it.transform[4] : 0;
      if (!cur || Math.abs(cur.y - y) > 1.5) {
        cur = { y: y, parts: [] };
        lines.push(cur);
      }
      cur.parts.push({ x: x, s: it.str, w: it.width || 0 });
      if (it.hasEOL) cur = null;
    }
    var rows = [];
    for (var m = 0; m < lines.length; m++) {
      var ln = lines[m];
      ln.parts.sort(function (a, b) { return a.x - b.x; });
      var text = '', lastX = null;
      for (var p = 0; p < ln.parts.length; p++) {
        var part = ln.parts[p];
        if (lastX !== null && part.x - lastX > 2 && text.charAt(text.length - 1) !== ' ' && part.s.charAt(0) !== ' ') text += ' ';
        text += part.s;
        lastX = part.x + part.w;
      }
      text = text.replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
      if (text) rows.push({ y: ln.y, text: text });
    }
    return rows;
  }

  /* 줄바꿈을 살려 그대로 (표지·저작권 앞부분 읽기용) */
  function itemsToLines(items) {
    var rows = itemLines(items), out = [];
    for (var i = 0; i < rows.length; i++) out.push(rows[i].text);
    return out.join('\n');
  }

  /* 문단 단위로 이어 붙이기(본문 추출용) */
  function itemsToText(items) {
    var rows = itemLines(items), out = [], buf = [], prevY = null;
    function flush() {
      if (buf.length) { out.push(buf.join(' ').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '')); buf = []; }
    }
    for (var m = 0; m < rows.length; m++) {
      if (prevY !== null && Math.abs(prevY - rows[m].y) > 24) flush();
      buf.push(rows[m].text);
      prevY = rows[m].y;
    }
    flush();
    return out.join('\n\n');
  }

  /* ---------------------------------------------------------------- 공개 */
  return {
    BIBLE: BIBLE,
    BOOK_BY_ID: BOOK_BY_ID,
    ORDER: ORDER,
    CHAPTERS: CHAPTERS,
    findBook: findBook,
    startBook: startBook,
    isBookHeading: isBookHeading,
    chapterNumber: chapterNumber,
    romanToInt: romanToInt,
    indexFromOutline: indexFromOutline,
    indexFromText: indexFromText,
    genericHeading: genericHeading,
    parseBlocks: parseBlocks,
    utf8Bytes: utf8Bytes,
    crc32: crc32,
    zipFiles: zipFiles,
    safeName: safeName,
    rangeLabel: rangeLabel,
    STR: STR,
    strings: strings,
    langOf: langOf,
    hasKorean: hasKorean,
    toEnglish: toEnglish,
    COMMENTARY_EN: COMMENTARY_EN,
    commentaryEn: commentaryEn,
    coverTitle: coverTitle,
    coverFields: coverFields,
    coverMarkdown: coverMarkdown,
    coverHtml: coverHtml,
    coverDocxParts: coverDocxParts,
    renderMarkdown: renderMarkdown,
    chapterMarkdown: chapterMarkdown,
    renderDocHtml: renderDocHtml,
    docxParts: docxParts,
    renderDocx: renderDocx,
    runProps: runProps,
    wpRun: wpRun,
    wpPara: wpPara,
    wpSection: wpSection,
    xmlEsc: xmlEsc,
    packageFromBody: packageFromBody,
    docxFromBody: docxFromBody,
    itemLines: itemLines,
    itemsToLines: itemsToLines,
    itemsToText: itemsToText
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = CE;
