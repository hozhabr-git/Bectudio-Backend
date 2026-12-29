import {beforeEach,afterEach,describe,it,expect,vi} from 'vitest';
const mocks=vi.hoisted(()=>({create:vi.fn(),direct:vi.fn()}));
vi.mock('@/lib/openrouter/client',()=>({getOpenRouterModel:()=> 'anthropic/claude-sonnet-5.5',getOpenRouterClient:()=>({chat:{completions:{create:mocks.create}}}),getOpenRouterClientForBrand:async()=>({chat:{completions:{create:mocks.create}}})}));
vi.mock('@/lib/openai/client',()=>({getOpenAIModel:()=> 'gpt-test',getOpenAIClient:mocks.direct,isOpenAIConfigError:()=>false}));
vi.mock('@/features/agents/brain/knowledge',()=>({searchBrandBrainKnowledge:async()=>({context:'LATEST OWNER ANSWER: blue',retrievedSources:[],displaySources:[]})}));
import {getBrandBrainModel,createBrandBrainResponse,openBrandBrainStream,toBrandBrainUserErrorMessage,isLLMBrainConfigError} from '@/features/agents/brain/llm';
import {DomainError} from '@/lib/errors';
beforeEach(()=>{vi.clearAllMocks();vi.stubEnv('BRAIN_TEXT_PROVIDER','openrouter');vi.stubEnv('LLM_PROVIDER','');vi.stubEnv('TEXT_PROVIDER','');});
afterEach(()=>vi.unstubAllEnvs());
describe('configured Brain text provider',()=>{
 it('defaults to OpenRouter instead of the direct OpenAI account',()=>{
  vi.stubEnv('BRAIN_TEXT_PROVIDER','');
  expect(getBrandBrainModel()).toBe('anthropic/claude-sonnet-5.5');
  expect(mocks.direct).not.toHaveBeenCalled();
 });
 it('reads the shared LLM provider ahead of a stale Brain-specific setting',()=>{
  vi.stubEnv('BRAIN_TEXT_PROVIDER','openai');
  vi.stubEnv('LLM_PROVIDER','openrouter');
  expect(getBrandBrainModel()).toBe('anthropic/claude-sonnet-5.5');
 });
 it('recognizes provider configuration and maps errors for the actual model',()=>{
  expect(isLLMBrainConfigError(new DomainError('openrouter_config','Missing provider key'))).toBe(true);
  expect(toBrandBrainUserErrorMessage({code:402},'anthropic/claude-sonnet-5.5')).toContain('OpenRouter');
  expect(toBrandBrainUserErrorMessage({status:401},'gpt-test')).toContain('OpenAI');
 });
 it('connects blocking chat to the configured existing provider with current answers',async()=>{
  mocks.create.mockResolvedValue({id:'answer',choices:[{message:{content:'Blue'}}],usage:{prompt_tokens:100,completion_tokens:10}});
  expect(getBrandBrainModel()).toBe('anthropic/claude-sonnet-5.5');
  expect((await createBrandBrainResponse({prompt:'What is the color?',brandId:'brand'})).answer).toBe('Blue');
  expect(mocks.create.mock.calls[0][0].messages[0].content).toContain('LATEST OWNER ANSWER: blue');
  expect(mocks.direct).not.toHaveBeenCalled();
 });
 it('streams text and final usage through the existing Brain event protocol',async()=>{
  mocks.create.mockResolvedValue((async function*(){yield {id:'chat',choices:[{delta:{content:'Blue'}}]};yield {id:'chat',choices:[{delta:{},finish_reason:'stop'}]};yield {id:'chat',choices:[],usage:{prompt_tokens:40,completion_tokens:2}};})());
  const events=[];
  for await(const event of await openBrandBrainStream({brandId:'brand',model:getBrandBrainModel(),prompt:'Color?',messages:[{role:'user',content:'Color?'}],knowledgeContext:'updated canvas'}))events.push(event);
  expect(events).toEqual([{type:'response.output_text.delta',delta:'Blue'},{type:'response.completed',response:{id:'chat',usage:{input_tokens:40,output_tokens:2}}}]);
 });
 it.each([
  [{error:{code:429,message:'Provider overloaded'}},'rate limiting'],
  [{choices:[{delta:{},finish_reason:'error'}]},'temporarily unavailable'],
  [{id:'chat',choices:[{delta:{content:'Partial'}}]},'interrupted'],
 ])('does not mark a failed or incomplete stream as completed',async(chunk,expected)=>{
  mocks.create.mockResolvedValue((async function*(){yield chunk;})());
  const events=[];
  let failure:unknown;
  try{
   for await(const event of await openBrandBrainStream({model:getBrandBrainModel(),prompt:'Color?',messages:[{role:'user',content:'Color?'}]}))events.push(event);
  }catch(error){failure=error;}
  expect(failure).toBeDefined();
  expect(toBrandBrainUserErrorMessage(failure,getBrandBrainModel())).toContain(expected);
  expect(events.some(event=>event.type==='response.completed')).toBe(false);
 });
});
