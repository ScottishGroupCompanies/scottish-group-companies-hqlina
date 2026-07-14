"""
SGC Company Brain — vault_reader.

Read-only, path-safe access to ~/sgc-company-brain/ for the HQ dashboard.

GUARANTEES:
- READ-ONLY: no write/rename/delete API exposed.
- PATH-SAFE: any path argument is validated against the approved vault root
  and rejected if it escapes via .., absolute paths, symlinks, or hidden dirs.
- NO HIDDEN FILES: ignores files starting with `.` (except README.md).
- NO SECRET FILES: ignores .env, credentials, .git, templates/.
- NO RAW YAML IN LISTING: frontmatter is parsed and surfaced via safe API only.

This module is the SOLE gateway to the vault from the HQ backend.
Never import anything else that touches the vault directly.
"""
import os
import re
from pathlib import Path
from typing import Optional


VAULT_ROOT = Path(os.path.expanduser("~/sgc-company-brain")).resolve()

# Disallowed path segments (defense in depth — even if a path passes resolve-check)
_HIDDEN_DIRS = {".git", ".github", ".obsidian", ".vscode", ".idea", "node_modules"}
_SKIP_DIRS   = {"templates"}                    # templates are scaffolds, not knowledge
_SECRET_FILES = {".env", ".env.local", ".env.production", "credentials.json",
                 "secrets.json", "service-account.json"}

# Frontmatter parser (tolerant — same logic as Phase 2D skills)
_FM_RE = re.compile(r'^---\s*\n(.*?)\n---\s*\n', re.DOTALL)
_KV_RE = re.compile(r'^([a-z_][a-z0-9_]*)\s*:\s*(.*)$', re.IGNORECASE)
_LIST_ITEM_RE = re.compile(r'^\s*-\s*(.+)$')


def _is_safe_path(rel: str) -> bool:
    """Return True iff `rel` (relative path) is safe to read from the vault.

    Rules:
    - Must not be absolute.
    - Must not contain '..' segments.
    - Must not start with a hidden segment.
    - Must not contain any disallowed dir name.
    """
    if not rel:
        return False
    p = Path(rel)
    if p.is_absolute():
        return False
    parts = p.parts
    for seg in parts:
        if seg in _HIDDEN_DIRS:
            return False
        if seg in _SKIP_DIRS:
            return False
        if seg in _SECRET_FILES:
            return False
        if seg.startswith(".") and seg not in ("README.md",):
            return False
    # Also reject any ".." anywhere
    if ".." in parts:
        return False
    return True


def _resolve_safe(rel: str) -> Optional[Path]:
    """Resolve a relative path against VAULT_ROOT. Return None if unsafe.

    Uses resolve() and then ensures the result is still under VAULT_ROOT.
    This catches symlink-based escapes that raw Path concatenation would miss.
    """
    if not _is_safe_path(rel):
        return None
    try:
        candidate = (VAULT_ROOT / rel).resolve()
    except Exception:
        return None
    # Must remain under VAULT_ROOT
    try:
        candidate.relative_to(VAULT_ROOT)
    except ValueError:
        return None
    return candidate


def _parse_frontmatter(text: str) -> dict:
    """Tolerant YAML frontmatter parser. Returns {} on failure."""
    m = _FM_RE.match(text)
    if not m:
        return {}
    fm_text = m.group(1)
    result = {}
    current_key = None
    for line in fm_text.splitlines():
        km = _KV_RE.match(line)
        if km:
            current_key = km.group(1)
            val = km.group(2).strip()
            # Strip inline comments
            if val and not val.startswith('"') and not val.startswith("'"):
                val = val.split('#', 1)[0].strip()
            # Strip surrounding quotes
            if val.startswith('"') and val.endswith('"'):
                val = val[1:-1]
            elif val.startswith("'") and val.endswith("'"):
                val = val[1:-1]
            result[current_key] = val
            continue
        # Continuation (list item)
        if current_key and line.startswith("  "):
            stripped = line.strip()
            li = _LIST_ITEM_RE.match(stripped)
            if li:
                val = li.group(1).strip()
                if val.startswith('"') and val.endswith('"'):
                    val = val[1:-1]
                existing = result.get(current_key, "")
                if existing:
                    result[current_key] = existing + ", " + val
                else:
                    result[current_key] = val
    return result


