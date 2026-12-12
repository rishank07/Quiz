#!/usr/bin/env python3
"""Build the existing site for Pages Free without modifying source content.

Run from the repository root: python3 tools/build-cloudflare-pages.py
Cloudflare build output directory: cloudflare-dist
Only Python's standard library is required to build the static assets.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from urllib.parse import quote, unquote, urljoin, urlsplit

ROOT = Path(__file__).resolve().parents[1]
LIMIT = 25 * 1024 * 1024
INDEX_TARGET = 8 * 1024 * 1024
PDF_CHUNK = 1024 * 1024
MARKER = ".examfusion-cloudflare-build"
PRIVATE_ROOTS = {".github", "tools", "audits", "cloudflare", "deploy", "functions"}
PRIVATE_FILES = {"AGENTS.md", "README.md", "CLOUDFLARE_SETUP.md", "CNAME", ".gitignore", ".nojekyll"}


def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def digest(data):
    return hashlib.sha256(data).hexdigest()


def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    if isinstance(data, str):
        data = data.encode("utf-8")
    path.write_bytes(data)


def read_index(text):
    match = re.search(r"window\.(\w+)\s*=", text)
    if not match:
        raise ValueError("Large JS file is not a supported search index")
    rhs = text[match.end():]
    appending = re.match(r"\s*\(window\." + re.escape(match.group(1)) + r"\s*\|\|\s*\[\]\)\.concat\(", rhs)
    begin = match.end() + (appending.end() if appending else len(rhs) - len(rhs.lstrip()))
    groups, consumed = json.JSONDecoder().raw_decode(text[begin:])
    if not isinstance(groups, list) or text[begin + consumed:].strip() not in {";", ");"}:
        raise ValueError("Unexpected search-index format; refusing to discard JavaScript")
    return match.group(1), bool(appending), groups


def split_group(group):
    encoded = compact(group).encode()
    if len(encoded) <= INDEX_TARGET - 1024:
        yield group
        return
    snippets = group.get("x")
    if not isinstance(snippets, list) or len(snippets) < 2:
        raise ValueError("One search record exceeds the part size limit")
    middle = len(snippets) // 2
    for lo, hi in ((0, middle), (middle, len(snippets))):
        child = dict(group)
        child["x"] = snippets[lo:hi]
        if isinstance(group.get("a"), list) and len(group["a"]) == len(snippets):
            child["a"] = group["a"][lo:hi]
        yield from split_group(child)


def build_index(relative, raw, output):
    name, append, original = read_index(raw.decode("utf-8"))
    folder = Path("_cf-assets") / digest(raw)[:24]
    parts, batch, size = [], [], 0
    prefix = f"window.{name}=window.{name}||[];\nwindow.{name}.push.apply(window.{name},"

    def flush():
        nonlocal batch, size
        if not batch:
            return
        target = folder / f"part-{len(parts):04d}.js"
        write(output / target, prefix + "[" + ",".join(batch) + "]);\n")
        parts.append("/" + target.as_posix())
        batch, size = [], 0

    for group in original:
        for fragment in split_group(group):
            encoded = compact(fragment)
            encoded_size = len(encoded.encode()) + 1
            if batch and size + encoded_size > INDEX_TARGET:
                flush()
            batch.append(encoded)
            size += encoded_size
    flush()
    initial = f"(window.{name}||[])" if append else "[]"
    bootstrap = (f"window.{name}={initial};\n"
                 "if(typeof importScripts!==\"function\")throw new Error(\"Use the search part loader\");\n"
                 f"importScripts.apply(null,{compact(parts)});\n")
    write(output / relative, bootstrap)
    return {"parts": parts, "global": name, "groups": len(original),
            "snippets": sum(len(g.get("x", [])) for g in original), "sha256": digest(raw)}


def build_pdf(relative, raw, output):
    folder = Path("_cf-assets") / digest(raw)[:24]
    parts = []
    check = hashlib.sha256()
    for number, begin in enumerate(range(0, len(raw), PDF_CHUNK)):
        target = folder / f"part-{number:04d}.bin"
        block = raw[begin:begin + PDF_CHUNK]
        write(output / target, block)
        check.update((output / target).read_bytes())
        parts.append("/" + target.as_posix())
    if check.hexdigest() != digest(raw):
        raise ValueError("PDF byte verification failed")
    asset = {"parts": parts, "chunkSize": PDF_CHUNK, "length": len(raw),
             "filename": relative.name, "sha256": digest(raw)}
    optimized = compact_pdf_page_tree(raw)
    if optimized is not None:
        # All image/content streams and original bytes stay untouched. Only the
        # last part(s) change: an incremental PDF update puts page dictionaries
        # together so PDF.js need not fetch every scanned page to check the last.
        unchanged = len(raw) // PDF_CHUNK
        viewer_parts = parts[:unchanged]
        viewer_folder = Path("_cf-assets") / digest(optimized)[:24]
        for number, begin in enumerate(range(unchanged * PDF_CHUNK, len(optimized), PDF_CHUNK), unchanged):
            target = viewer_folder / f"part-{number:04d}.bin"
            write(output / target, optimized[begin:begin + PDF_CHUNK])
            viewer_parts.append("/" + target.as_posix())
        asset["viewer"] = {"parts": viewer_parts, "chunkSize": PDF_CHUNK,
                           "length": len(optimized), "filename": relative.name,
                           "sha256": digest(optimized)}
    return asset


def compact_pdf_page_tree(raw):
    """Append metadata for classic PDFs with a flat, uncompressed page tree.

    A flat /Kids array makes PDF.js read every leaf before its first paint.
    Reparenting identical page dictionaries into counted groups avoids that
    scan. Unsupported/encrypted/incremental PDFs retain the original delivery.
    No image, font, content stream, page order or inherited resource is changed.
    """
    end = re.search(rb"startxref\s+(\d+)\s+%%EOF\s*$", raw[-4096:])
    if not end:
        return None
    previous = int(end[1])
    table = re.match(rb"xref\s+0\s+(\d+)\s*\r?\n", raw[previous:])
    if not table:
        return None
    size = int(table[1])
    lines = raw[previous + table.end():].splitlines()
    if len(lines) < size or any(not re.fullmatch(rb"\d{10} \d{5} [nf] ?", line) for line in lines[:size]):
        return None
    trailer = re.match(rb"\s*trailer\s*<<(.*?)>>\s*startxref", b"\n".join(lines[size:]), re.S)
    if not trailer or re.search(rb"/(?:Encrypt|Prev|XRefStm)\b", trailer[1]):
        return None
    root = re.search(rb"/Root\s+(\d+)\s+0\s+R\b", trailer[1])
    if not root:
        return None

    def object_body(number):
        if number <= 0 or number >= size or not lines[number].endswith((b" n", b" n ")):
            return None
        offset = int(lines[number][:10])
        obj = re.compile(str(number).encode() + rb"\s+0\s+obj\s*(<<.*?>>)\s*endobj", re.S).match(raw, offset)
        return obj[1] if obj else None

    catalog = object_body(int(root[1]))
    pages_ref = re.search(rb"/Pages\s+(\d+)\s+0\s+R\b", catalog or b"")
    if not pages_ref:
        return None
    pages_number = int(pages_ref[1])
    pages_body = object_body(pages_number)
    kids = re.search(rb"/Kids\s*\[([^\]]*)\]", pages_body or b"")
    count = re.search(rb"/Count\s+(\d+)\b", pages_body or b"")
    if not kids or not count:
        return None
    refs = re.findall(rb"(\d+)\s+0\s+R\b", kids[1])
    if len(refs) < 32 or len(refs) != int(count[1]) or re.sub(rb"\d+\s+0\s+R\b|\s+", b"", kids[1]):
        return None
    leaves = []
    parent = rb"/Parent\s+" + str(pages_number).encode() + rb"\s+0\s+R\b"
    for ref in refs:
        body = object_body(int(ref))
        if not body or not re.search(rb"/Type\s*/Page\b", body) or len(re.findall(parent, body)) != 1:
            return None
        leaves.append((int(ref), body))

    group_size = 16
    groups = [leaves[i:i + group_size] for i in range(0, len(leaves), group_size)]
    objects = []
    for index, group in enumerate(groups):
        number = size + index
        replacement = b"/Parent " + str(number).encode() + b" 0 R"
        objects.extend((ref, re.sub(parent, replacement, body)) for ref, body in group)
        children = b" ".join(str(ref).encode() + b" 0 R" for ref, _ in group)
        objects.append((number, b"<< /Type /Pages /Parent " + str(pages_number).encode() +
                        b" 0 R /Count " + str(len(group)).encode() + b" /Kids [" + children + b"] >>"))
    children = b" ".join(str(size + i).encode() + b" 0 R" for i in range(len(groups)))
    objects.append((pages_number, pages_body[:kids.start()] + b"/Kids [" + children + b"]" + pages_body[kids.end():]))
    suffix, offsets = bytearray(b"\n"), {}
    for number, body in objects:
        offsets[number] = len(raw) + len(suffix)
        suffix.extend(str(number).encode() + b" 0 obj\n" + body + b"\nendobj\n")
    xref = len(raw) + len(suffix)
    suffix.extend(b"xref\n0 1\n0000000000 65535 f \n")
    numbers = sorted(offsets)
    while numbers:
        batch = [numbers.pop(0)]
        while numbers and numbers[0] == batch[-1] + 1:
            batch.append(numbers.pop(0))
        suffix.extend(f"{batch[0]} {len(batch)}\n".encode())
        for number in batch:
            suffix.extend(f"{offsets[number]:010d} 00000 n \n".encode())
    updated = re.sub(rb"/Size\s+\d+\b", b"/Size " + str(size + len(groups)).encode(), trailer[1])
    suffix.extend(b"trailer\n<<" + updated + b" /Prev " + str(previous).encode() +
                  b" >>\nstartxref\n" + str(xref).encode() + b"\n%%EOF\n")
    return raw + suffix


def inject_route_compatibility(path, relative, quiz_style_url=None, rapid_script_url=None,
                               curated=None, practice_navigation=None):
    # Pages removes .html from URLs. Restore the existing URL in history before
    # app scripts read it, so saved routes, back navigation and deep links agree.
    # This is a history update, not a network redirect.
    source = path.read_text(encoding="utf-8")
    if relative.name == "404.html":
        return
    canonical = quote("/" + relative.as_posix(), safe="/")
    preserve_root = "if(location.pathname==='/' )return;" if relative.as_posix() == "index.html" else ""
    script = ("<script id=\"efp-pages-route\">(function(){" + preserve_root +
              "var p=" + compact(canonical) + ";if(location.pathname!==p)history.replaceState(" +
              "history.state,'',p+location.search+location.hash)})();</script>")
    match = re.search(r"<head\b[^>]*>", source, re.I)
    if match:
        source = source[:match.end()] + script + source[match.end():]
    else:
        # Some existing content documents omit an explicit head tag.
        source = script + source
    if practice_navigation and relative.parts[0] == "Original Practice":
        tag = '<script id="efp-practice-navigation">' + practice_navigation + '</script>'
        source, count = re.subn(r'</head\s*>', lambda m: tag + m[0], source, count=1, flags=re.I)
        if count != 1:
            raise ValueError("Missing Original Practice head: " + relative.as_posix())
    if quiz_style_url:
        # A direct content-versioned stylesheet also updates browsers whose
        # cached page loaders still request an older quiz asset URL.
        link = '<link id="efp-quiz-score-style" data-efp-current-quiz-frame rel="stylesheet" href="' + quiz_style_url + '">'
        current = re.search(r'<link\b(?=[^>]*\bid=["\']efp-quiz-score-style["\'])[^>]*>', source, re.I)
        if current:
            source = source[:current.start()] + link + source[current.end():]
        else:
            closing = re.search(r'</head\s*>', source, re.I)
            if closing:
                source = source[:closing.start()] + link + source[closing.start():]
            else:
                source = link + source
    if rapid_script_url:
        # Direct quiz visits may have no controlling service worker yet.
        # A content-addressed URL also bypasses old HTTP/CDN script copies.
        source = re.sub(r"(?<=src=[\"'])(?:[^\"']*/)?rapid-practice-deeplink\.js(?:\?[^\"']*)?(?=[\"'])",
                        lambda _: rapid_script_url, source)
    if curated is not None:
        # Keep the authored master-data immutable. Each quiz receives only its
        # own fixed options before DOMContentLoaded, without an extra request.
        match = re.search(r'<script[^>]*id=["\']master-data["\'][^>]*>([\s\S]*?)</script>', source)
        if not match:
            raise ValueError("Missing CA master-data: " + relative.as_posix())
        data = json.loads(match[1])
        def sections(value):
            if isinstance(value, list):
                return value
            return [section for child in value.values() for section in sections(child)]
        cards = {f"{si}-{qi}": q for si, section in enumerate(sections(data)) for qi, q in enumerate(section["questions"])}
        for key, entry in curated.items():
            card = cards.get(key)
            if card is None or entry["source"] != {"q": card["q"], "a": card["a"]}:
                raise ValueError("Stale CA curation: " + relative.as_posix() + " " + key)
        payload = compact(curated).replace("<", "\\u003c")
        tag = '<script type="application/json" id="efp-ca-curated-options">' + payload + '</script>'
        source = re.sub(r'<script\b[^>]*\bid=[\"\']efp-ca-curated-options[\"\'][^>]*>[\s\S]*?</script>', '', source)
        source = source.replace('</body>', tag + '</body>', 1)
        if tag not in source:
            raise ValueError("Cannot inject CA curation: " + relative.as_posix())
    path.write_text(source, encoding="utf-8")



def pdf_reader_routes():
    """Keep indexed PDF addresses attached to their existing document IDs."""
    name, append, documents = read_index((ROOT / "Crux-Tricks/crux-manifest.js").read_text(encoding="utf-8"))
    if name != "EF_CRUX_DOCS" or append:
        raise ValueError("Unsupported PDF document manifest")
    routes = {}
    for document in documents:
        url = urlsplit(urljoin("https://examfusionprep.com/Crux-Tricks/", document["pdf"]))
        if url.netloc != "examfusionprep.com":
            continue
        path = unquote(url.path)
        reader = "/Crux-Tricks/viewer?id=" + quote(document["id"], safe="")
        if path in routes and routes[path]["reader"] != reader:
            raise ValueError("One PDF has multiple reader IDs: " + path)
        routes[path] = {"reader": reader}
    return routes


def publish_versioned_script(output, filename, basename, source_url, pages):
    # A new path bypasses older service workers that ignore query strings.
    script = (output / filename).read_bytes()
    script_url = f"/_cf-assets/{basename}-{digest(script)[:16]}.js"
    pattern = r'(?<=src=")' + re.escape(source_url) + r'(?:\?[^"]*)?(?=")'
    for name in pages:
        page = output / name
        updated, count = re.subn(pattern, script_url, page.read_text(encoding="utf-8"))
        if count != 1:
            raise ValueError(f"{name} must reference one {filename} script")
        write(page, updated)
    write(output / script_url.lstrip("/"), script)
    return script_url


def build(output):
    source_commit = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    tracked = subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT).decode().split("\0")
    indexes, pdfs, oversized = {}, {}, []
    reader_routes = pdf_reader_routes()
    published_pdf_paths = set()
    for filename in tracked:
        if not filename:
            continue
        relative = Path(filename)
        # Android verifies the website through .well-known/assetlinks.json.
        # Keep those public association files while excluding other dot roots.
        hidden_root = relative.parts[0].startswith(".") and relative.parts[0] != ".well-known"
        if relative.parts[0] in PRIVATE_ROOTS or relative.name in PRIVATE_FILES or hidden_root:
            continue
        source = ROOT / relative
        if not source.is_file() or source.is_symlink():
            raise ValueError(f"Missing or unsupported source: {filename}")
        pdf_path = "/" + relative.as_posix()
        is_reader_pdf = relative.suffix.lower() == ".pdf" and pdf_path in reader_routes
        if is_reader_pdf:
            published_pdf_paths.add(pdf_path)
        if source.stat().st_size <= LIMIT:
            if is_reader_pdf:
                # The indexed address redirects to HTML. PDF.js and the explicit
                # Open PDF action fetch these byte-identical immutable assets.
                raw = source.read_bytes()
                raw_url = "/_cf-assets/" + digest(raw)[:24] + "/original.pdf"
                write(output / raw_url.lstrip("/"), raw)
                reader_routes[pdf_path]["raw"] = raw_url
                continue
            target = output / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, target)
            continue
        raw = source.read_bytes()
        oversized.append({"path": filename, "bytes": len(raw), "sha256": digest(raw)})
        if relative.suffix == ".js" and relative.name.startswith("search-snippets-"):
            indexes["/" + relative.as_posix()] = build_index(relative, raw, output)
        elif relative.suffix.lower() == ".pdf":
            pdfs["/" + relative.as_posix()] = build_pdf(relative, raw, output)
        else:
            raise ValueError(f"Oversized asset needs preparation: {filename}")

    # The existing worker imports the bootstrap synchronously. Its browser
    # fallback loads the exact same parts sequentially, without blocking the UI.
    logic_path = output / "search-logic.js"
    logic = logic_path.read_text()
    needle = "function efLoadSearchIndexScript(url, globalName) {"
    if logic.count(needle) != 1:
        raise ValueError("Search fallback changed; update the Cloudflare integration")
    part_map = {path: record["parts"] for path, record in indexes.items()}
    branch = ("\n  var cfParts=EFP_CF_INDEX_PARTS[decodeURIComponent(new URL(url,document.baseURI).pathname)];"
              "\n  if(cfParts)return efLoadCloudflareSearchParts(url,globalName,cfParts);\n")
    logic = "var EFP_CF_INDEX_PARTS=" + compact(part_map) + ";\n" + logic.replace(needle, needle + branch)
    logic += "\n" + (ROOT / "cloudflare/search-fallback.js").read_text()
    logic_path.write_text(logic)

    missing_pdfs = set(reader_routes) - published_pdf_paths
    if missing_pdfs:
        raise ValueError("PDF manifest references missing files: " + repr(sorted(missing_pdfs)))
    runtime = ("var EFP_CF_PDFS=" + compact(pdfs) + ";\n"
               "var EFP_CF_PDF_ROUTES=" + compact(reader_routes) + ";\n" +
               (ROOT / "cloudflare/pdf-assets.js").read_text())
    write(output / "cf-pdf-assets.js", runtime)
    pdf_runtime_url = "/cf-pdf-assets.js?v=" + digest(runtime.encode())[:12]
    pdf_runtime_tag = '<script src="' + pdf_runtime_url + '"></script>'
    viewer_path = output / "Crux-Tricks/viewer-v2.js"
    viewer = viewer_path.read_text()
    needle = "task=pdfjsLib.getDocument(options)"
    if viewer.count(needle) != 1:
        raise ValueError("PDF loader changed; update the Cloudflare integration")
    viewer = viewer.replace(needle, "task=EFP_CF_PDF.getDocument(pdfjsLib,options)")
    viewer_path.write_text(viewer)
    html_path = output / "Crux-Tricks/viewer.html"
    html = html_path.read_text()
    viewer_tag = re.search(r'<script\s+src="viewer-v2\.js[^\"]*"', html)
    if not viewer_tag:
        raise ValueError("PDF viewer script tag was not found")
    html = html[:viewer_tag.start()] + pdf_runtime_tag + html[viewer_tag.start():]
    html_path.write_text(html)

    # Reuse the real early analytics exclusion guard on the generated page.
    index_html = (ROOT / "index.html").read_text()
    guard = re.search(r'<script id="efp-analytics-guard">.*?</script>', index_html, re.S)
    if not guard:
        raise ValueError("Analytics exclusion guard was not found")
    open_html = ('<!doctype html><html lang="en"><head><meta charset="utf-8">' + guard.group() +
        '<meta name="viewport" content="width=device-width,initial-scale=1"><title>Open PDF | ExamFusion Prep</title><meta name="robots" content="noindex,follow">'
        '<style>body{font:17px/1.6 system-ui,sans-serif;max-width:40rem;margin:12vh auto;padding:24px;color:#172033}'
        'h1{font-size:22px;overflow-wrap:anywhere}progress{width:100%;height:18px}a{color:#1855c7}</style></head>'
        '<body><h1 id="title">Open PDF</h1><p id="status" role="status">Opening your PDF…</p>'
        '<progress id="progress" max="1" value="0"></progress><p><a id="download" hidden>Download PDF</a></p>'
        + pdf_runtime_tag + '<script src="/cf-open-pdf.js"></script></body></html>')
    write(output / "open-original-pdf.html", open_html)
    write(output / "cf-open-pdf.js", (ROOT / "cloudflare/open-pdf.js").read_text())
    if not (output / "404.html").exists():
        write(output / "404.html", '<!doctype html><html lang="en"><head><meta charset="utf-8">' + guard.group() +
              '<title>Page not found | ExamFusion Prep</title></head><body><h1>Page not found</h1>'
              '<p><a href="/">Go to ExamFusion Prep</a></p></body></html>')

    redirects = []
    for path, route in sorted(reader_routes.items()):
        redirects.append(quote(path, safe="/") + " " + route["reader"] + " 301")
    for path in pdfs:
        if path not in reader_routes:
            redirects.append(quote(path, safe="/") + " /open-original-pdf.html?file=" + quote(path, safe="") + " 302")
    if len(redirects) > 2000 or any(len(line) > 1000 for line in redirects):
        raise ValueError("PDF redirects exceed Cloudflare Pages static-rule limits")
    existing = output / "_redirects"
    write(existing, "\n".join(redirects) + "\n" + (existing.read_text() if existing.exists() else ""))
    headers = output / "_headers"
    write(headers, (headers.read_text() if headers.exists() else "") +
          "\n/service-worker.js\n  Cache-Control: no-cache\n"
          "/_cf-assets/*\n  Cache-Control: public, max-age=31536000, immutable\n"
          "  X-Robots-Tag: noindex\n"
          "/open-original-pdf\n  X-Robots-Tag: noindex\n")
    quiz_style_url = "/quiz-unattempted.css?v=" + digest((output / "quiz-unattempted.css").read_bytes())[:12]
    rapid_runtime = (output / "rapid-practice-deeplink.js").read_bytes()
    rapid_script_url = "/_cf-assets/rapid-practice-" + digest(rapid_runtime)[:16] + ".js"
    write(output / rapid_script_url.lstrip("/"), rapid_runtime)
    publish_versioned_script(output, "Original Practice/original-practice.js",
                             "computer-pyq-runtime", "./original-practice.js",
                             ("Original Practice/Computer_PYQs.html",))
    publish_versioned_script(output, "Original Practice/computer-pyq-bank.js",
                             "computer-pyq-bank", "./computer-pyq-bank.js",
                             ("Original Practice/Computer_PYQs.html", "Original Practice/Mixed_Practice.html"))
    audiobook_script_url = publish_versioned_script(output, "audiobooks/library.js",
                                                    "audiobooks-library", "/audiobooks/library.js",
                                                    ("audiobooks/index.html", "all-bookmarks.html", "backup-restore.html"))
    practice_navigation = (ROOT / "Original Practice/practice-navigation.js").read_text(encoding="utf-8")
    curated_catalog = json.loads((ROOT / "tools/data/ca-curated-options-20261104.json").read_text())
    delivered = set()
    for path in list(output.rglob("*.html")):
        relative = path.relative_to(output)
        curated = curated_catalog.get(relative.as_posix())
        inject_route_compatibility(path, relative, quiz_style_url, rapid_script_url, curated,
                                   practice_navigation)
        if curated is not None:
            delivered.add(relative.as_posix())
    if delivered != set(curated_catalog):
        raise ValueError("Undelivered CA option data")

    revision = digest(runtime.encode() + logic.encode() + viewer.encode() + source_commit.encode())[:12]
    worker_path = output / "service-worker.js"
    worker = worker_path.read_text()
    worker, count = re.subn(r'(const CACHE_VERSION = ")([^"]+)(";)',
                            lambda m: m[1] + m[2] + "-cf-" + revision + m[3], worker, count=1)
    if count != 1:
        raise ValueError("Service-worker cache version was not found")
    worker, count = re.subn(r"const PAGES_ROUTES = false;", "const PAGES_ROUTES = true;", worker, count=1)
    if count != 1:
        raise ValueError("Service-worker Pages route configuration was not found")
    worker = worker.replace("const APP_SHELL = [", 'const APP_SHELL = [\n  "' + pdf_runtime_url + '",\n  "/cf-open-pdf.js",\n  "/open-original-pdf.html",', 1)
    worker = worker.replace('"/audiobooks/library.js"', f'"{audiobook_script_url}"', 1)
    worker = worker.replace('if (url.pathname === "/owner-debug.js" ||',
                            'if (url.pathname === "/cf-pdf-assets.js" ||\n'
                            '      url.pathname === "/cf-open-pdf.js" ||\n'
                            '      url.pathname === "/owner-debug.js" ||', 1)
    worker_path.write_text(worker)
    report = {"sourceCommit": source_commit,
              "sourceOversized": oversized, "indexes": indexes, "pdfs": pdfs,
              "pdfReaderRoutes": reader_routes,
              "pdfDelivery": "byte-identical static ranges; no recompression", "revision": revision}
    write(output / "cloudflare-build-report.json", json.dumps(report, indent=2, ensure_ascii=False))
    write(output / MARKER, "Generated by tools/build-cloudflare-pages.py\n")
    files = [p for p in output.rglob("*") if p.is_file()]
    too_large = [str(p.relative_to(output)) for p in files if p.stat().st_size > LIMIT]
    if too_large or len(files) > 20000:
        raise ValueError(f"Pages Free limits exceeded: {len(files)} files; oversized={too_large}")
    if (output / "functions").exists() or (output / "_worker.js").exists():
        raise ValueError("Function source must stay outside the static asset output")
    print(f"Pages build ready: {len(files)} files; largest {max(p.stat().st_size for p in files)/1024/1024:.2f} MiB")
    print(f"Prepared {len(indexes)} search indexes and {len(pdfs)} byte-identical PDFs")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT / "cloudflare-dist")
    args = parser.parse_args()
    output = args.output.resolve()
    if output == ROOT or ROOT.is_relative_to(output):
        raise ValueError("Output cannot replace the repository or its parents")
    if output.exists() and not (output / MARKER).is_file():
        raise ValueError("Refusing to replace a directory without a Cloudflare build marker")
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".efp-pages-", dir=output.parent) as temporary:
        stage = Path(temporary) / "site"
        stage.mkdir()
        build(stage)
        if output.exists():
            shutil.rmtree(output)
        shutil.move(str(stage), str(output))
    print(f"Output: {output}")


if __name__ == "__main__":
    main()
