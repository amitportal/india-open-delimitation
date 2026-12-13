"""AST verification guard for all public-facing HTML, JavaScript, and Python files.

Validates:
1. Python AST (`ast.parse`) across `api/index.py`, `src/open_delimitation/*.py`, `scripts/*.py`,
   and `tests/*.py`, plus stdlib-only import enforcement for `api/index.py`.
2. HTML DOM AST (`html.parser.HTMLParser`) across `web/*.html`:
   - balanced & properly closed tags
   - zero duplicate `id="..."` attributes
   - valid local asset references (`<script src>`, `<link href>`) and internal routes (`<a href>`)
   - zero unauthenticated CARTO tile URLs
3. JavaScript AST / syntax (`node` V8 `vm.Script` for classic scripts + V8 `vm.SourceTextModule`
   ES-module linker for `web/explainer/*.js` and `web/vendor/three.module.min.js`, with pure-Python
   tokenizer fallback):
   - valid ES syntax and resolved static/dynamic imports & named exports across `web/*.js` and
     `web/explainer/*.js`
   - every static `getElementById("...")` / `$("...")` in each page's script bundle resolves to
     an `id` in the host HTML AST or a dynamically emitted `id="..."` in the page's scripts
4. Optional strict public copy & unified-guide checks (`--strict-copy` / `strict_copy=True`):
   - zero confusing jargon ("8 Acts", "Act I", "2026 Bill Audit") in visible HTML text nodes
   - byte-identical `web/how-it-works.html` and `web/what-is-a-constituency.html`
"""

from __future__ import annotations

import argparse
import ast
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys


ROOT = Path(__file__).resolve().parents[1]
WEB_DIR = ROOT / "web"

VOID_TAGS = frozenset(
    {
        "area",
        "base",
        "br",
        "col",
        "embed",
        "hr",
        "img",
        "input",
        "link",
        "meta",
        "param",
        "source",
        "track",
        "wbr",
    }
)

RAW_TEXT_TAGS = frozenset({"script", "style"})

# Known routes served by src/open_delimitation/server.py and vercel.json
ALLOWED_ROUTE_RES = [
    re.compile(r"^/$"),
    re.compile(r"^/(india|simulate|downloads|rules|audit|docket)/?$"),
    re.compile(r"^/state/[a-z0-9_-]+(?:/[a-z0-9_-]+)?/?$"),
    re.compile(r"^/bill-2026(?:/state/[a-z0-9_-]+(?:/[a-z0-9_-]+)?|/[a-z0-9_-]+)?/?$"),
    re.compile(r"^/(what-is-a-constituency|constituency|explainer)/?$"),
    re.compile(r"^/(how-it-works|what-if|guide)/?$"),
    re.compile(r"^/(paper\.pdf|amit-kumar-india-open-delimitation\.pdf)$"),
    re.compile(r"^/api/.*$"),
]

BANNED_VISIBLE_PHRASES = (
    "8 Acts",
    "Act I",
    "2026 Bill Audit",
)