def list_markdown_files(company: Optional[str] = None) -> list[dict]:
    """List all safe .md files under VAULT_ROOT, optionally filtered by company.

    Each entry: {"path": <rel>, "type": <fm.type>, "company": <fm.company>, ...}
    """
    if not VAULT_ROOT.exists():
        return []
    out = []
    for path in sorted(VAULT_ROOT.rglob("*.md")):
        rel = str(path.relative_to(VAULT_ROOT))
        if not _is_safe_path(rel):
            continue
        if path.name in ("README.md",):
            # README.md is allowed at root for context only — read it explicitly if needed
            if path.parent != VAULT_ROOT:
                continue
        if path.parent.name in _SKIP_DIRS:
            continue
        try:
            text = path.read_text(encoding="utf-8")
        except Exception:
            continue
        fm = _parse_frontmatter(text)
        if not fm:
            continue  # skip files without frontmatter (scaffolds, READMEs)
        if company and fm.get("company", "").strip() != company:
            continue
        out.append({
            "path": rel,
            "title": fm.get("title", path.stem),
            "id": fm.get("id", path.stem),
            "type": fm.get("type", "unknown"),
            "company": fm.get("company", "unknown"),
            "status": fm.get("status", ""),
            "approval_status": fm.get("approval_status", "unknown"),
            "confidence": fm.get("confidence", ""),
            "tags": fm.get("tags", ""),
            "owner": fm.get("owner", ""),
            "created": fm.get("created", ""),
            "updated": fm.get("updated", ""),
            "primary_keyword": fm.get("primary_keyword", ""),
            "url": fm.get("url", ""),
            "published_url": fm.get("published_url", ""),
        })
    return out


def read_note(rel: str) -> Optional[dict]:
    """Read a single note by relative path. Returns parsed metadata + body."""
    safe = _resolve_safe(rel)
    if safe is None:
        return None
    if not safe.exists():
        return None
    if not safe.is_file():
        return None
    if safe.suffix != ".md":
        return None
    try:
        text = safe.read_text(encoding="utf-8")
    except Exception:
        return None
    fm = _parse_frontmatter(text)
    # Strip frontmatter from body
    m = _FM_RE.match(text)
    body = text[m.end():] if m else text
    return {
        "path": str(safe.relative_to(VAULT_ROOT)),
        "metadata": fm,
        "body": body,
        "word_count": len(body.split()),
    }


# Header → parent mapping for the unique-domain-registry
_REGISTRY_HEADER_TO_PARENT = {
    "scottish group companies": "scottish-group-companies",
    "scottish home improvements": "scottish-home-improvements",
    "scottish stained glass": "scottish-stained-glass",
    "scottish window solutions": "scottish-window-solutions",
    "scottish window tinting": "scottish-window-tinting",
    "picture framing workshop": "picture-framing-workshop",
}

# Standalone registry filenames → default parent
_STANDALONE_REGISTRY_PARENT = {
    "03-future-development-registry.md": "future-development",
    "04-retired-domain-registry.md": "retired",
}


