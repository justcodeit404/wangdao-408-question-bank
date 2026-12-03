/**
 * Shared A4 landscape workbook print preview for the independent question banks.
 * Hosts keep their own stem/KaTeX/image renderers; this module only owns the
 * print document, pagination, resource readiness and print interaction.
 */
(function (global) {
  'use strict';

  var LARGE_BATCH_THRESHOLD = 100;
  var RENDER_CHUNK_SIZE = 20;
  var RESOURCE_TIMEOUT_MS = 15000;

  var PRINT_CSS = `
@page { size: A4 landscape; margin: 12mm 14mm; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #e5e7eb; }
body.viewer-pdf-body {
  color: #111827;
  font-family: "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", system-ui, sans-serif;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
.viewer-pdf-toolbar {
  position: sticky; top: 0; z-index: 10; display: flex; flex-wrap: wrap; align-items: center;
  gap: 10px; padding: 12px 18px; color: #111827; background: #fff;
  border-bottom: 1px solid #d1d5db; box-shadow: 0 2px 8px rgb(0 0 0 / 8%);
  font: 14px/1.5 "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
}
.viewer-pdf-toolbar-title { font-weight: 700; }
.viewer-pdf-toolbar-status { color: #4b5563; }
.viewer-pdf-toolbar-status.is-error { color: #b91c1c; font-weight: 700; }
.viewer-pdf-toolbar button {
  appearance: none; padding: 7px 12px; border: 1px solid #9ca3af; border-radius: 6px;
  color: #111827; background: #fff; cursor: pointer; font: inherit;
}
.viewer-pdf-toolbar button.viewer-pdf-print-button { color: #fff; background: #1f2937; border-color: #1f2937; }
.viewer-pdf-toolbar button:disabled { opacity: .45; cursor: wait; }
.viewer-pdf-toolbar-hint { flex-basis: 100%; padding: 7px 10px; border-radius: 6px; color: #92400e; background: #fef3c7; border: 1px solid #fcd34d; font-size: 12px; line-height: 1.5; }
.viewer-pdf-items { padding: 24px 12px 60px; }
.viewer-pdf-item {
  width: 297mm; min-height: 210mm; margin: 0 auto 24px; padding: 12mm 14mm;
  color: #111827; background: #fff; box-shadow: 0 2px 14px rgb(0 0 0 / 14%);
  font-size: 11pt; line-height: 1.65;
}
.viewer-pdf-qhead {
  display: flex; justify-content: space-between; align-items: baseline; gap: 12px;
  margin-bottom: 6mm; padding-bottom: 2mm; border-bottom: 1px solid #d1d5db;
  color: #4b5563; font-size: 9pt; line-height: 1.4; break-after: avoid; page-break-after: avoid;
}
.viewer-pdf-qhead-title { min-width: 0; overflow-wrap: anywhere; }
.viewer-pdf-qhead-count { flex: none; white-space: nowrap; }
.viewer-pdf-qhead h2 {
  margin: 0; padding: 0; border: 0; font: inherit; font-weight: inherit; color: inherit;
}
.viewer-pdf-question { max-width: none; color: #111827; overflow-wrap: break-word; }
.viewer-pdf-question::after { content: ''; display: block; clear: both; }
.viewer-pdf-meta { display: flex; flex-wrap: wrap; gap: 6px 12px; margin-bottom: 4mm; color: #4b5563; font-size: 9pt; }
.viewer-pdf-options { margin-top: 4mm; }
.viewer-pdf-option { display: flex; align-items: flex-start; gap: 6px; margin: 2mm 0; break-inside: avoid; page-break-inside: avoid; }
.viewer-pdf-option strong { flex: none; }
/* 屏幕卡片样式（大行距、内边距、边框、底色）不进打印：压回紧凑正文流，避免普通选择题溢成两页 */
.viewer-pdf-question .q-chapter { margin-bottom: 1mm; }
.viewer-pdf-question .q-id { margin-bottom: 2mm; font-size: 10pt; }
.viewer-pdf-question .q-text {
  margin: 0 0 3mm; padding: 0; border: 0; background: transparent;
  font-size: inherit; line-height: 1.6;
}
.viewer-pdf-question .q-options { margin: 0; }
.viewer-pdf-question .option-item {
  margin: 1.2mm 0; padding: 0.5mm 0; border: 0; border-radius: 0; background: transparent;
  font-size: inherit;
}
.viewer-pdf-question img { max-width: 92mm !important; max-height: 58mm !important; height: auto; object-fit: contain; }
/* 题图改为右侧浮动小图：正文绕排，不再独占整行版面 */
.viewer-pdf-question .q-image,
.viewer-pdf-question figure {
  float: right; max-width: 92mm; margin: 0 0 3mm 8mm; padding: 0; border: 0; border-radius: 0;
  background: transparent; box-shadow: none; text-align: center;
}
.viewer-pdf-question .q-image-content { padding: 0 !important; }
.viewer-pdf-question .q-image-note { display: none !important; }
.viewer-pdf-question .option-item .q-image,
.viewer-pdf-question .option-item figure,
.viewer-pdf-question table .q-image,
.viewer-pdf-question table figure { float: none; margin: 2mm 0; }
.viewer-pdf-question .sub-item {
  padding: 0; margin: 2mm 0; border: 0; border-radius: 0; background: transparent;
}
.viewer-pdf-question input,
.viewer-pdf-question textarea,
.viewer-pdf-question select,
.viewer-pdf-question button { display: none !important; }
.viewer-pdf-question .q-image img,
.viewer-pdf-question figure img { display: block; margin: 4mm auto; }
.viewer-pdf-question .q-image,
.viewer-pdf-question figure,
.viewer-pdf-question .option-item,
.viewer-pdf-question .opt,
.viewer-pdf-question tr { break-inside: avoid; page-break-inside: avoid; }
.viewer-pdf-question pre {
  max-width: 100% !important; white-space: pre-wrap !important;
  overflow-wrap: anywhere; word-break: break-word; overflow: visible !important;
}
.viewer-pdf-question table { max-width: 100%; border-collapse: collapse; }
.viewer-pdf-question .stem-table { overflow: visible !important; }
.viewer-pdf-question .q-image-zoom,
.viewer-pdf-question .zoom-overlay { display: none !important; }
.viewer-pdf-toolbar label.viewer-pdf-bookmark {
  display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px;
  border: 1px solid #9ca3af; border-radius: 6px; color: #111827; background: #fff;
  cursor: pointer; font: inherit;
}
.viewer-pdf-toolbar label.viewer-pdf-bookmark:hover { background: #f3f4f6; }
.viewer-pdf-toolbar label.viewer-pdf-bookmark.is-busy { opacity: .45; cursor: wait; }
.viewer-pdf-toolbar a.viewer-pdf-bookmark-save {
  display: inline-flex; align-items: center; padding: 7px 12px;
  border: 1px solid #1d4ed8; border-radius: 6px; color: #1d4ed8; background: #eff6ff;
  text-decoration: none; font: inherit;
}
.viewer-pdf-toolbar a.viewer-pdf-bookmark-save[hidden] { display: none; }
/* 题头不用 header 标签：扩展/广告过滤常按 header 注入 ::before/::after 或圆角装饰，
   打印且关闭背景图形时，圆角边框会剩成页眉中线的两个黑角。 */
.viewer-pdf-qhead::before,
.viewer-pdf-qhead::after,
.viewer-pdf-qhead *::before,
.viewer-pdf-qhead *::after {
  content: none !important; display: none !important; border: 0 !important;
  background: none !important; box-shadow: none !important; width: 0 !important; height: 0 !important;
}
@media print {
  html, body, body.viewer-pdf-body { background: #fff !important; }
  body.viewer-pdf-body > *:not(.viewer-pdf-items) { display: none !important; }
  body.viewer-pdf-body > *:not(.viewer-pdf-items) { visibility: hidden !important; position: static !important; }
  .viewer-pdf-qhead { border-radius: 0 !important; }
  .viewer-pdf-items { padding: 0; }
  .viewer-pdf-item {
    width: auto; min-height: 0; margin: 0; padding: 0; border: 0; box-shadow: none;
    break-after: page; page-break-after: always;
  }
  .viewer-pdf-item:last-child { break-after: auto; page-break-after: auto; }
  .viewer-pdf-question a { color: inherit; text-decoration: none; }
}
`;

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function alertHost(message) {
    if (typeof global.alert === 'function') global.alert(message);
  }

  function confirmHost(message) {
    return typeof global.confirm === 'function' ? global.confirm(message) : true;
  }

  function yieldToBrowser() {
    return new Promise(function (resolve) { global.setTimeout(resolve, 0); });
  }

  function sourceStylesHtml() {
    if (!global.document || !global.document.querySelectorAll) return '';
    var nodes = global.document.querySelectorAll('link[rel="stylesheet"], style');
    var html = '';
    for (var i = 0; i < nodes.length; i++) html += nodes[i].outerHTML + '\n';
    return html;
  }

  function documentShell(title, count, itemsHtml) {
    var sourceDoc = global.document || {};
    var baseURI = sourceDoc.baseURI || (global.location && global.location.href) || '';
    return '<!doctype html><html lang="zh-CN" data-theme="light"><head>' +
      '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      (baseURI ? '<base href="' + escapeHtml(baseURI) + '">' : '') +
      '<title>' + escapeHtml(title) + '</title>' + sourceStylesHtml() +
      '<style>' + PRINT_CSS + '</style></head><body class="viewer-pdf-body">' +
      '<div class="viewer-pdf-toolbar" role="region" aria-label="做题本打印工具栏">' +
      '<span class="viewer-pdf-toolbar-title">' + escapeHtml(title) + '</span>' +
      '<span class="viewer-pdf-toolbar-status" id="viewerPdfStatus">正在准备 ' + count + ' 道题…</span>' +
      '<button type="button" class="viewer-pdf-print-button" id="viewerPdfPrint" disabled>打印 / 保存 PDF</button>' +
      '<label class="viewer-pdf-bookmark" title="保存 PDF 后选中该文件，在浏览器内直接写入每页书签">' +
      '为 PDF 加书签<input type="file" id="viewerPdfBookmarkFile" accept="application/pdf,.pdf" hidden>' +
      '</label>' +
      '<span class="viewer-pdf-toolbar-status" id="viewerPdfBookmarkStatus"></span>' +
      '<a class="viewer-pdf-bookmark-save" id="viewerPdfBookmarkSave" hidden>没弹出下载？点这里保存</a>' +
      '<button type="button" id="viewerPdfClose">关闭</button>' +
      '<span class="viewer-pdf-toolbar-hint">打印设置：目标打印机选 <b>“另存为 PDF”</b>，纸张 A4、布局<b>横向</b>，并<b>取消勾选“页眉和页脚”</b>。' +
      '若用 Microsoft Print to PDF 等系统打印机且布局为纵向，横版页面会被旋转 90° 塞进竖纸。每题一页、不含答案，超长题自动续页。平台默认直接生成并下载带书签的 PDF；失败时才用打印导出，保存后可再点「为 PDF 加书签」手动补写。</span>' +
      '</div><main class="viewer-pdf-items" id="viewerPdfItems">' + (itemsHtml || '') + '</main></body></html>';
  }

  // 题号用 h2：后端生成 tagged PDF 时，Chromium 靠它记下每题的真实起始页。
  function questionShell(title, html, index, total) {
    return '<section class="viewer-pdf-item">' +
      '<div class="viewer-pdf-qhead"><span class="viewer-pdf-qhead-title">' + escapeHtml(title) + '</span>' +
      '<h2 class="viewer-pdf-qhead-count">第 ' + (index + 1) + ' / ' + total + ' 题</h2></div>' +
      '<div class="viewer-pdf-question">' + String(html || '') + '</div></section>';
  }

  var PRINT_LOCK_CSS = '.viewer-pdf-qhead::before,.viewer-pdf-qhead::after,' +
    '.viewer-pdf-qhead *::before,.viewer-pdf-qhead *::after{content:none !important;' +
    'display:none !important;border:0 !important;background:none !important;' +
    'box-shadow:none !important;width:0 !important;height:0 !important;}';

  /** 打印前去掉扩展插进题头或 body 的外来节点，并把隔离样式挪到最后，压过后注入的规则。 */
  function lockPrintSurface(printDoc) {
    stripForeignPrintNodes(printDoc);
    if (!printDoc || typeof printDoc.createElement !== 'function' || typeof printDoc.getElementById !== 'function') return;
    var style = printDoc.getElementById('viewerPdfPrintLock');
    if (!style) {
      style = printDoc.createElement('style');
      style.id = 'viewerPdfPrintLock';
    }
    style.textContent = PRINT_LOCK_CSS;
    var parent = printDoc.head || printDoc.documentElement;
    if (parent && parent.appendChild) parent.appendChild(style);
  }

  function stripForeignPrintNodes(printDoc) {
    if (!printDoc || typeof printDoc.querySelectorAll !== 'function') return;
    var headers = printDoc.querySelectorAll('.viewer-pdf-qhead');
    for (var i = 0; i < headers.length; i++) {
      var header = headers[i];
      if (!header.childNodes || typeof header.removeChild !== 'function') continue;
      var nodes = Array.prototype.slice.call(header.childNodes);
      for (var n = 0; n < nodes.length; n++) {
        var node = nodes[n];
        var keep = node.nodeType === 1 && node.classList &&
          (node.classList.contains('viewer-pdf-qhead-title') || node.classList.contains('viewer-pdf-qhead-count'));
        if (!keep) header.removeChild(node);
      }
    }
    if (!printDoc.body || !printDoc.body.children) return;
    var extras = Array.prototype.slice.call(printDoc.body.children);
    for (var j = 0; j < extras.length; j++) {
      var el = extras[j];
      if (el.classList && (el.classList.contains('viewer-pdf-toolbar') || el.classList.contains('viewer-pdf-items'))) continue;
      if (typeof el.remove === 'function') el.remove();
      else printDoc.body.removeChild(el);
    }
  }

  /**
   * 题干级配图默认排在文字之后，右侧浮动无法绕排；打印前把它提到最前，
   * 正文才会贴着图排。选项/表格里的图保持原位。
   */
  function hoistFigures(printDoc) {
    if (!printDoc.querySelectorAll) return;
    var questions = printDoc.querySelectorAll('.viewer-pdf-question');
    for (var i = 0; i < questions.length; i++) {
      var q = questions[i];
      var kids = Array.prototype.slice.call(q.children);
      for (var j = 0; j < kids.length; j++) {
        var el = kids[j];
        if (!el.classList || !el.classList.contains('q-image')) continue;
        if (el.parentNode !== q || q.firstChild === el) continue;
        q.insertBefore(el, q.firstChild);
      }
    }
  }

  function prepareImages(printDoc) {
    if (!printDoc.querySelectorAll) return [];
    var nodes = printDoc.querySelectorAll('.viewer-pdf-question img');
    var images = [];
    for (var i = 0; i < nodes.length; i++) {
      var img = nodes[i];
      img.setAttribute('loading', 'eager');
      img.removeAttribute('onclick');
      if (img.getAttribute('src')) images.push(img);
    }
    return images;
  }

  async function waitForResources(printDoc, images) {
    var fontReady = printDoc.fonts && printDoc.fonts.ready
      ? Promise.resolve(printDoc.fonts.ready).catch(function () {})
      : Promise.resolve();
    var imageReady = Promise.all(images.map(function (img) {
      if (img.complete) return Promise.resolve();
      return new Promise(function (resolve) {
        img.addEventListener('load', resolve, { once: true });
        img.addEventListener('error', resolve, { once: true });
      });
    }));
    var timer = null;
    var timeout = new Promise(function (resolve) {
      timer = global.setTimeout(resolve, RESOURCE_TIMEOUT_MS);
    });
    await Promise.race([Promise.all([fontReady, imageReady]), timeout]);
    global.clearTimeout(timer);
    return images.filter(function (img) { return !img.complete || img.naturalWidth === 0; }).length;
  }

  // 打印页内容区：A4 横版 297x210mm 去掉 @page 的 14mm/12mm 页边距
  var PAGE_WIDTH_MM = 269;
  var PAGE_HEIGHT_MM = 186;
  // 书签在浏览器内写入：pdf-lib 与本文件同目录，丢失时回退 CDN
  var PDFLIB_FILE = 'pdf-lib.min.js';
  var PDFLIB_CDN = 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js';
  var SCRIPT_LOAD_TIMEOUT_MS = 8000;
  // pdf-export.js 自身所在目录：独立端口是 vendor/viewer-common/，平台是 /banks/common/
  var SCRIPT_BASE = (function () {
    var script = global.document && global.document.currentScript;
    if (!script || !script.src) return '';
    return script.src.replace(/[?#].*$/, '').replace(/[^/]*$/, '');
  })();

  /**
   * 浏览器打印接口不暴露“总共分了多少页”，书签要标页码只能自己量：
   * 屏幕预览与打印共用同一套 mm 尺寸（297x210 减页边距），按外观高度除以单页
   * 可用高度即可推出每题占几页，再逐题累加得到起始页码。
   */
  function measurePrintPage(printDoc) {
    if (!printDoc || !printDoc.body || typeof printDoc.createElement !== 'function') return null;
    var probe = printDoc.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:absolute;left:-10000px;top:0;visibility:hidden;' +
      'width:' + PAGE_WIDTH_MM + 'mm;height:' + PAGE_HEIGHT_MM + 'mm;';
    printDoc.body.appendChild(probe);
    var rect = typeof probe.getBoundingClientRect === 'function' ? probe.getBoundingClientRect() : null;
    printDoc.body.removeChild(probe);
    return rect && rect.height ? { width: rect.width, height: rect.height } : null;
  }

  /** 题目页在屏幕上是 297x210mm 加内边距，减掉内边距才是正文实际高度。 */
  function itemContentHeight(printDoc, item) {
    if (!item || typeof item.getBoundingClientRect !== 'function') return 0;
    var height = item.getBoundingClientRect().height || 0;
    var view = printDoc.defaultView || global;
    if (view && typeof view.getComputedStyle === 'function') {
      var style = view.getComputedStyle(item);
      height -= (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
    }
    return height > 0 ? height : 0;
  }

  /**
   * 每题起新页：量一遍版面高度，得到每题占几页。
   * PDF 书签的页码就靠这份映射。这里只按连续高度估算，break-inside: avoid
   * 的内容块会把整块挤到下一页、留下页尾空白，实际页数可能比估算多；
   * 注入书签时会用实际 PDF 页数核对，对不上就整份降级为通用页码。
   */
  function measureWorkbook(printDoc, items) {
    var nodes = typeof items.querySelectorAll === 'function' ? items.querySelectorAll('.viewer-pdf-item') : [];
    var pageBox = measurePrintPage(printDoc);
    var spans = [];
    for (var i = 0; i < nodes.length; i++) {
      spans.push(pageBox
        ? Math.max(1, Math.ceil((itemContentHeight(printDoc, nodes[i]) - 0.5) / pageBox.height))
        : 1);
    }
    return { nodes: nodes, pageBox: pageBox, spans: spans };
  }

  function buildEntries(layout) {
    var entries = [];
    var page = 1;
    for (var i = 0; i < layout.nodes.length; i++) {
      entries.push({ index: i + 1, page: page, span: layout.spans[i] });
      page += layout.spans[i];
    }
    return entries;
  }

  /** 书签标题：一页一条，只标题号；续页标「续 n」。 */
  function buildPageTitles(entries) {
    var titles = [];
    for (var i = 0; i < entries.length; i++) {
      var entry = entries[i];
      for (var s = 0; s < entry.span; s++) {
        titles.push(s === 0 ? '第 ' + entry.index + ' 题' : '第 ' + entry.index + ' 题（续 ' + (s + 1) + '）');
      }
    }
    return titles;
  }

  function loadScript(url) {
    return new Promise(function (resolve, reject) {
      var doc = global.document;
      if (!doc || typeof doc.createElement !== 'function') {
        reject(new Error('当前环境不支持加载脚本'));
        return;
      }
      var settled = false;
      var timer = null;
      function finish(error) {
        if (settled) return;
        settled = true;
        global.clearTimeout(timer);
        if (error) reject(error);
        else resolve();
      }
      var script = doc.createElement('script');
      script.src = url;
      script.async = true;
      script.onload = function () { finish(null); };
      script.onerror = function () { finish(new Error('无法加载 ' + url)); };
      // CDN 卡住时不能无限等，超时就换下一个地址
      timer = global.setTimeout(function () { finish(new Error(url + ' 加载超时')); }, SCRIPT_LOAD_TIMEOUT_MS);
      (doc.head || doc.body || doc.documentElement).appendChild(script);
    });
  }

  var pdfLibPromise = null;

  /** 惰性加载 pdf-lib：先本地目录，不行再走 CDN（国内 CDN 时好时坏）。 */
  function loadPdfLib() {
    if (global.PDFLib) return Promise.resolve(global.PDFLib);
    if (pdfLibPromise) return pdfLibPromise;
    var urls = [];
    if (SCRIPT_BASE) urls.push(SCRIPT_BASE + PDFLIB_FILE);
    urls.push(PDFLIB_CDN);
    pdfLibPromise = (async function () {
      var lastError = null;
      for (var i = 0; i < urls.length; i++) {
        try {
          await loadScript(urls[i]);
          if (global.PDFLib) return global.PDFLib;
          lastError = new Error(urls[i] + ' 未暴露 PDFLib');
        } catch (error) {
          lastError = error;
        }
      }
      pdfLibPromise = null;
      throw lastError || new Error('书签组件未加载');
    })();
    return pdfLibPromise;
  }

  /** 页数对不上时的通用标题：题号页码已不可信，只保留能跳对的页。 */
  function genericPageTitles(count) {
    var titles = [];
    for (var i = 0; i < count; i++) titles.push('第 ' + (i + 1) + ' 页');
    return titles;
  }

  /**
   * 把原 PDF 每页写成一条可点击跳转的书签（目录树 /Outlines）。
   * 实际页数与预览推算对不上（不可拆分内容块会强制换页）时，题号页码必然错位，
   * 整份降级为「第 N 页」；宁可只标页，也不写入会跳错题的书签。
   */
  async function injectBookmarks(file, titles) {
    var PDFLib = await loadPdfLib();
    var doc = await PDFLib.PDFDocument.load(new Uint8Array(await file.arrayBuffer()), {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    var pages = doc.getPages();
    if (!pages.length) throw new Error('这份 PDF 没有页面');
    var mismatch = pages.length !== titles.length;
    var pageTitles = mismatch ? genericPageTitles(pages.length) : titles;
    var name = PDFLib.PDFName.of;
    var context = doc.context;
    var items = [];
    for (var i = 0; i < pages.length; i++) {
      var dict = context.obj({});
      dict.set(name('Title'), PDFLib.PDFHexString.fromText(pageTitles[i] || '第 ' + (i + 1) + ' 页'));
      // /Fit 整页适配：比 /XYZ 无缩放更不容易出现只露半页的跳转
      dict.set(name('Dest'), context.obj([pages[i].ref, name('Fit')]));
      items.push({ dict: dict, ref: context.register(dict) });
    }
    var outlines = context.obj({});
    var outlinesRef = context.register(outlines);
    for (var j = 0; j < items.length; j++) {
      items[j].dict.set(name('Parent'), outlinesRef);
      if (j > 0) items[j].dict.set(name('Prev'), items[j - 1].ref);
      if (j < items.length - 1) items[j].dict.set(name('Next'), items[j + 1].ref);
    }
    outlines.set(name('Type'), name('Outlines'));
    outlines.set(name('First'), items[0].ref);
    outlines.set(name('Last'), items[items.length - 1].ref);
    outlines.set(name('Count'), PDFLib.PDFNumber.of(items.length));
    // PageMode=UseOutlines：打开 PDF 时书签栏直接展开
    doc.catalog.set(name('Outlines'), outlinesRef);
    doc.catalog.set(name('PageMode'), name('UseOutlines'));
    return {
      bytes: await doc.save(),
      pageCount: pages.length,
      expectedPageCount: titles.length,
      mismatch: mismatch,
    };
  }

  function setToolbarStatus(el, text, isError) {
    if (!el) return;
    el.textContent = text;
    if (!el.classList) return;
    if (isError) el.classList.add('is-error');
    else el.classList.remove('is-error');
  }

  // 工具栏兜底链接指向的 Blob URL。链接可能一直挂着，不能定时 revoke 变成死链；
  // 下次导出或打印窗口关闭时释放，既不泄漏也不会让可见链接失效。
  var activeDownloadUrl = null;

  function releaseDownloadUrl() {
    if (!activeDownloadUrl) return;
    var url = activeDownloadUrl;
    activeDownloadUrl = null;
    try {
      global.URL.revokeObjectURL(url);
    } catch (error) {
      // 环境不支持 revoke 时忽略：URL 已不再被引用，交给页面回收
    }
  }

  function canAutoDownload() {
    return !!(global.location && global.location.pathname.indexOf('/banks/') === 0);
  }

  var HOST_STATUS_ID = 'viewerPdfHostStatus';

  /** 自动下载不弹窗，生成可能要几十秒；在当前页留一条状态，结束或失败就撤掉。 */
  function setHostStatus(doc, text) {
    if (!doc || typeof doc.getElementById !== 'function' || typeof doc.createElement !== 'function') return;
    var el = doc.getElementById(HOST_STATUS_ID);
    if (!text) {
      if (el && typeof el.remove === 'function') el.remove();
      else if (el && el.parentNode && typeof el.parentNode.removeChild === 'function') el.parentNode.removeChild(el);
      return;
    }
    if (!el) {
      el = doc.createElement('div');
      el.id = HOST_STATUS_ID;
      el.setAttribute('role', 'status');
      el.style.cssText = 'position:fixed;z-index:2147483646;right:16px;bottom:16px;max-width:min(320px,calc(100vw - 32px));' +
        'padding:10px 14px;border-radius:8px;background:#111827;color:#fff;pointer-events:none;' +
        'font:14px/1.5 "Microsoft YaHei","PingFang SC",sans-serif;box-shadow:0 8px 24px rgb(0 0 0 / 28%);';
      if (doc.body && typeof doc.body.appendChild === 'function') doc.body.appendChild(el);
    }
    el.textContent = text;
  }

  /**
   * 自动下载路径不在本地排版：直接把题目 HTML 拼进打印壳交给后端，
   * 等字体题图、DOM 调整、量页和书签都由后端在同一次 Chromium 渲染里完成。
   */
  function buildWorkbookHtml(options, questions, title) {
    var items = [];
    for (var i = 0; i < questions.length; i++) {
      items.push(questionShell(title, options.renderQuestion(questions[i], i), i, questions.length));
    }
    return documentShell(title, questions.length, items.join(''));
  }

  async function downloadWorkbookPdf(html, title, doc, manualLink) {
    var response = await global.fetch('/api/study/workbook-export.pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: title,
        html: html,
        filename: title + '-带书签.pdf',
      }),
    });
    if (!response.ok) throw new Error('PDF 生成接口返回 ' + response.status);
    var blob = await response.blob();
    downloadBlob(doc, blob, title + '-带书签.pdf', manualLink);
    return blob.size;
  }

  function downloadBlob(printDoc, blob, filename, manualLink) {
    releaseDownloadUrl();
    var url = global.URL.createObjectURL(blob);
    activeDownloadUrl = url;
    var link = printDoc.createElement('a');
    link.href = url;
    link.download = filename;
    printDoc.body.appendChild(link);
    link.click();
    printDoc.body.removeChild(link);
    // 自动下载被浏览器拦掉时，工具栏留一个可点的链接兜底
    if (manualLink) {
      manualLink.href = url;
      manualLink.download = filename;
      manualLink.hidden = false;
    }
  }

  function wireBookmarkInput(printDoc, input, statusEl, titles) {
    var label = input.parentNode;
    var saveLink = printDoc.getElementById('viewerPdfBookmarkSave');
    input.onchange = function () {
      var file = input.files && input.files[0];
      if (!file) return;
      input.disabled = true;
      // 旧兜底链接已隐藏，它引用的 Blob URL 也不再需要
      if (saveLink) saveLink.hidden = true;
      releaseDownloadUrl();
      if (label && label.classList) label.classList.add('is-busy');
      setToolbarStatus(statusEl, '正在为 ' + file.name + ' 写入 ' + titles.length +
        ' 条书签…（首次要加载书签组件，PDF 较大时需等几秒）', false);
      return injectBookmarks(file, titles).then(function (result) {
        var name = file.name.replace(/\.pdf$/i, '') + '-带书签.pdf';
        downloadBlob(printDoc, new Blob([result.bytes], { type: 'application/pdf' }), name, saveLink);
        var kb = Math.max(1, Math.round(result.bytes.byteLength / 1024));
        setToolbarStatus(statusEl, result.mismatch
          ? '实际 ' + result.pageCount + ' 页，预览推算 ' + result.expectedPageCount +
            ' 页：已降级为通用页码书签（第 1 页…第 ' + result.pageCount +
            ' 页），不再标题目号，避免跳错页。'
          : '完成：' + result.pageCount + ' 条书签已写入 ' + name + '（' + kb + ' KB），并交给浏览器下载。' +
            '没看到文件就到下载列表里找，或点右侧「没弹出下载」链接再存一次。', result.mismatch);
      }).catch(function (error) {
        setToolbarStatus(statusEl, '写入书签失败：' + (error && error.message ? error.message : String(error)), true);
      }).then(function () {
        input.disabled = false;
        input.value = '';
        if (label && label.classList) label.classList.remove('is-busy');
      });
    };
  }

  /**
   * 把题目排版进打印预览窗：渲染题目、等待字体题图、量出每题页数。
   * isClosed 用于预览窗中途被用户关闭；返回 null 表示已中止。
   * 仅打印预览/手动补书签路径使用；自动下载路径由后端排版，不走这里。
   */
  async function renderWorkbookDoc(printDoc, options, questions, title, isClosed) {
    var items = printDoc.getElementById('viewerPdfItems');
    var status = printDoc.getElementById('viewerPdfStatus');
    var html = [];
    for (var i = 0; i < questions.length; i++) {
      if (isClosed && isClosed()) return null;
      var rendered = options.renderQuestion(questions[i], i);
      html.push(questionShell(title, rendered, i, questions.length));
      if ((i + 1) % RENDER_CHUNK_SIZE === 0 || i === questions.length - 1) {
        items.insertAdjacentHTML('beforeend', html.join(''));
        html = [];
        status.textContent = '正在排版 ' + (i + 1) + ' / ' + questions.length + ' 题…';
        await yieldToBrowser();
      }
    }
    hoistFigures(printDoc);
    var images = prepareImages(printDoc);
    status.textContent = images.length ? '正在等待字体与 ' + images.length + ' 张题图加载…' : '正在等待字体加载…';
    var failedImages = await waitForResources(printDoc, images);
    var layout = measureWorkbook(printDoc, items);
    return { pageTitles: buildPageTitles(buildEntries(layout)), failedImages: failedImages };
  }

  /**
   * Open a printable workbook. The popup is created before the first await so
   * browsers still treat it as part of the user's click gesture.
   *
   * 平台 /banks/* 优先走静默路径：本地不排版，直接把拼好的题目 HTML 交给后端，
   * 由后端一次 Chromium 渲染完成等图、量页并返回带书签 PDF，全程不弹任何窗口；
   * 接口失败才回退到打印预览窗（本地排版、量页，供手动补书签与打印）。
   */
  async function open(options) {
    options = options || {};
    var questions = Array.isArray(options.questions) ? options.questions.slice() : [];
    var title = String(options.title || '题库做题本');
    if (!questions.length) {
      alertHost('当前没有可导出的题目，请先调整筛选条件。');
      return false;
    }
    if (typeof options.renderQuestion !== 'function') {
      alertHost('导出组件缺少题目渲染器。');
      return false;
    }
    var threshold = Number(options.confirmAbove) > 0 ? Number(options.confirmAbove) : LARGE_BATCH_THRESHOLD;
    if (questions.length > threshold && !confirmHost(
      '当前共 ' + questions.length + ' 道题，预计至少生成 ' + questions.length + ' 页 PDF（超长题会续页）。继续吗？'
    )) return false;

    var autoError = null;
    if (options.autoDownload !== false && canAutoDownload()) {
      setHostStatus(global.document, '正在生成 ' + questions.length + ' 道题的 PDF…');
      try {
        await downloadWorkbookPdf(buildWorkbookHtml(options, questions, title), title, global.document, null);
        return true;
      } catch (error) {
        autoError = error;
      } finally {
        setHostStatus(global.document, '');
      }
    }

    var printWindow = global.open('', '_blank');
    if (!printWindow) {
      alertHost('浏览器拦截了打印窗口。请允许本站打开弹窗后重试。');
      return false;
    }

    var status = null;
    try {
      var printDoc = printWindow.document;
      printDoc.open();
      printDoc.write(documentShell(title, questions.length));
      printDoc.close();
      printDoc.title = title;

      status = printDoc.getElementById('viewerPdfStatus');
      var printButton = printDoc.getElementById('viewerPdfPrint');
      var bookmarkInput = printDoc.getElementById('viewerPdfBookmarkFile');
      var bookmarkStatus = printDoc.getElementById('viewerPdfBookmarkStatus');
      var closeButton = printDoc.getElementById('viewerPdfClose');
      printButton.onclick = function () {
        lockPrintSurface(printDoc);
        printWindow.focus();
        printWindow.print();
      };
      closeButton.onclick = function () { releaseDownloadUrl(); printWindow.close(); };
      if (typeof printWindow.addEventListener === 'function') {
        printWindow.addEventListener('pagehide', releaseDownloadUrl);
        printWindow.addEventListener('beforeprint', function () { lockPrintSurface(printDoc); });
      }

      var preview = await renderWorkbookDoc(printDoc, options, questions, title, function () {
        return printWindow.closed;
      });
      if (!preview) return false;
      if (bookmarkInput) wireBookmarkInput(printDoc, bookmarkInput, bookmarkStatus, preview.pageTitles);
      printButton.disabled = false;
      if (printWindow.closed) return false;
      if (preview.failedImages) {
        status.textContent = preview.failedImages + ' 张题图未加载成功。请检查预览，勿直接导出缺图 PDF。';
        status.classList.add('is-error');
        alertHost('有 ' + preview.failedImages + ' 张题图未加载成功，已暂停自动打印。请检查网络或刷新打印窗口后重试。');
        return false;
      }

      status.textContent = '已准备好 ' + questions.length + ' 道题，可选择“另存为 PDF”。';
      if (autoError) {
        status.textContent = '自动生成失败，已改用打印导出：' +
          (autoError && autoError.message ? autoError.message : String(autoError));
      }
      if (options.autoPrint === false) return true;
      await yieldToBrowser();
      lockPrintSurface(printDoc);
      printWindow.focus();
      printWindow.print();
      return true;
    } catch (error) {
      if (status) {
        status.textContent = '排版失败：' + (error && error.message ? error.message : String(error));
        status.classList.add('is-error');
      }
      alertHost('生成做题本失败：' + (error && error.message ? error.message : String(error)));
      return false;
    }
  }

  global.ViewerPdfExport = {
    open: open,
    _bookmarkTitles: buildPageTitles,
    _injectBookmarks: injectBookmarks,
  };
})(typeof window !== 'undefined' ? window : globalThis);