class HtmlAstChecker(HTMLParser):
    """Builds and validates an HTML element tree for tag balance, IDs, links, and visible text."""

    def __init__(self, filename: str) -> None:
        super().__init__(convert_charrefs=True)
        self.filename = filename
        self.stack: list[tuple[str, int]] = []
        self.errors: list[str] = []
        self.ids: list[tuple[str, int]] = []
        self.scripts: list[str] = []
        self.stylesheets: list[str] = []
        self.hrefs: list[tuple[str, int]] = []
        self.visible_text_chunks: list[str] = []
        self._in_raw_text = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        t = tag.lower()
        line = self.getpos()[0]
        attr_map = {k.lower(): (v or "") for k, v in attrs}
        if "id" in attr_map and attr_map["id"]:
            self.ids.append((attr_map["id"], line))
        if t == "script" and attr_map.get("src"):
            self.scripts.append(attr_map["src"])
        if t == "link" and attr_map.get("rel", "").lower() == "stylesheet" and attr_map.get("href"):
            self.stylesheets.append(attr_map["href"])
        if t == "a" and attr_map.get("href"):
            self.hrefs.append((attr_map["href"], line))
        if t in RAW_TEXT_TAGS:
            self._in_raw_text += 1
        if t not in VOID_TAGS:
            self.stack.append((t, line))

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        t = tag.lower()
        line = self.getpos()[0]
        attr_map = {k.lower(): (v or "") for k, v in attrs}
        if "id" in attr_map and attr_map["id"]:
            self.ids.append((attr_map["id"], line))
        if t == "link" and attr_map.get("rel", "").lower() == "stylesheet" and attr_map.get("href"):
            self.stylesheets.append(attr_map["href"])

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        line = self.getpos()[0]
        if t in VOID_TAGS:
            return
        if t in RAW_TEXT_TAGS and self._in_raw_text > 0:
            self._in_raw_text -= 1
        if not self.stack:
            self.errors.append(f"{self.filename}:{line} unexpected closing tag </{t}>")
            return
        top, top_line = self.stack[-1]
        if top == t:
            self.stack.pop()
        else:
            # Recover if matching open tag is on the stack so we report exact mismatch
            self.errors.append(
                f"{self.filename}:{line} mismatched closing tag </{t}> (expected </{top}> opened at line {top_line})"
            )
            for idx in range(len(self.stack) - 1, -1, -1):
                if self.stack[idx][0] == t:
                    del self.stack[idx:]
                    break

    def handle_data(self, data: str) -> None:
        if self._in_raw_text == 0:
            self.visible_text_chunks.append(data)

    def finalize(self) -> None:
        for tag, line in self.stack:
            self.errors.append(f"{self.filename}:{line} unclosed tag <{tag}>")


def find_node_binary() -> str | None:
    """Find `node` via IOD_NODE, PATH, installed nodejs_wheel, or cached uv nodejs_wheel."""
    env_node = os.environ.get("IOD_NODE", "").strip()
    if env_node and Path(env_node).exists():
        return env_node
    direct = shutil.which("node")
    if direct:
        return direct
    try:
        import nodejs_wheel  # type: ignore[import-not-found]

        wheel_node = Path(nodejs_wheel.__file__).resolve().parent / "bin" / "node"
        if wheel_node.exists():
            return str(wheel_node)
    except Exception:
        pass
    cache_root = Path.home() / ".cache" / "uv" / "archive-v0"
    if cache_root.exists():
        for pattern in (
            "*/bin/node",
            "*/lib/*/site-packages/nodejs_wheel/bin/node",
            "*/nodejs_wheel/bin/node",
        ):
            matches = sorted(cache_root.glob(pattern))
            if matches:
                return str(matches[-1])
    return None


def check_python_ast(root: Path = ROOT) -> list[str]:
    """Parse all project Python files with `ast.parse` and verify `api/index.py` uses stdlib only."""
    errors: list[str] = []
    py_files: list[Path] = []
    if (root / "api" / "index.py").exists():
        py_files.append(root / "api" / "index.py")
    for sub in ("src/open_delimitation", "scripts", "tests"):
        d = root / sub
        if d.exists():
            py_files.extend(sorted(d.glob("*.py")))

    for pf in py_files:
        try:
            tree = ast.parse(pf.read_text(encoding="utf-8"), filename=str(pf))
        except SyntaxError as exc:
            errors.append(f"Python AST syntax error in {pf.relative_to(root)}:{exc.lineno}: {exc.msg}")
            continue
        if pf == root / "api" / "index.py":
            stdlib = sys.stdlib_module_names
            for node in ast.walk(tree):
                if isinstance(node, ast.Import):
                    for alias in node.names:
                        top = alias.name.split(".")[0]
                        if top not in stdlib:
                            errors.append(f"api/index.py imports non-stdlib module '{top}' (line {node.lineno})")
                elif isinstance(node, ast.ImportFrom) and node.level == 0 and node.module:
                    top = node.module.split(".")[0]
                    if top not in stdlib:
                        errors.append(f"api/index.py imports non-stdlib module '{top}' (line {node.lineno})")
    return errors


