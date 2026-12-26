#!/usr/bin/env python3
"""Regression checks for real failure cases; no external/media production."""
import copy
import tempfile
import unittest
from pathlib import Path
from validate_project import validate


def base():
    return {
        "schema_version": "1.0",
        "project": {"id": "p", "title": "Poster", "brand_id": "b", "family": "single", "deliverable_kind": "artwork", "language": "fa", "direction": "rtl", "target": "digital", "output_count": 1, "user_checkpoints_required": False},
        "sources": [{"id": "s", "location": "supplied-brief", "status": "current"}],
        "claims": [{"id": "c", "text": "Supplied statement", "source_id": "s", "status": "verified"}],
        "assets": [{"id": "a", "role": "logo", "location": "logo.svg", "exact_master": True, "source_id": "s"}],
        "outputs": [{"id": "o", "kind": "deliverable", "role": "poster", "render_mode": "composite", "dimensions": {"width": 1080, "height": 1350, "unit": "px"}, "required_copy": ["متن دقیق"], "visible_copy": ["متن دقیق"], "source_ids": ["s"], "claim_ids": ["c"], "asset_ids": ["a"], "component_ids": [], "parent_ids": [], "runtime": {"requires_tags": False, "expected_tags": [], "registry": [], "prompt": None}, "artifact_path": "poster.png", "qa_status": "passed", "inspection_note": "Actual artwork inspected at detail and viewing size", "user_approval": "not_requested", "production_clearance": "not_required"}],
        "spreads": [], "unresolved": []
    }


