export function normalizeFormQuestions(questions) {
  if (!Array.isArray(questions) || questions.length < 1 || questions.length > 5) throw new Error('A form must contain between 1 and 5 questions.');
  return questions.map((question,index) => {
    const label=String(question?.label||'').trim();
    const type=question?.type||'short';
    if(!label||label.length>45)throw new Error(`Question ${index+1} needs a label of 1–45 characters.`);
    if(!['short','paragraph'].includes(type))throw new Error(`Question ${index+1} has an unsupported input type.`);
    return {id:`q${index+1}`,label,type,required:question.required!==false};
  });
}