def _python_js_delimiter_check(js_file: Path, src: str) -> list[str]:
    """Fallback balanced-delimiter & comment-stripping check when Node is unavailable."""
    errors: list[str] = []
    stack: list[tuple[str, int, str]] = []
    i, n, line = 0, len(src), 1
    mode = "code"
    while i < n:
        ch = src[i]
        nxt = src[i + 1] if i + 1 < n else ""
        if ch == "\n":
            line += 1
        if mode == "line_c":
            if ch == "\n":
                mode = "code"
            i += 1
            continue
        if mode == "block_c":
            if ch == "*" and nxt == "/":
                mode = "code"
                i += 2
                continue
            i += 1
            continue
        if mode in ("sq", "dq"):
            if ch == "\\":
                i += 2
                continue
            if (mode == "sq" and ch == "'") or (mode == "dq" and ch == '"'):
                mode = "code"
            i += 1
            continue
        if mode == "tmpl":
            if ch == "\\":
                i += 2
                continue
            if ch == "$" and nxt == "{":
                stack.append(("{", line, "tmpl"))
                mode = "code"
                i += 2
                continue
            if ch == "`":
                mode = "code"
            i += 1
            continue
        if mode == "regex":
            if ch == "\\":
                i += 2
                continue
            if ch == "[":
                i += 1
                while i < n and src[i] != "]":
                    i += 2 if src[i] == "\\" else 1
                i += 1
                continue
            if ch == "/":
                mode = "code"
            i += 1
            continue

        if ch == "/" and nxt == "/":
            mode = "line_c"
            i += 2
            continue
        if ch == "/" and nxt == "*":
            mode = "block_c"
            i += 2
            continue
        if ch == "'":
            mode = "sq"
            i += 1
            continue
        if ch == '"':
            mode = "dq"
            i += 1
            continue
        if ch == "`":
            mode = "tmpl"
            i += 1
            continue
        if ch == "/":
            j = i - 1
            while j >= 0 and src[j] in " \t":
                j -= 1
            word = ""
            k = j
            while k >= 0 and (src[k].isalnum() or src[k] in "_$"):
                word = src[k] + word
                k -= 1
            if j < 0 or src[j] in "([{,;=:+!*?&|\n~" or word in (
                "return",
                "case",
                "throw",
                "in",
                "of",
                "typeof",
                "void",
                "delete",
                "new",
            ):
                mode = "regex"
                i += 1
                continue
        if ch in "([{":
            stack.append((ch, line, "code"))
        elif ch in ")]}":
            if not stack:
                errors.append(f"{js_file.name}:{line} unmatched {ch!r}")
                return errors
            top, tline, kind = stack.pop()
            if {"(": ")", "[": "]", "{": "}"}[top] != ch:
                errors.append(f"{js_file.name}:{line} mismatched {top!r} (line {tline}) vs {ch!r}")
                return errors
            if kind == "tmpl":
                mode = "tmpl"
        i += 1
    if mode != "code":
        errors.append(f"{js_file.name} ended inside {mode}")
    if stack:
        errors.append(f"{js_file.name} unclosed delimiters: {stack[:3]}")
    return errors


def _strip_js_comments(src: str) -> str:
    """Remove // and /* */ comments while preserving strings and template literals."""
    out: list[str] = []
    i, n = 0, len(src)
    mode = "code"
    while i < n:
        ch = src[i]
        nxt = src[i + 1] if i + 1 < n else ""
        if mode == "line_c":
            if ch == "\n":
                mode = "code"
                out.append("\n")
            i += 1
            continue
        if mode == "block_c":
            if ch == "*" and nxt == "/":
                mode = "code"
                i += 2
                continue
            if ch == "\n":
                out.append("\n")
            i += 1
            continue
        if mode in ("sq", "dq", "tmpl"):
            out.append(ch)
            if ch == "\\" and i + 1 < n:
                out.append(nxt)
                i += 2
                continue
            if (mode == "sq" and ch == "'") or (mode == "dq" and ch == '"') or (mode == "tmpl" and ch == "`"):
                mode = "code"
            i += 1
            continue
        if ch == "/" and nxt == "/":
            mode = "line_c"
            i += 2
            continue
        if ch == "/" and nxt == "*":
            mode = "block_c"
            i += 2
            continue
        if ch == "'":
            mode = "sq"
        elif ch == '"':
            mode = "dq"
        elif ch == "`":
            mode = "tmpl"
        out.append(ch)
        i += 1
    return "".join(out)


