#!/usr/bin/env python3
"""Validate Graphic project records. Structure is not a visual-quality certificate."""
from __future__ import annotations
import argparse
import hashlib
import json
import math
import re
from pathlib import Path

TAG = re.compile(r"@[A-Za-z0-9._+\-]+")
UNITS = {"px", "mm", "cm", "in", "pt"}
LEGACY = {"assets_used", "page_no", "exact_copy", "touchpoint_no"}


def positive(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value) and value > 0


def load(path):
    text = Path(path).read_text(encoding="utf-8")
    if Path(path).suffix.lower() == ".json":
        return json.loads(text)
    import yaml
    return yaml.safe_load(text)


def validate(data, stage="planning", base_dir=None, check_files=False):
    errors, warnings = [], []
    base_dir = Path(base_dir or ".")
    def error(message): errors.append(message)
    def object_(value, label):
        if not isinstance(value, dict):
            error(f"{label}: must be an object")
            return {}
        for key in LEGACY & value.keys(): error(f"{label}: unsupported legacy field {key}")
        return value
    def list_(value, label):
        if not isinstance(value, list):
            error(f"{label}: must be a list")
            return []
        return value
    def strings(value, label):
        value = list_(value, label)
        if not all(isinstance(x, str) and x.strip() for x in value):
            error(f"{label}: requires non-empty strings")
            return []
        return value
    def enum(value, allowed, label):
        if not isinstance(value, str) or value not in allowed: error(f"{label}: invalid value {value!r}")
    def index(key):
        out = {}
        for i, raw in enumerate(list_(data.get(key, []), key)):
            item = object_(raw, f"{key}[{i}]")
            ident = item.get("id")
            if not isinstance(ident, str) or not ident.strip(): error(f"{key}[{i}]: missing id")
            elif ident in out: error(f"{key}: duplicate id {ident}")
            else: out[ident] = item
        return out
    def refs(item, key, known, label):
        vals = strings(item.get(key, []), f"{label}.{key}")
        if len(set(vals)) != len(vals): error(f"{label}.{key}: duplicates")
        for value in vals:
            if value not in known: error(f"{label}.{key}: unknown id {value}")
        return [value for value in vals if value in known]
    def geometry(value, label, required=False):
        if value is None:
            if required: error(f"{label}: dimensions required")
            return {}
        value = object_(value, label)
        if not positive(value.get("width")) or not positive(value.get("height")): error(f"{label}: dimensions must be positive finite numbers")
        enum(value.get("unit"), UNITS, f"{label}.unit")
        if value.get("unit") == "px" and any(positive(value.get(k)) and value[k] != int(value[k]) for k in ("width", "height")):
            error(f"{label}: pixel dimensions must be integers")
        return value
    def local_path(value, label, required=False):
        if not isinstance(value, str) or not value.strip():
            if required: error(f"{label}: local path required")
            return None
        if "://" in value:
            if required: error(f"{label}: must be a materialized local file for --check-files")
            return None
        path = Path(value)
        if not path.is_absolute(): path = base_dir / path
        if check_files and not path.is_file(): error(f"{label}: file does not exist")
        return path

    data = object_(data, "root")
    enum(stage, {"planning", "production", "final"}, "stage")
    if data.get("schema_version") != "1.0": error("schema_version must be '1.0'")
    project = object_(data.get("project"), "project")
    for key in ("id", "title", "brand_id", "language"):
        if not isinstance(project.get(key), str) or not project[key].strip(): error(f"project.{key}: required")
    enum(project.get("family"), {"single", "set", "multipage"}, "project.family")
    enum(project.get("deliverable_kind"), {"artwork", "prompt", "plan"}, "project.deliverable_kind")
    enum(project.get("direction"), {"ltr", "rtl"}, "project.direction")
    enum(project.get("target"), {"digital", "print", "both"}, "project.target")
    checkpoints = project.get("user_checkpoints_required", False)
    if not isinstance(checkpoints, bool): error("project.user_checkpoints_required: must be boolean")
    count = project.get("output_count")
    if not isinstance(count, int) or isinstance(count, bool) or count <= 0: error("project.output_count: positive integer required")
    sources, claims, assets, outputs, spreads = [index(k) for k in ("sources", "claims", "assets", "outputs", "spreads")]
    for sid, src in sources.items():
        enum(src.get("status"), {"current", "user_confirmed", "stale", "uncertain"}, f"source {sid}.status")
        if not isinstance(src.get("location"), str) or not src["location"].strip(): error(f"source {sid}: location required")
    for cid, claim in claims.items():
        enum(claim.get("status"), {"verified", "user_confirmed", "uncertain", "missing", "stale"}, f"claim {cid}.status")
        if not isinstance(claim.get("text"), str) or not claim["text"].strip(): error(f"claim {cid}: text required")
        sid = claim.get("source_id")
        if sid is not None and (not isinstance(sid, str) or sid not in sources): error(f"claim {cid}: unknown source_id")
        if claim.get("status") in {"verified", "user_confirmed"} and not sid: error(f"claim {cid}: factual status requires source")
    for aid, asset in assets.items():
        if not isinstance(asset.get("role"), str) or not asset["role"].strip(): error(f"asset {aid}: role required")
        sid = asset.get("source_id")
        if sid is not None and (not isinstance(sid, str) or sid not in sources): error(f"asset {aid}: unknown source_id")
        if not isinstance(asset.get("exact_master", False), bool): error(f"asset {aid}: exact_master must be boolean")
        if not (asset.get("location") or asset.get("binding_id")): error(f"asset {aid}: actual location or binding_id required")
        path = local_path(asset.get("location"), f"asset {aid}")
        if check_files and path and path.is_file() and asset.get("sha256"):
            if hashlib.sha256(path.read_bytes()).hexdigest() != asset["sha256"]: error(f"asset {aid}: SHA-256 mismatch")

    deliverables, page_numbers, used_claims, used_sources = [], {}, set(), set()
    for oid, output in outputs.items():
        label = f"output {oid}"
        enum(output.get("kind"), {"deliverable", "component"}, f"{label}.kind")
        if output.get("kind") == "deliverable": deliverables.append(oid)
        if not isinstance(output.get("role"), str) or not output["role"].strip(): error(f"{label}: role required")
        enum(output.get("render_mode"), {"generated_visual", "composite", "layout_only"}, f"{label}.render_mode")
        enum(output.get("qa_status"), {"pending", "passed", "failed"}, f"{label}.qa_status")
        enum(output.get("user_approval"), {"not_requested", "pending", "approved", "rejected"}, f"{label}.user_approval")
        enum(output.get("production_clearance"), {"not_required", "pending", "cleared"}, f"{label}.production_clearance")
        dims = geometry(output.get("dimensions"), f"{label}.dimensions", stage in {"production", "final"} and project.get("deliverable_kind") == "artwork")
        source_refs = refs(output, "source_ids", sources, label)
        claim_refs = refs(output, "claim_ids", claims, label)
        refs(output, "asset_ids", assets, label)
        children = refs(output, "component_ids", outputs, label)
        parents = refs(output, "parent_ids", outputs, label)
        used_sources.update(source_refs); used_claims.update(claim_refs)
        required = strings(output.get("required_copy", []), f"{label}.required_copy")
        visible = strings(output.get("visible_copy", []), f"{label}.visible_copy")
        runtime = object_(output.get("runtime", {}), f"{label}.runtime")
        requires_tags = runtime.get("requires_tags", False)
        if not isinstance(requires_tags, bool): error(f"{label}: requires_tags must be boolean")
        expected = strings(runtime.get("expected_tags", []), f"{label}.expected_tags")
        registry = strings(runtime.get("registry", []), f"{label}.registry")
        if len(expected) != len(set(expected)): error(f"{label}: duplicate expected tags")
        for tag in expected + registry:
            if not TAG.fullmatch(tag): error(f"{label}: malformed runtime tag {tag}")
        prompt = runtime.get("prompt")
        mode = output.get("render_mode")
        if mode != "generated_visual":
            if prompt or expected or requires_tags: error(f"{label}: non-generative output cannot carry a generation prompt/tag requirement")
            if mode == "layout_only" and children: error(f"{label}: layout_only cannot contain generated components")
        else:
            if stage in {"production", "final"} and not isinstance(prompt, str): error(f"{label}: generation prompt required")
            if isinstance(prompt, str):
                if not prompt.strip(): error(f"{label}: prompt is empty")
                if requires_tags:
                    if not expected or not registry: error(f"{label}: required tag set and canonical registry must be non-empty")
                    if not set(expected) <= set(registry): error(f"{label}: non-canonical tag")
                    first = prompt.splitlines()[0] if prompt.splitlines() else ""
                    actual = TAG.findall(first)
                    if not re.match(r"^Use\b", first) or set(actual) != set(expected) or len(actual) != len(set(actual)):
                        error(f"{label}: invalid first-line tag binding")
                    if set(TAG.findall(prompt)) != set(expected): error(f"{label}: undeclared/missing tag in prompt body")
                elif expected:
                    error(f"{label}: expected tags require a tag-requiring runtime")
        if output.get("kind") == "component":
            if not parents: error(f"{label}: component needs parents")
            if mode != "generated_visual": error(f"{label}: components must be generated_visual")
        elif parents: error(f"{label}: deliverable cannot declare parent_ids")
        for child in children:
            comp = outputs.get(child, {})
            comp_parents = comp.get("parent_ids") if isinstance(comp.get("parent_ids"), list) else []
            if comp.get("kind") != "component" or oid not in comp_parents: error(f"{label}: inconsistent component relationship {child}")
            if mode != "composite": error(f"{label}: components require composite parent")
        for parent in parents:
            owner = outputs.get(parent, {})
            owner_children = owner.get("component_ids") if isinstance(owner.get("component_ids"), list) else []
            if owner.get("kind") != "deliverable" or oid not in owner_children: error(f"{label}: inconsistent parent relationship {parent}")
        if project.get("family") == "multipage" and output.get("kind") == "deliverable":
            page = output.get("page_number")
            if not isinstance(page, int) or isinstance(page, bool) or page <= 0: error(f"{label}: positive page_number required")
            elif page in page_numbers: error(f"{label}: duplicate page_number")
            else: page_numbers[page] = oid
        if stage == "final":
            if output.get("qa_status") != "passed" or not isinstance(output.get("inspection_note"), str) or not output["inspection_note"].strip(): error(f"{label}: final requires passed QA and inspection note")
            if project.get("deliverable_kind") == "artwork" and set(required) - set(visible): error(f"{label}: missing exact required copy")
            if project.get("deliverable_kind") == "prompt" and any(s not in (prompt or "") for s in required): error(f"{label}: prompt omits exact required copy")
            if output.get("user_approval") == "rejected" or checkpoints and output.get("user_approval") != "approved": error(f"{label}: requested approval not satisfied")
            if project.get("deliverable_kind") == "artwork":
                path = local_path(output.get("artifact_path"), f"{label}.artifact_path", True)
                if check_files and path and path.is_file():
                    check_geometry(path, dims, label, errors, warnings)
                if project.get("target") in {"print", "both"} and output.get("kind") == "deliverable":
                    if not isinstance(output.get("production_spec"), dict) or not output["production_spec"] or output.get("production_clearance") != "cleared": error(f"{label}: final print requires production specification and clearance")
    for cid in used_claims:
        claim = claims[cid]
        sid = claim.get("source_id")
        if isinstance(sid, str) and sid in sources: used_sources.add(sid)
        if stage == "final" and claim.get("status") not in {"verified", "user_confirmed"}: error(f"claim {cid}: unresolved fact used in final")
    if stage == "final":
        for sid in used_sources:
            if sources[sid].get("status") not in {"current", "user_confirmed"}: error(f"source {sid}: unreliable source used in final")
        if len(deliverables) != count: error("final deliverable count differs from output_count")
        if project.get("family") == "single" and len(deliverables) != 1: error("single family requires exactly one deliverable")
        if project.get("family") == "multipage" and sorted(page_numbers) != list(range(1, len(deliverables) + 1)): error("final page sequence must start at 1 and be contiguous")
    seen_spread_members = set()
    for sid, spread in spreads.items():
        members = refs(spread, "output_ids", outputs, f"spread {sid}")
        enum(spread.get("relationship"), {"continuous", "paired"}, f"spread {sid}.relationship")
        if len(members) != 2 or len(set(members)) != 2: error(f"spread {sid}: two distinct outputs required")
        else:
            nums = [outputs[m].get("page_number") for m in members]
            if not all(isinstance(n, int) and not isinstance(n, bool) and n > 0 for n in nums) or abs(nums[0] - nums[1]) != 1: error(f"spread {sid}: consecutive page numbers required")
        for member in members:
            if member in seen_spread_members: error(f"spread {sid}: page belongs to multiple spreads")
            seen_spread_members.add(member)
        if "left_output_id" in spread or "right_output_id" in spread:
            mapping = [spread.get("left_output_id"), spread.get("right_output_id")]
            if not all(isinstance(v, str) for v in mapping) or set(mapping) != set(members): error(f"spread {sid}: invalid physical page mapping")
    for i, raw in enumerate(list_(data.get("unresolved", []), "unresolved")):
        item = object_(raw, f"unresolved[{i}]")
        enum(item.get("severity"), {"info", "warning", "critical"}, f"unresolved[{i}].severity")
        if item.get("severity") == "critical":
            (errors if stage == "final" else warnings).append("critical unresolved item remains")
    if not check_files: warnings.append("Structure only: local files, pixels and factual truth were not certified")
    return errors, warnings


