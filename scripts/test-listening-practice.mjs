import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {convertListeningPractice,importListeningPractice} from './import-listening-practice.mjs';

const require=createRequire(import.meta.url);
async function loadTs(filename){
  const source=await fs.readFile(new URL(`../${filename}`,import.meta.url),'utf8'),exports={};
  const explanation=filename.endsWith('/question-answer.tsx')?await loadTs('src/components/question-explanation.tsx'):undefined;
  const grammarAnswers=filename.endsWith('/question-explanation.tsx')?await loadTs('src/data/grammar-answers.ts'):undefined;
  const intensive=filename.endsWith('/question-explanation.tsx')?await loadTs('src/components/intensive-listening.tsx'):undefined;
  const subtitles=filename.endsWith('/intensive-listening.tsx')?await loadTs('src/data/listening-subtitles.ts'):undefined;
  const tips=filename.endsWith('/score-report.tsx')?await loadTs('src/components/study-tips.tsx'):undefined;
  vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText,
    {exports,require:name=>name==='@/lib/i18n'?{useI18n:()=>({t:(text,params={})=>text.replace(/\{(\w+)\}/g,(match,key)=>String(params[key]??match))})}:name==='@/components/rich-content'?{default:({text})=>React.createElement('p',null,text)}:
      name==='@/components/question-explanation'?explanation:
      name==='@/components/japanese-dictionary'?{JapaneseDictionaryHint:()=>null}:
      name==='@/components/intensive-listening'?intensive:
      name==='@/data/listening-subtitles'?subtitles:
      name==='./listening-subtitles/202607n1.json'?{default:require('../src/data/listening-subtitles/202607n1.json')}:
      name==='./listening-player'?{default:()=>null}:
      name==='./study-tips'?tips:
      name==='@/components/passage-translation'?{default:()=>null}:
      name==='@/data/grammar-answers'?grammarAnswers:
      name==='@/data/practice-question'?{optionLabel:(question,id)=>question.options.find(o=>o.id===id)?.label??'未作答'}:require(name)});
  return exports;
}

test('only revealed answers for July 2026 N1 offer sentence playback, including shared questions',async()=>{
  const {default:QuestionAnswer}=await loadTs('src/app/practice/question-answer.tsx');
  const render=(question,revealAnswer)=>renderToStaticMarkup(React.createElement(QuestionAnswer,{
    question,selectedOptionId:'C',locked:revealAnswer,revealAnswer,showTranslation:false,onSelect(){}
  }));
  for(const paper of ['202607-N1','202607-N2','202512-N1']){
    const {questions}=require(`../src/data/imported-bank/questions/${paper}-4.json`);
    for(const question of [questions[0],...questions.slice(-2)]){
      assert.doesNotMatch(render(question,false),/逐句精听/);
      assert.equal(render(question,true).includes('逐句精听'),paper==='202607-N1',question.id);
    }
  }
});

test('all 30 questions use the correct recording, timing, and speaker across 430 non-overlapping cues',async()=>{
  const {listeningSource,loadListeningTrack,cueIndexAt}=await loadTs('src/data/listening-subtitles.ts');
  const {questions}=require('../src/data/imported-bank/questions/202607-N1-4.json');
  const exam=require('../src/data/listening-subtitles/202607n1.json');
  const tracks=new Map();
  assert.equal(questions.length,30);
  for(const question of questions){
    const source=listeningSource(question);
    assert.equal(source.reference,question.media.audio);
    const track=await loadListeningTrack(source);
    const original=exam.subtitles.filter(row=>'audio/202607n1/'+row.audio_file===question.media.audio);
    assert.ok(track.cues.length>0);
    assert.equal(track.cues.length,original.length);
    for(const [index,cue] of track.cues.entries()){
      assert.ok(cue.start>=(track.cues[index-1]?.end ?? 0) && cue.start<cue.end && cue.end<=track.duration);
      assert.equal(cue.start,original[index].start_ms/1000);
      assert.equal(cue.end,original[index].end_ms/1000);
      assert.equal(cue.text,original[index].text);
      assert.equal(cue.speaker,original[index].speaker);
      assert.equal(cueIndexAt(track.cues,cue.start),index);
      assert.equal(cueIndexAt(track.cues,cue.end-0.001),index);
    }
    if(source.file==='29.mp3'){
      const ask=question.sourceQuestionNumber===95?1:2;
      assert.equal(track.ask,ask);
      assert.equal(track.cues.find(cue=>cue.ask===ask)?.text,`質問${ask}`);
    }else assert.equal(track.ask,undefined);
    tracks.set(source.file,track);
  }
  assert.equal(tracks.size,29);
  assert.equal([...tracks.values()].flatMap(track=>track.cues).length,430);
  const first=tracks.get('1.mp3').cues;
  assert.equal(cueIndexAt(first,0),0);
  assert.equal(cueIndexAt(first,24.969),6);
  assert.equal(first[cueIndexAt(first,24.97)].text,'あ、はい。');
});