def check_js_ast(web_dir: Path = WEB_DIR) -> tuple[list[str], dict[str, set[str]], dict[str, set[str]]]:
    """Parse every `web/*.js` using Node V8 AST (`vm.Script`) + extract static & dynamic DOM IDs."""
    errors: list[str] = []
    js_files = sorted(web_dir.glob("*.js"))
    refs_by_js: dict[str, set[str]] = {}
    dyn_by_js: dict[str, set[str]] = {}

    node = find_node_binary()
    if node:
        checker = (
            "const fs=require('fs'), vm=require('vm');"
            "const files=JSON.parse(process.argv[1]);"
            "const errs=[];"
            "for(const f of files){"
            "  const code=fs.readFileSync(f,'utf8');"
            "  try { new vm.Script(code, {filename:f}); } catch(e) { errs.push(f+': '+e.message); }"
            "}"
            "console.log(JSON.stringify(errs));"
        )
        proc = subprocess.run(
            [node, "-e", checker, json.dumps([str(f) for f in js_files])],
            capture_output=True,
            text=True,
            check=True,
        )
        node_errs = json.loads(proc.stdout.strip() or "[]")
        errors.extend(f"JS AST syntax error: {e}" for e in node_errs)

    for js_file in js_files:
        src = js_file.read_text(encoding="utf-8")
        if "basemaps.cartocdn.com" in src:
            errors.append(f"Unauthenticated CARTO tile URL in {js_file.name}")
        if not node:
            errors.extend(_python_js_delimiter_check(js_file, src))

        stripped = _strip_js_comments(src)
        # Extract static DOM ID lookups (`getElementById("foo")`, `$("foo")`) ignoring comments
        # Skip `doc.getElementById` / `d.getElementById` calls that may target optional elements in shared libs
        refs = set(re.findall(r'(?:document\.getElementById|\b\$)\(\s*["\']([A-Za-z0-9_-]+)["\']\s*\)', stripped))
        dyn = set(re.findall(r'\bid=\\?["\']([A-Za-z0-9_-]+)\\?["\']', stripped))
        dyn.update(re.findall(r'\.id\s*=\s*["\']([A-Za-z0-9_-]+)["\']', stripped))
        refs_by_js[js_file.name] = refs
        dyn_by_js[js_file.name] = dyn

    explainer_dir = web_dir / "explainer"
    if explainer_dir.exists():
        for js_file in sorted(explainer_dir.glob("*.js")):
            src = js_file.read_text(encoding="utf-8")
            key = f"explainer/{js_file.name}"
            if "basemaps.cartocdn.com" in src:
                errors.append(f"Unauthenticated CARTO tile URL in {key}")
            stripped = _strip_js_comments(src)
            refs = set(re.findall(r'(?:document\.getElementById|\b\$)\(\s*["\']([A-Za-z0-9_-]+)["\']\s*\)', stripped))
            dyn = set(re.findall(r'\bid=\\?["\']([A-Za-z0-9_-]+)\\?["\']', stripped))
            dyn.update(re.findall(r'\.id\s*=\s*["\']([A-Za-z0-9_-]+)["\']', stripped))
            refs_by_js[key] = refs
            dyn_by_js[key] = dyn

    return errors, refs_by_js, dyn_by_js