def check_geometry(path, dims, label, errors, warnings):
    if not dims or not all(positive(dims.get(k)) for k in ("width", "height")): return
    ext = path.suffix.lower()
    try:
        if ext in {".png", ".jpg", ".jpeg", ".webp", ".tif", ".tiff"}:
            from PIL import Image
            with Image.open(path) as image:
                image.verify()
            with Image.open(path) as image:
                if dims.get("unit") == "px" and image.size != (dims["width"], dims["height"]): errors.append(f"{label}: actual raster dimensions differ")
                elif dims.get("unit") != "px": warnings.append(f"{label}: physical raster geometry needs resolution/profile review")
        elif ext == ".pdf":
            from pypdf import PdfReader
            pages = PdfReader(path).pages
            factor = {"pt": 1, "in": 72, "mm": 72/25.4, "cm": 72/2.54}.get(dims.get("unit"))
            if factor is None: warnings.append(f"{label}: PDF physical dimensions cannot be checked from px alone")
            else:
                for page in pages:
                    if abs(float(page.trimbox.width) - dims["width"]*factor) > .5 or abs(float(page.trimbox.height) - dims["height"]*factor) > .5:
                        errors.append(f"{label}: actual PDF trim dimensions differ"); break
        else: warnings.append(f"{label}: geometry not automatically checked for {ext}")
    except ImportError: warnings.append(f"{label}: optional geometry reader unavailable")
    except Exception as exc: errors.append(f"{label}: invalid/unreadable artifact ({type(exc).__name__})")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest")
    parser.add_argument("--stage", choices=["planning", "production", "final"], default="planning")
    parser.add_argument("--check-files", action="store_true")
    args = parser.parse_args()
    try:
        errors, warnings = validate(load(args.manifest), args.stage, Path(args.manifest).resolve().parent, args.check_files)
    except (OSError, ValueError, ImportError, TypeError) as exc:
        errors, warnings = [f"Cannot read manifest: {exc}"], []
    for message in errors: print("ERROR:", message)
    for message in warnings: print("WARN:", message)
    print(f"Errors: {len(errors)}; warnings: {len(warnings)}")
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
