import { describe,it,expect } from "vitest";
import { validateNoteMatches } from "@/features/brand-owner-note/matching";
const id="11111111-1111-4111-8111-111111111111", foreign="22222222-2222-4222-8222-222222222222";
describe("Grounded owner-note matching",()=>{
  it("keeps relevant verbatim excerpts and deduplicates questions",()=>{
    const result=validateNoteMatches({matches:[{questionId:id,text:"رنگ بنفش",confidence:.95},{questionId:id,text:"رنگ بنفش",confidence:.9}]},"رنگ بنفش انتخاب شد",[id]);
    expect(result).toEqual([{questionId:id,text:"رنگ بنفش"}]);
  });
  it("rejects invented answer text",()=>{
    expect(()=>validateNoteMatches({matches:[{questionId:id,text:"Invented revenue",confidence:1}]},"Color is purple",[id])).toThrow("not present");
  });
  it("excludes foreign IDs and uncertain matches",()=>{
    expect(validateNoteMatches({matches:[{questionId:foreign,text:"Color",confidence:1},{questionId:id,text:"Color",confidence:.6}]},"Color",[id])).toEqual([]);
  });
  it("supports unrelated notes without writing any answers",()=>expect(validateNoteMatches({matches:[]},"Hello",[id])).toEqual([]));
});