test('seeking during the long prep pause keeps continuous playback in place and moves single playback forward',async()=>{
  const {listeningSource,loadListeningTrack,cueIndexAt,sentenceSeek}=await loadTs('src/data/listening-subtitles.ts');
  const {questions}=require('../src/data/imported-bank/questions/202607-N1-4.json');
  const {cues}=await loadListeningTrack(listeningSource(questions[6]));
  const before=cueIndexAt(cues,35);
  assert.equal(cues[before].end,11.82);
  assert.equal(sentenceSeek(cues,35).index,before+1);
  assert.equal(sentenceSeek(cues,35).time,35.85);
  assert.equal(sentenceSeek(cues,36).time,36);
  assert.equal(sentenceSeek(cues,0).time,cues[0].start);
  assert.equal(sentenceSeek(cues,Infinity).time,cues.at(-1).end);
});

test('feedback and score UI show pending answer keys without red wrong-answer states or a fabricated zero score',async()=>{
  const question=convertListeningPractice(fixture()).questions[0];
  const component=await loadTs('src/app/practice/question-answer.tsx');
  const html=renderToStaticMarkup(React.createElement(component.default,{question,selectedOptionId:'B',locked:true,revealAnswer:true,onSelect(){}}));
  assert.match(html,/参考答案待补充/);assert.doesNotMatch(html,/回答错误|回答正确|bg-rose-50/);
  const scoring=await loadTs('src/lib/practice-scoring.ts'),report=await loadTs('src/components/score-report.tsx');
  const result=scoring.calculatePracticeScore({level:'N1',questions:[question]},{[question.id]:'B'});
  const summary=renderToStaticMarkup(React.createElement(report.default,{result}));
  assert.match(summary,/参考答案待补充/);assert.doesNotMatch(summary,/得分 0\/60/);
});

test('reviewed production keys grade choices and display partial versus complete listening results',async()=>{
  const registry=JSON.parse(await fs.readFile(new URL('../src/data/listening-answer-review/entries.json',import.meta.url),'utf8'));
  const component=await loadTs('src/app/practice/question-answer.tsx');
  const scoring=await loadTs('src/lib/practice-scoring.ts'),report=await loadTs('src/components/score-report.tsx');
  for(const name of new Set(registry.entries.map(row=>`${row.period}-${row.level}`))){
    const bank=JSON.parse(await fs.readFile(new URL(`../src/data/imported-bank/questions/${name}-4.json`,import.meta.url),'utf8'));
    const question=bank.questions.find(q=>q.correctOptionId!==null);
    for(const selectedOptionId of [question.correctOptionId,question.options.find(o=>o.id!==question.correctOptionId).id]){
      const html=renderToStaticMarkup(React.createElement(component.default,{question,selectedOptionId,locked:true,revealAnswer:true,onSelect(){}}));
      assert.match(html,selectedOptionId===question.correctOptionId?/回答正确/:/回答错误/);
      assert.match(html,/推导参考答案（非官方）/);
    }
    const known=bank.questions.filter(q=>q.correctOptionId!==null),answers=Object.fromEntries(known.map(q=>[q.id,q.correctOptionId]));
    const result=scoring.calculatePracticeScore(bank,answers);
    assert.equal(result.correct,known.length);assert.equal(result.gradedTotal,known.length);
    assert.equal(result.pendingAnswers,bank.questions.length-known.length);assert.equal(result.maxScore,60);
    const html=renderToStaticMarkup(React.createElement(report.default,{result}));
    if(result.pendingAnswers){assert.match(html,/部分答案待核对/);assert.doesNotMatch(html,/得分 60\/60/);}
    else{assert.equal(result.score,60);assert.match(html,/得分 60\/60/);}
  }
});