def list_registries() -> list[dict]:
    """List domain registry entries from registries/*.md.

    Returns a list of records with: domain, parent_operating_unit,
    internal_brand, property_type, lifecycle, market, verification_status.
    """
    if not VAULT_ROOT.exists():
        return []
    reg_dir = VAULT_ROOT / "registries"
    if not reg_dir.exists():
        return []
    out = []
    current_parent = "unknown"
    for path in sorted(reg_dir.glob("*.md")):
        if path.name in ("README.md",):
            continue
        # Standalone registries (future, retired) — domain column has the domain text directly
        standalone_parent = _STANDALONE_REGISTRY_PARENT.get(path.stem)
        # Track current parent for the big unique-domain-registry file
        in_table = False
        try:
            text = path.read_text(encoding="utf-8")
        except Exception:
            continue
        for line in text.splitlines():
            stripped = line.strip()
            # Section header (sets the parent for subsequent rows in unique-domain-registry)
            if stripped.startswith("### "):
                header = stripped[4:].lower()
                # Match against known parent headers
                matched = False
                for key, parent_id in _REGISTRY_HEADER_TO_PARENT.items():
                    if key in header:
                        current_parent = parent_id
                        matched = True
                        break
                if not matched:
                    # Unrecognized section — reset parent to "unknown" so we don't misclassify
                    current_parent = "unknown"
                in_table = False
                continue
            # Skip non-table lines
            if not stripped.startswith("|"):
                in_table = False
                continue
            # Markdown table separator line (`|---|---|`)
            if "---" in stripped:
                in_table = True
                continue
            cells = [c.strip() for c in stripped.strip("|").split("|")]
            if len(cells) < 2:
                continue
            first = cells[0]
            # Skip column header rows
            if first.lower() in ("domain", "id", "page", "brand"):
                in_table = True
                continue
            # Domain cell typically has backticks
            domain = first.strip("`").strip()
            if "." not in domain:
                continue
            if not in_table and standalone_parent is None:
                # Outside a real table — be conservative
                continue
            # Pick the right parent
            if standalone_parent == "future-development":
                parent = "future-development"
            elif standalone_parent == "retired":
                parent = "retired"
            else:
                parent = current_parent
            # Parse remaining columns based on registry layout
            if path.stem == "00-unique-domain-registry":
                # Columns: Domain | Internal Brand | Property Type | Lifecycle | Verification
                internal_brand = cells[1].strip() if len(cells) > 1 else ""
                if internal_brand in ("—", "-", ""):
                    internal_brand = ""
                ptype = cells[2].strip() if len(cells) > 2 else "unknown"
                lifecycle = cells[3].strip() if len(cells) > 3 else ""
                verification = cells[4].strip() if len(cells) > 4 else ""
            elif path.stem == "01-location-page-registry":
                ptype = "location-page"
                internal_brand = ""
                lifecycle = "active"
                verification = "needs-technical-verification"
            elif path.stem == "02-internal-brand-registry":
                ptype = "internal-brand"
                internal_brand = cells[1].strip() if len(cells) > 1 else ""
                if internal_brand in ("—", "-", ""):
                    internal_brand = ""
                lifecycle = "active"
                verification = "needs-technical-verification"
            elif path.stem == "03-future-development-registry":
                ptype = "future-development"
                internal_brand = ""
                lifecycle = "development"
                verification = "needs-technical-verification"
            elif path.stem == "04-retired-domain-registry":
                ptype = "retired-domain"
                internal_brand = ""
                lifecycle = "retired"
                verification = "needs-technical-verification"
            else:
                ptype = "unknown"
                internal_brand = ""
                lifecycle = ""
                verification = ""
            out.append({
                "domain": domain,
                "parent_operating_unit": parent,
                "internal_brand": internal_brand,
                "property_type": ptype,
                "lifecycle": lifecycle,
                "market": "National",
                "verification_status": verification or "needs-technical-verification",
                "registry": path.name,
            })
    # Dedupe by (domain, property_type) — same domain may appear in multiple registries
    seen = {}
    deduped = []
    for r in out:
        key = (r["domain"], r["property_type"])
        if key not in seen:
            seen[key] = True
            deduped.append(r)
        else:
            # Prefer the entry with the more specific parent (not "unknown")
            existing = next((x for x in deduped if x["domain"] == r["domain"]
                             and x["property_type"] == r["property_type"]), None)
            if existing and existing["parent_operating_unit"] == "unknown" and r["parent_operating_unit"] != "unknown":
                deduped.remove(existing)
                deduped.append(r)
    return deduped


