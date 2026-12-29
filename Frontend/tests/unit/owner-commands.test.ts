import {describe,it,expect} from 'vitest';
import {validateOwnerCommands} from '@/features/brand-owner-note/commands';
const id='11111111-1111-4111-8111-111111111111';
const questions=[{id,answer:'Purple; warm lighting'}];
const source='Change the primary color to blue';
const match={questionId:id,operation:'replace',text:'Blue; warm lighting',evidence:source,confidence:0.99};
describe('owner commands',()=>{
 it('turns the command into a result with an optimistic original-answer check',()=>{
  const result=validateOwnerCommands({reply:'Changed the primary color',matches:[match]},source,questions);
  expect(result.matches[0]).toMatchObject({operation:'replace',text:'Blue; warm lighting',expectedText:'Purple; warm lighting'});
  expect(result.matches[0].text).not.toContain('Change the');
 });
 it('supports explicitly clearing an answer',()=>expect(validateOwnerCommands({reply:'Cleared',matches:[{...match,operation:'clear',text:'',evidence:'Clear answer 73'}]},'Clear answer 73',questions).matches[0].text).toBe(''));
 it('can answer or clarify without making a change',()=>expect(validateOwnerCommands({reply:'Which answer should I change?',matches:[]},'Change that',questions).matches).toEqual([]));
 it('rejects actions grounded only in earlier conversation',()=>expect(()=>validateOwnerCommands({reply:'Changed',matches:[match]},'What is the color?',questions)).toThrow());
 it('rejects unknown, duplicate or low-confidence targets as a whole',()=>{
  for(const matches of [[{...match,questionId:'22222222-2222-4222-8222-222222222222'}],[match,match],[{...match,confidence:0.6}]])expect(()=>validateOwnerCommands({reply:'Changed',matches},source,questions)).toThrow();
 });
 it('rejects a clear command carrying answer text',()=>expect(()=>validateOwnerCommands({reply:'Changed',matches:[{...match,operation:'clear'}]},source,questions)).toThrow());
});