function fixture(){
  return {period:'202507',level:'N1',sourceFile:'source.json',checksum:'source-hash',questionCount:3,
    questions:[67,68,69].map((number,index)=>({id:`imported:202507:N1:4:${100+index}:${number}`,level:'N1',category:'听力',
      sourceObjectId:`question-${index}`,sourceParentId:index<2?'shared-parent':'next-parent',sourceIdentity:`source-${index}`,
      sourceQuestionNumber:number,instruction:'問題1 用紙の1から4',prompt:'',options:['A','B','C','D'].map((id,i)=>({id,label:String(i+1),text:String(i+1)})),explanation:['<p>听力原文</p>これは共有の音声です。']}))};
}

test('filename convention numbers parent recordings once and preserves source question IDs and missing answers',()=>{
  const source=fixture(),bank=convertListeningPractice(source);
  assert.deepEqual(bank.questions.map(q=>q.media.audio),['audio/202507n1/1.mp3','audio/202507n1/1.mp3','audio/202507n1/2.mp3']);
  assert.deepEqual(bank.questions.map(q=>q.id),source.questions.map(q=>q.id));
  assert.ok(bank.questions.every(q=>q.correctOptionId===null));
  assert.deepEqual(bank.questions[0].media.images,['pic/120250767.jpg']);
  assert.equal(bank.unavailable.length,0);
});

test('source audio and answer keys take priority; blank spoken options remain selectable without unnecessary images',()=>{
  const source=fixture();source.questions[0].media={audio:'audio/202507n1/original.mp3',images:[]};source.questions[0].correctOptionId='C';
  source.questions[1].instruction='問題4 用紙に何も印刷されていません。';source.questions[1].options.forEach(q=>q.text='<br>');
  const bank=convertListeningPractice(source);
  assert.equal(bank.questions[0].correctOptionId,'C');assert.equal(bank.questions[0].media.audio,'audio/202507n1/original.mp3');
  assert.deepEqual(bank.questions[1].media.images,[]);
  assert.ok(bank.questions[1].options.every(option=>option.text.includes('以音频为准')));
  source.questions[0].media.audio='audio/../bad.mp3';assert.throws(()=>convertListeningPractice(source),/audio path/);
});

test('illustrated N3 speech-response questions keep their picture path even when all three options are blank HTML',()=>{
  const source=fixture();source.questions[0].instruction='問題4 では、えを見ながら質問を聞いてください。';
  source.questions[0].options=source.questions[0].options.slice(0,3).map(option=>({...option,text:'<br>'}));
  const question=convertListeningPractice(source).questions[0];
  assert.deepEqual(question.media.images,['pic/120250767.jpg']);assert.equal(question.options.length,3);
});

test('numeric HTML entities in printed options still retain the required diagram path',()=>{
  const source=fixture();source.questions[0].options.forEach((option,index)=>option.text=index===3?'&#9315;':['①','②','③'][index]);
  const question=convertListeningPractice(source).questions[0];
  assert.deepEqual(question.media.images,['pic/120250767.jpg']);
});

