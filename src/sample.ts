export type Question = {skill:string; stem:string; options:string[]; correct:number; why:string; quote:string}
export type Pair = {first:Question; retry:Question}
const skills = [
  ['Situation','The situation names the immediate reason for contacting the team.','Which opening tells the receiving nurse why you are calling now?','A new concern has come up during this round.','Which line belongs first when calling about a change?','I am calling about a change since handoff.'],
  ['Background','Background supplies earlier events or context relevant to the concern.','Which detail gives context about what happened earlier?','The same concern was documented last shift.','Which sentence gives background during a handoff?','A similar episode occurred before transfer.'],
  ['Recommendation','A recommendation or request states what you want the receiver to do next.','Which closing makes the next step explicit?','Could you review the change with me now?','Which line turns an update into a request?','Please confirm who will reassess the patient.']
]
export const sample:Pair[]=skills.map(([skill,quote,stem,answer,next,second],i)=>{
  function question(stem:string,answer:string,index:number):Question{
    const options = skill==='Background'?['I am concerned about this change.','Please review the situation.']:skill==='Situation'?['Something similar happened last week.','Please confirm the follow-up plan.']:['The concern began this morning.','I think this change is important.'];
    options.splice(index,0,answer);
    return {skill,quote,stem,options,correct:index,why:quote};
  }
  return {first:question(stem,answer,i),retry:question(next,second,(i+1)%3)};
});