def get_summary() -> dict:
    """Compute top-level summary stats for the brain."""
    notes = list_markdown_files()
    companies = {}
    types = {}
    approval = {}
    for n in notes:
        c = n["company"]
        companies[c] = companies.get(c, 0) + 1
        t = n["type"]
        types[t] = types.get(t, 0) + 1
        a = n["approval_status"]
        approval[a] = approval.get(a, 0) + 1
    regs = list_registries()
    return {
        "total_notes": len(notes),
        "operating_units": len(companies),
        "populated_companies": sum(1 for c in companies if c != "unknown" and c != ""),
        "companies": companies,
        "types": types,
        "approval": approval,
        "total_domains": len(regs),
        "vault_path": str(VAULT_ROOT),
    }


def search(query: str, company: Optional[str] = None, note_type: Optional[str] = None,
           limit: int = 50) -> list[dict]:
    """Full-text search across title + tags + body. Returns ranked results."""
    if not query or not query.strip():
        return []
    q = query.lower().strip()
    candidates = list_markdown_files(company=company)
    if note_type:
        candidates = [c for c in candidates if c["type"] == note_type]
    hits = []
    for c in candidates:
        note = read_note(c["path"])
        if not note:
            continue
        # Score: title match > tag match > body match
        score = 0
        title_lc = c.get("title", "").lower()
        if q in title_lc:
            score += 100
        tags_lc = c.get("tags", "").lower()
        if q in tags_lc:
            score += 50
        company_lc = c.get("company", "").lower()
        if q in company_lc:
            score += 30
        body_lc = note["body"].lower()
        body_count = body_lc.count(q)
        score += min(body_count, 20)
        if score == 0:
            continue
        # Build excerpt (first match in body)
        idx = body_lc.find(q)
        if idx >= 0:
            start = max(0, idx - 80)
            end = min(len(note["body"]), idx + 200)
            excerpt = note["body"][start:end].strip()
            if start > 0:
                excerpt = "..." + excerpt
            if end < len(note["body"]):
                excerpt = excerpt + "..."
        else:
            excerpt = note["body"][:200].strip() + "..."
        hits.append({
            "path": c["path"],
            "title": c["title"],
            "company": c["company"],
            "type": c["type"],
            "approval_status": c["approval_status"],
            "status": c["status"],
            "score": score,
            "excerpt": excerpt,
        })
    hits.sort(key=lambda x: -x["score"])
    return hits[:limit]


def build_graph() -> dict:
    """Build a knowledge graph from notes + registries.

    Nodes: companies, internal-brands, domains, notes (grouped by type).
    Edges: parent-child (company → note), company → domain, brand → parent.
    Returns: {"nodes": [...], "edges": [...]}
    """
    notes = list_markdown_files()
    domains = list_registries()

    nodes = {}
    edges = []

    def add_node(id_, label, kind, company=None, extra=None):
        if id_ not in nodes:
            nodes[id_] = {"id": id_, "label": label, "kind": kind,
                          "company": company or "", "weight": 1}
        nodes[id_]["weight"] += 1
        if extra:
            nodes[id_].update(extra)

    # Companies
    company_nodes = {
        "scottish-group-companies": "Scottish Group Companies",
        "scottish-home-improvements": "Scottish Home Improvements",
        "scottish-stained-glass": "Scottish Stained Glass",
        "scottish-window-tinting": "Scottish Window Tinting",
        "scottish-window-solutions": "Scottish Window Solutions",
        "picture-framing-workshop": "Picture Framing Workshop",
        "ssg-academy": "SSG Academy & Classes",
    }
    for cid, label in company_nodes.items():
        add_node(cid, label, "company")

    # Notes (group by company, type)
    for n in notes:
        cid = n["company"]
        if cid not in company_nodes and cid != "unknown":
            company_nodes[cid] = cid.title()
            add_node(cid, cid.title(), "company")
        nid = f"note:{n['id']}"
        add_node(nid, n["title"], n["type"], company=cid,
                 extra={"path": n["path"]})
        if cid:
            edges.append({"source": cid, "target": nid, "kind": "has-note"})

    # Domains → company (group by parent)
    domain_groups = {}
    for d in domains:
        parent = d["parent_operating_unit"]
        domain_groups.setdefault(parent, []).append(d)
    for parent, doms in domain_groups.items():
        did = f"domains:{parent}"
        # Compact node per parent representing its domain portfolio
        label = f"{len(doms)} domains"
        if parent in company_nodes:
            add_node(did, label, "domain-cluster", company=parent,
                     extra={"count": len(doms)})
            edges.append({"source": parent, "target": did, "kind": "owns-domains"})

    return {
        "nodes": list(nodes.values()),
        "edges": edges,
    }


