// A small markdown renderer for the detail panel. No dependency, no build
// step. HTML is escaped first, then a line-based block pass (fences, headings,
// lists, hr, blockquotes, paragraphs) wraps it, and an inline pass handles
// code / links / bold / italic.
import {isWebURL} from "./util.js";

function esc(s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }

function quoteAttr(s) { return s.replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }

// [text](url "title"): the URL may hold balanced parentheses, two deep; the title is dropped.
var LINK = /\[([^\]]+)\]\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))+?)(?:\s+(?:"[^"]*"|'[^']*'|\([^()]*\)))?\s*\)/g;

function mdFmt(t, hold, unhold) {
  t = t.replace(LINK, function(m, txt, url) {
    if (isWebURL(url)) return hold("<a href='" + quoteAttr(unhold(url)) + "' target='_blank' rel='noopener'>") + txt + "</a>";
    var tm = url.match(/(?:^|\/)0*(\d+)-[^/)]*\.md/);
    if (tm) return "<a class='xlink' data-goto='" + tm[1] + "'>" + txt + "</a>";
    return "<span class='xlink'>" + txt + "</span>";
  });
  t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  t = t.replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
  return t;
}

// Protect code spans as placeholders before emphasis, so bold can WRAP an
// inline-code span, and a * inside code (Go pointer types) is never italicised.
// Backslash escapes are protected the same way. `s` is already escaped, so an
// entity written in the source arrives as &amp;lt; and a <br /> as &lt;br /&gt;.
function mdInline(s) {
  var held = [];
  function hold(html, src) { held.push({html: html, src: src}); return "\x00" + (held.length - 1) + "\x00"; }
  function restore(t, key) { return t.replace(/\x00(\d+)\x00/g, function(m, i) { return held[i][key]; }); }
  s = s.replace(/\\(&amp;|&lt;|&gt;|[!-\/:-@\[-`{-~])|`([^`]+)`/g, function(m, ch, code) {
    return ch === undefined ? hold("<code>" + code + "</code>", m) : hold(ch, ch);
  });
  s = s.replace(/&amp;(lt|gt|amp);/g, "&$1;").replace(/&lt;br ?\/?&gt;/g, "<br>");
  s = mdFmt(s, hold, function(url) { return restore(url, "src"); });
  return restore(s, "html");
}

export function mdToHtml(src) {
  if (!src) return "<p class='muted'>(no body)</p>";
  var lines = src.replace(/\x00/g, "\uFFFD").split("\n"), out = [], para = [], list = null, inCode = false, code = [];
  function fp() { if (para.length) { out.push("<p>" + mdInline(esc(para.join(" "))) + "</p>"); para = []; } }
  function fl() { if (list) { out.push("</" + list + ">"); list = null; } }
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i], t = line.replace(/^\s+/, "");
    if (t.indexOf("```") === 0) {
      if (inCode) { out.push("<pre><code>" + esc(code.join("\n")) + "</code></pre>"); inCode = false; code = []; }
      else { fp(); fl(); inCode = true; code = []; }
      continue;
    }
    if (inCode) { code.push(line); continue; }
    if (t === "") { fp(); fl(); continue; }
    var h = t.match(/^(#{1,6})\s+(.*)$/);
    if (h) { fp(); fl(); var lv = h[1].length; out.push("<h" + lv + ">" + mdInline(esc(h[2])) + "</h" + lv + ">"); continue; }
    if (/^(---+|\*\*\*+|___+)$/.test(t)) { fp(); fl(); out.push("<hr>"); continue; }
    var li = t.match(/^([-*+]|\d+\.)\s+(.*)$/);
    if (li) { fp(); var ty = /\d/.test(li[1]) ? "ol" : "ul"; if (list && list !== ty) fl(); if (!list) { out.push("<" + ty + ">"); list = ty; } var tk = li[2].match(/^\[( |x|X)\]\s+(.*)$/); out.push(tk ? "<li class='task'><input type='checkbox' disabled" + (tk[1] === " " ? "" : " checked") + "> " + mdInline(esc(tk[2])) + "</li>" : "<li>" + mdInline(esc(li[2])) + "</li>"); continue; }
    var bq = t.match(/^>\s?(.*)$/);
    if (bq) { fp(); fl(); out.push("<blockquote>" + mdInline(esc(bq[1])) + "</blockquote>"); continue; }
    if (list) fl();
    para.push(t);
  }
  if (inCode) out.push("<pre><code>" + esc(code.join("\n")) + "</code></pre>");
  fp(); fl();
  return out.join("\n");
}