test('all eight real exams expose 236 playable questions and 230 recording paths with six shared final recordings',async()=>{
  const drawer=await loadTs('src/app/practice/article-questions.ts');
  const directory=new URL('../src/data/frequency-listening/',import.meta.url);
  const index=JSON.parse(await fs.readFile(new URL('index.json',directory),'utf8'));
  let count=0,recordings=0,shared=0;
  for(const group of index.groups){
    const source=JSON.parse(await fs.readFile(new URL(`exams/${group.file}`,directory),'utf8'));
    const bank=JSON.parse(await fs.readFile(new URL(`../src/data/imported-bank/questions/${group.period}-${group.level}-4.json`,import.meta.url),'utf8'));
    assert.equal(bank.questions.length,source.questionCount);assert.equal(bank.unavailable.length,0);
    const paths=new Map();
    for(const q of bank.questions){const audio=q.media.audio;paths.set(audio,(paths.get(audio)??0)+1);assert(q.prompt.length);assert(q.options.every(o=>o.text.replace(/<[^>]*>/g,'').trim()));}
    const ids=new Set(source.questions.map(q=>q.id));assert.ok(bank.questions.every(q=>ids.has(q.id)));
    if(group.level!=='N3'){
      assert.equal(bank.questions.at(-1).media.audio,bank.questions.at(-2).media.audio);assert(bank.questions.at(-1).media.audio.endsWith('/29.mp3'));
      assert.equal(drawer.usesArticleDrawer(bank.questions.at(-1),bank.questions),true);
      assert.equal(drawer.articleGroup(bank.questions,bank.questions.at(-1)).length,2);
    }
    count+=bank.questions.length;recordings+=paths.size;shared+=[...paths.values()].filter(n=>n===2).length;
  }
  assert.equal(count,236);assert.equal(recordings,230);assert.equal(shared,6);
});

test('reimports are idempotent and preserve subsequently supplied reference answer keys',async()=>{
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'jlpt-listening-practice-'));
  try{
    const sourceDirectory=path.join(temp,'source'),outputDirectory=path.join(temp,'bank');
    await fs.mkdir(path.join(sourceDirectory,'exams'),{recursive:true});await fs.mkdir(path.join(outputDirectory,'questions'),{recursive:true});
    await fs.writeFile(path.join(sourceDirectory,'index.json'),JSON.stringify({groups:[{file:'202507-N1.json',period:'202507',level:'N1'}]}));
    await fs.writeFile(path.join(sourceDirectory,'exams/202507-N1.json'),JSON.stringify(fixture()));
    await fs.writeFile(path.join(outputDirectory,'index.json'),JSON.stringify({groups:[],report:{sourceRecords:0,containers:0}}));
    const first=await importListeningPractice({sourceDirectory,outputDirectory});assert.equal(first.questions,3);
    const filename=path.join(outputDirectory,'questions/202507-N1-4.json');
    const before=await fs.readFile(filename,'utf8'),manifest=await fs.readFile(path.join(outputDirectory,'index.json'),'utf8');
    await importListeningPractice({sourceDirectory,outputDirectory});assert.equal(await fs.readFile(filename,'utf8'),before);assert.equal(await fs.readFile(path.join(outputDirectory,'index.json'),'utf8'),manifest);
    const bank=JSON.parse(before);bank.questions[0].correctOptionId='B';await fs.writeFile(filename,JSON.stringify(bank));
    const result=await importListeningPractice({sourceDirectory,outputDirectory});assert.equal(result.pendingAnswers,2);
    assert.equal(JSON.parse(await fs.readFile(filename,'utf8')).questions[0].correctOptionId,'B');
    const updated=fixture();updated.questions[0].correctOptionId='D';await fs.writeFile(path.join(sourceDirectory,'exams/202507-N1.json'),JSON.stringify(updated));
    await importListeningPractice({sourceDirectory,outputDirectory});assert.equal(JSON.parse(await fs.readFile(filename,'utf8')).questions[0].correctOptionId,'D');
  }finally{await fs.rm(temp,{recursive:true,force:true});}
});