# Operational units — canonical IDs and display names (for the UI)
# Note: vault uses "scottish-stained-glass-academy" but UI uses "ssg-academy"
_OPERATING_UNIT_ALIASES = {
    "scottish-stained-glass-academy": "ssg-academy",
}

OPERATING_UNITS = [
    {"id": "scottish-group-companies", "name": "Scottish Group Companies",
     "short": "SGC", "blurb": "Parent holding company. Strategic, governance, and cross-brand coordination."},
    {"id": "scottish-home-improvements", "name": "Scottish Home Improvements",
     "short": "SHI", "blurb": "Siding, windows, and exterior residential construction in Colorado."},
    {"id": "scottish-stained-glass", "name": "Scottish Stained Glass",
     "short": "SSG", "blurb": "Custom stained glass, restoration, and architectural art glass."},
    {"id": "ssg-academy", "name": "SSG Academy & Classes",
     "short": "Academy", "blurb": "Stained glass education. Separate operational unit from SSG."},
    {"id": "scottish-window-tinting", "name": "Scottish Window Tinting",
     "short": "SWT", "blurb": "Architectural residential and commercial window film. Never automotive."},
    {"id": "scottish-window-solutions", "name": "Scottish Window Solutions",
     "short": "SWS", "blurb": "Window solutions and shades — TBD scope. Scaffolding only."},
    {"id": "picture-framing-workshop", "name": "Picture Framing Workshop",
     "short": "PFW", "blurb": "Boutique custom picture framing in Centennial, CO. PFW Blog + social."},
]


def canonical_company_id(vault_id: str) -> str:
    """Map vault-side company id to UI canonical id (handles aliases)."""
    return _OPERATING_UNIT_ALIASES.get(vault_id, vault_id)


def classify_company_status(company_id: str, summary: dict) -> dict:
    """Classify a company's vault-population status for the UI.

    Accepts the canonical UI id (e.g., 'ssg-academy'). Translates aliases internally.
    """
    # Reverse-alias lookup so vault-side ids like 'scottish-stained-glass-academy' match
    alias_to_canonical = {v: k for k, v in _OPERATING_UNIT_ALIASES.items()}
    vault_id = alias_to_canonical.get(company_id, company_id)

    # Sum notes across aliases (e.g., ssg-academy → scottish-stained-glass-academy)
    note_count = summary.get("companies", {}).get(vault_id, 0)
    has_company_note = False
    # Check for canonical identity note (company or brand-standard type)
    for n in list_markdown_files(company=vault_id):
        if n["type"] in ("company", "brand-standard"):
            has_company_note = True
            break
    has_strategy = any(n["type"] in ("sop", "decision") for n in list_markdown_files(company=vault_id))
    if note_count == 0:
        return {
            "status": "needs-knowledge",
            "note_count": 0,
            "has_identity": False,
            "has_strategy": False,
            "label": "NEEDS KNOWLEDGE",
            "color": "#6B6F7A",
        }
    elif note_count >= 5 and has_company_note:
        return {
            "status": "populated",
            "note_count": note_count,
            "has_identity": has_company_note,
            "has_strategy": has_strategy,
            "label": "POPULATED",
            "color": "#3DA572",
        }
    else:
        return {
            "status": "partial",
            "note_count": note_count,
            "has_identity": has_company_note,
            "has_strategy": has_strategy,
            "label": "PARTIAL",
            "color": "#C9A14A",
        }