def check_js_modules(files: list[Path], web_root: Path = WEB_DIR) -> list[str]:
    """Parse and link ES modules using Node V8 `vm.SourceTextModule` plus dynamic import checks."""
    errors: list[str] = []
    if not files:
        return errors

    web_root_resolved = Path(web_root).resolve()
    resolved_files = [Path(f).resolve() for f in files]
    node = find_node_binary()

    if node:
        linker_code = (
            "const fs=require('fs'), path=require('path'), vm=require('vm');"
            "const files=JSON.parse(process.argv[1]);"
            "const webRoot=path.resolve(process.argv[2]);"
            "const errs=[];"
            "const cache=new Map();"
            "const context=vm.createContext({});"
            "function loadMod(filePath){"
            "  const abs=path.resolve(filePath);"
            "  if(cache.has(abs)) return cache.get(abs);"
            "  if(!fs.existsSync(abs)) throw new Error('Missing module: '+abs);"
            "  const code=fs.readFileSync(abs,'utf8');"
            "  const mod=new vm.SourceTextModule(code,{identifier:abs,context});"
            "  cache.set(abs,mod);"
            "  return mod;"
            "}"
            "async function linker(specifier, referencingModule){"
            "  let target;"
            "  if(specifier.startsWith('/')){"
            "    target=path.join(webRoot, specifier.slice(1));"
            "  } else if(specifier.startsWith('./') || specifier.startsWith('../')){"
            "    target=path.resolve(path.dirname(referencingModule.identifier), specifier);"
            "  } else {"
            "    throw new Error('Unsupported module specifier: '+specifier);"
            "  }"
            "  return loadMod(target);"
            "}"
            "(async()=>{"
            "  for(const f of files){"
            "    try{"
            "      const m=loadMod(f);"
            "      if(m.status==='unlinked'){ await m.link(linker); }"
            "    } catch(e){"
            "      errs.push(f+': '+(e && e.message ? e.message : String(e)));"
            "    }"
            "  }"
            "  console.log(JSON.stringify(errs));"
            "})();"
        )
        proc = subprocess.run(
            [
                node,
                "--experimental-vm-modules",
                "--no-warnings",
                "-e",
                linker_code,
                json.dumps([str(f) for f in resolved_files]),
                str(web_root_resolved),
            ],
            capture_output=True,
            text=True,
            check=True,
        )
        node_errs = json.loads(proc.stdout.strip() or "[]")
        errors.extend(f"JS ES-module AST/link error: {e}" for e in node_errs)
    else:
        for mod_file in resolved_files:
            if mod_file.exists():
                errors.extend(_python_js_delimiter_check(mod_file, mod_file.read_text(encoding="utf-8")))

    # Verify string-literal dynamic import("...") targets exist under web_root
    for mod_file in resolved_files:
        if not mod_file.exists() or "vendor" in mod_file.parts:
            continue
        stripped = _strip_js_comments(mod_file.read_text(encoding="utf-8"))
        for spec in re.findall(r'\bimport\(\s*["\']([^"\']+)["\']\s*\)', stripped):
            if spec.startswith("/"):
                target = web_root_resolved / spec.lstrip("/")
            elif spec.startswith("./") or spec.startswith("../"):
                target = (mod_file.parent / spec).resolve()
            else:
                errors.append(f"Unsupported dynamic import specifier {spec!r} in {mod_file.name}")
                continue
            if not target.exists():
                errors.append(f"Missing dynamic import target {spec!r} referenced in {mod_file.name}")

    return errors


def _is_valid_internal_route(href: str, web_dir: Path) -> bool:
    clean = href.split("#", 1)[0].split("?", 1)[0]
    if not clean:
        return True
    if not clean.startswith("/"):
        return True
    if (web_dir / clean.lstrip("/")).exists():
        return True
    return any(pat.match(clean) for pat in ALLOWED_ROUTE_RES)