class Checks(unittest.TestCase):
    def good(self, data, stage="final"):
        errors, _ = validate(data, stage)
        self.assertEqual(errors, [])
    def bad(self, change, token, stage="final"):
        data = base(); change(data)
        errors, _ = validate(data, stage)
        self.assertTrue(any(token in e for e in errors), errors)
    def test_baseline_and_no_user_approval_funnel(self): self.good(base())
    def test_version(self): self.bad(lambda d: d.update(schema_version="9"), "schema_version")
    def test_negative_dimensions(self): self.bad(lambda d: d["outputs"][0]["dimensions"].update(width=-1), "positive finite")
    def test_nan_dimensions(self): self.bad(lambda d: d["outputs"][0]["dimensions"].update(width=float("nan")), "positive finite")
    def test_boolean_dimensions(self): self.bad(lambda d: d["outputs"][0]["dimensions"].update(width=True), "positive finite")
    def test_missing_dimensions(self): self.bad(lambda d: d["outputs"][0].pop("dimensions"), "dimensions required")
    def test_count_mismatch(self): self.bad(lambda d: d["project"].update(output_count=8), "deliverable count")
    def test_duplicate_assets(self): self.bad(lambda d: d["assets"].append(copy.deepcopy(d["assets"][0])), "duplicate id")
    def test_unknown_claim(self): self.bad(lambda d: d["outputs"][0].update(claim_ids=["missing"]), "unknown id")
    def test_unknown_claim_source(self): self.bad(lambda d: d["claims"][0].update(source_id="missing"), "unknown source_id")
    def test_uncertain_fact(self): self.bad(lambda d: d["claims"][0].update(status="uncertain"), "unresolved fact")
    def test_stale_source(self): self.bad(lambda d: d["sources"][0].update(status="stale"), "unreliable source")
    def test_critical_blocker(self): self.bad(lambda d: d["unresolved"].append({"severity": "critical", "note": "Missing specification"}), "critical unresolved")
    def test_exact_copy(self): self.bad(lambda d: d["outputs"][0].update(visible_copy=["متن تغییرکرده"]), "missing exact")
    def test_approval_invalid(self): self.bad(lambda d: d["outputs"][0].update(user_approval="magic"), "invalid value")
    def test_approval_required(self): self.bad(lambda d: d["project"].update(user_checkpoints_required=True), "approval not satisfied")
    def test_qa_missing(self): self.bad(lambda d: d["outputs"][0].update(qa_status="pending"), "passed QA")
    def test_inspection_missing(self): self.bad(lambda d: d["outputs"][0].update(inspection_note=""), "inspection note")
    def test_artifact_missing(self): self.bad(lambda d: d["outputs"][0].update(artifact_path=None), "local path required")
    def test_print_clearance(self): self.bad(lambda d: d["project"].update(target="print"), "production specification")
    def test_legacy(self): self.bad(lambda d: d.update(assets_used=[]), "legacy")
    def test_malformed_container(self): self.bad(lambda d: d.update(outputs="not a list"), "must be a list")
    def test_layout_cannot_generate(self): self.bad(lambda d: d["outputs"][0].update(render_mode="layout_only", runtime={"prompt": "Create"}), "non-generative")
    def test_prompt_without_tags_is_valid(self):
        d=base(); d["outputs"][0].update(render_mode="generated_visual", runtime={"requires_tags":False, "prompt":"Create an original conceptual image."}); self.good(d)
    def test_prompt_only_does_not_claim_artifact(self):
        d=base(); d["project"].update(deliverable_kind="prompt"); d["outputs"][0].update(render_mode="generated_visual", artifact_path=None, dimensions=None, visible_copy=[], runtime={"requires_tags":False, "prompt":"Create an original image with exact copy: متن دقیق"}); self.good(d)
    def test_prompt_copy_must_be_carried(self):
        def mutate(d):
            d["project"].update(deliverable_kind="prompt")
            d["outputs"][0].update(render_mode="generated_visual",runtime={"requires_tags":False,"prompt":"Create an image."})
        self.bad(mutate,"prompt omits")
    def test_plan_does_not_claim_visible_pixels(self):
        d=base(); d["project"].update(deliverable_kind="plan"); d["outputs"][0].update(artifact_path=None,dimensions=None,visible_copy=[]); self.good(d)
    def test_component_is_not_an_extra_deliverable(self):
        d=base(); comp=copy.deepcopy(d["outputs"][0]); comp.update(id="c1",kind="component",parent_ids=["o"],required_copy=[],visible_copy=[],render_mode="generated_visual",runtime={"requires_tags":False,"prompt":"Create supporting imagery."})
        d["outputs"][0]["component_ids"]=["c1"]; d["outputs"].append(comp); self.good(d)
    def test_orphan_component_blocked(self):
        def mutate(d):
            comp=copy.deepcopy(d["outputs"][0]); comp.update(id="c1",kind="component",parent_ids=[],render_mode="generated_visual",runtime={"requires_tags":False,"prompt":"Create supporting imagery."});d["outputs"].append(comp)
        self.bad(mutate,"component needs parents")
    def test_rtl_spread(self):
        d=base(); d["project"].update(family="multipage",output_count=2)
        d["outputs"][0].update(page_number=1)
        second=copy.deepcopy(d["outputs"][0]); second.update(id="o2",page_number=2); d["outputs"].append(second)
        d["spreads"]=[{"id":"sp","output_ids":["o","o2"],"relationship":"paired","left_output_id":"o2","right_output_id":"o"}];self.good(d)
    def test_nonadjacent_spread_blocked(self):
        def mutate(d):
            d["project"].update(family="multipage",output_count=2);d["outputs"][0].update(page_number=1)
            second=copy.deepcopy(d["outputs"][0]);second.update(id="o2",page_number=3);d["outputs"].append(second)
            d["spreads"]=[{"id":"sp","output_ids":["o","o2"],"relationship":"paired"}]
        self.bad(mutate,"consecutive")
    def tagged(self, prompt):
        d=base(); d["outputs"][0].update(render_mode="generated_visual", runtime={"requires_tags":True,"expected_tags":["@Product"],"registry":["@Product"],"prompt":prompt}); return d
    def test_tag_binding_valid(self): self.good(self.tagged("Use @Product as exact reference.\nCreate a scene."))
    def test_tag_first_line_missing(self):
        e,_=validate(self.tagged("Create the scene.\nUse @Product."),"final"); self.assertTrue(any("first-line" in x for x in e))
    def test_extra_tag_body(self):
        e,_=validate(self.tagged("Use @Product as reference.\nAdd @Wrong."),"final"); self.assertTrue(any("prompt body" in x for x in e))
    def test_page_zero(self):
        def mutate(d): d["project"].update(family="multipage"); d["outputs"][0].update(page_number=0)
        self.bad(mutate,"positive page_number")
    def test_unknown_spread_output(self):
        self.bad(lambda d: d["spreads"].append({"id":"s1","output_ids":["o","missing"],"relationship":"continuous"}),"unknown id")
    def test_planning_allows_unfinished_work(self):
        d=base(); d["outputs"][0].update(dimensions=None,visible_copy=[],artifact_path=None,qa_status="pending",inspection_note=""); self.good(d,"planning")
    def test_local_file_checks(self):
        d=base()
        with tempfile.TemporaryDirectory() as td:
            errors,_=validate(d,"final",td,True)
            self.assertTrue(any("file does not exist" in x for x in errors))
    def test_raster_geometry(self):
        try:
            from PIL import Image
        except ImportError: self.skipTest("Pillow unavailable")
        d=base(); d["assets"]=[]; d["outputs"][0]["asset_ids"]=[]
        with tempfile.TemporaryDirectory() as td:
            Image.new("RGB",(100,100)).save(Path(td)/"poster.png")
            errors,_=validate(d,"final",td,True)
            self.assertTrue(any("actual raster dimensions differ" in x for x in errors))


if __name__ == "__main__": unittest.main(verbosity=2)
