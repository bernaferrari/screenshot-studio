import {usage} from '../cli/commands';
import {parseCli} from './cli-args';
import {checkListing, type Issue} from './check';
import {exportListing} from './export';
import {requireListing} from './project';

type Finding = Omit<Issue, 'level' | 'code'> & {
  level: 'error' | 'warning' | 'info'; code?: string; kind?: string; index?: number; feature?: string;
};

/** Review current inputs and renders together. Never infer readiness from a previous partial export. */
export async function reviewListing(listing = requireListing()) {
  const {ok, counted, issues} = checkListing(listing);
  const problems: Finding[] = [...issues];
  const result = ok ? await exportListing({listing, dryRun: true, log() {}}) : undefined;
  if (result) {
    if (result.error) problems.push({level: 'error', file: 'export', message: result.error});
    for (const issue of result.diagnostics) {
      if (['placeholder', 'store-limit', 'listing'].includes(issue.code)) continue;
      problems.push({...issue, feature: result.cards.find(c => c.file === issue.file)?.feature});
    }
    for (const card of result.cards) for (const issue of card.diagnostics) {
      problems.push({...issue, feature: card.feature});
    }
  }
  const rank = {error: 0, warning: 1, info: 2};
  problems.sort((a, b) => rank[a.level] - rank[b.level]);
  const changes = result?.cards.filter(card => typeof card.visualChange === 'string' || card.visualChange?.changedPercent)
    .map(({file, visualChange}) => ({file, visualChange})) ?? [];
  return {changes, ready: !!result?.ok && problems.every(p => p.level === 'info'), ...counted, rendered: result?.cards.length ?? 0, problems};
}

export async function run(argv: string[]): Promise<number> {
  const {values} = parseCli(argv, {json: {type: 'boolean'}}, {usage: usage('review')});
  let review: Awaited<ReturnType<typeof reviewListing>>;
  try { review = await reviewListing(); }
  catch (error) {
    const message = (error as Error).message;
    if (values.json) console.log(JSON.stringify({ready: false, problems: [{level: 'error', file: 'studio.json', message}]}));
    else console.error(message);
    return 1;
  }
  if (values.json) console.log(JSON.stringify(review, null, 2));
  else {
    for (const {file, visualChange} of review.changes)
      console.log(`${file}  ${typeof visualChange === 'string' ? visualChange : visualChange?.changedPercent + '% changed'}`);
    for (const p of review.problems) console.log(`${p.level}  ${p.file} ${p.path ?? ''} ${p.message}${p.fix ? '\n  → ' + p.fix : ''}`);
    console.log(`${review.rendered} rendered, ${review.problems.length} findings. ${review.ready ? 'Ready' : 'Needs review'}.`);
  }
  return review.ready ? 0 : 1;
}