def verify_public_ast(root: Path = ROOT, *, strict_copy: bool = False) -> list[str]:
    """Run full AST verification across Python, HTML, and JS public-facing files."""
    web_dir = root / "web"
    errors: list[str] = []

    if os.environ.get("IOD_REQUIRE_NODE") == "1" and not find_node_binary():
        errors.append("Node V8 required but not found")

    # 1. Python AST
    errors.extend(check_python_ast(root))

    # 2. JS AST (classic scripts + ES modules)
    js_errors, refs_by_js, dyn_by_js = check_js_ast(web_dir)
    errors.extend(js_errors)

    module_files: list[Path] = []
    explainer_dir = web_dir / "explainer"
    if explainer_dir.exists():
        module_files.extend(sorted(explainer_dir.glob("*.js")))
    three_mod = web_dir / "vendor" / "three.module.min.js"
    if three_mod.exists():
        module_files.append(three_mod)
    errors.extend(check_js_modules(module_files, web_dir))

    # 3. HTML DOM AST & cross-check with loaded scripts
    html_files = sorted(web_dir.glob("*.html"))
    for hf in html_files:
        raw = hf.read_text(encoding="utf-8")
        if "basemaps.cartocdn.com" in raw:
            errors.append(f"Unauthenticated CARTO tile URL in {hf.name}")

        parser = HtmlAstChecker(hf.name)
        parser.feed(raw)
        parser.close()
        parser.finalize()
        errors.extend(parser.errors)

        # Duplicate ID check
        seen_ids: dict[str, int] = {}
        for id_val, line in parser.ids:
            if id_val in seen_ids:
                errors.append(f"{hf.name}:{line} duplicate id={id_val!r} (first seen at line {seen_ids[id_val]})")
            else:
                seen_ids[id_val] = line

        # Local script & CSS asset checks
        loaded_js: list[str] = []
        loads_explainer = False
        for src in parser.scripts:
            if src.startswith("/"):
                asset = web_dir / src.lstrip("/")
                if not asset.exists():
                    errors.append(f"{hf.name} references missing script {src!r}")
                elif asset.parent == web_dir:
                    loaded_js.append(asset.name)
                elif src.startswith("/explainer/"):
                    loads_explainer = True
        if loads_explainer:
            for key in sorted(refs_by_js):
                if key.startswith("explainer/"):
                    loaded_js.append(key)
        for href in parser.stylesheets:
            if href.startswith("/"):
                asset = web_dir / href.lstrip("/")
                if not asset.exists():
                    errors.append(f"{hf.name} references missing stylesheet {href!r}")

        # Internal link checks
        for href, line in parser.hrefs:
            if href.startswith("/") and not _is_valid_internal_route(href, web_dir):
                errors.append(f"{hf.name}:{line} broken internal route {href!r}")

        # Cross-check page-specific JS DOM IDs against HTML AST + dynamic IDs from all loaded scripts
        page_dyn_ids: set[str] = set()
        for js_name in loaded_js:
            page_dyn_ids.update(dyn_by_js.get(js_name, set()))
        html_id_set = set(seen_ids.keys())

        # Shared utility scripts (`help.js`, `nav.js`, `gis-3d.js`, `workbench-shared.js`, `simulator.js`, `shp-export.js`, `whatif-engine.js`)
        # intentionally guard optional elements across multiple pages; enforce strict ID presence on page entry scripts.
        shared_libs = {"help.js", "nav.js", "gis-3d.js", "workbench-shared.js", "simulator.js", "shp-export.js", "whatif-engine.js"}
        for js_name in loaded_js:
            if js_name in shared_libs:
                continue
            missing = sorted(refs_by_js.get(js_name, set()) - html_id_set - page_dyn_ids)
            if missing:
                errors.append(f"{hf.name} missing DOM IDs referenced by {js_name}: {missing}")

        if strict_copy:
            visible = " ".join(parser.visible_text_chunks)
            for phrase in BANNED_VISIBLE_PHRASES:
                if phrase in visible:
                    errors.append(f"{hf.name} contains banned public jargon {phrase!r}")

    if strict_copy:
        hiw = web_dir / "how-it-works.html"
        wiac = web_dir / "what-is-a-constituency.html"
        if hiw.exists() and wiac.exists() and hiw.read_bytes() != wiac.read_bytes():
            errors.append("web/how-it-works.html and web/what-is-a-constituency.html are out of sync (must be unified)")

    return errors


def main() -> int:
    ap = argparse.ArgumentParser(description="Verify AST integrity of public HTML, JS, and Python files.")
    ap.add_argument("--strict-copy", action="store_true", help="Also enforce jargon-free copy and unified guide sync.")
    args = ap.parse_args()
    errs = verify_public_ast(strict_copy=args.strict_copy)
    if errs:
        print(f"AST verification FAILED ({len(errs)} issues):", file=sys.stderr)
        for e in errs:
            print(f"  - {e}", file=sys.stderr)
        return 1
    node = find_node_binary()
    print(
        "AST verification PASSED (Python ast + HTML DOM AST + "
        f"{'Node V8 JS AST + V8 ES-module linker' if node else 'Python JS lexer'})."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
