// Two real claims with real published pages, read by hand on 1 January 2027. The
// short quotes are word for word. They go through the same checks as live ones.
import { cleanTrace } from './real.js';

const make = ({ headline, sources, out }) => ({ ...cleanTrace(headline, sources.map(s => ({ from: 'link', ...s })), out), saved: true, date: '2027-01-01' });
const IARC18 = 'each 50 gram portion of processed meat eaten daily increases the risk of colorectal cancer by 18%';

export const EXAMPLES = {
  bacon: { chip: 'Bacon is as bad as smoking', file: make({
    headline: 'Bacon raises your cancer risk by 18%, as bad as smoking',
    sources: [
      { id: 's1', name: 'NPR', url: 'https://www.npr.org/sections/thesalt/2015/10/26/451211964/bad-day-for-bacon-processed-red-meats-cause-cancer-says-who', text: 'The World Health Organization has put bacon, hot dogs and sausages in the same category of cancer risk as tobacco smoking. | eating about 1.8 ounces of processed meat daily will increase the risk of colorectal cancer by about 18 percent' },
      { id: 's2', name: 'CBC News', url: 'https://www.cbc.ca/1.3288355', text: "Processed meat can cause colon cancer, World Health Organization says | increases the risk of colorectal cancer about 18 per cent per 50 gram portion eaten daily | In relative terms, that's about one-tenth of the cancer risk associated with cigarette smoking." },
      { id: 's3', name: 'PBS NewsHour', url: 'https://www.pbs.org/newshour/science/red-meat-bacon-hot-dogs-processed-meats-cause-cancer-dangerous-smoking', text: 'Bacon, hot dogs and processed meats cause cancer, WHO says | colorectal cancer risk increases by 18 percent for every 50 grams (1.7 ounces) eaten each day.' },
      { id: 's4', name: 'ScienceDaily', url: 'https://www.sciencedaily.com/releases/2015/10/151027135116.htm', text: `The experts concluded that ${IARC18}.` },
      { id: 's5', name: 'Full Fact', url: 'https://fullfact.org/health/processed-meat-isnt-big-cause-cancer-smoking', text: `Processed meat isn't as big a cause of cancer as smoking | The experts concluded that ${IARC18}.` },
      { id: 's6', name: 'IARC, the WHO cancer agency', url: 'https://www.iarc.who.int/wp-content/uploads/2018/07/pr240_E.pdf', text: `The experts concluded that ${IARC18}.` },
      { id: 's7', name: 'IARC questions and answers', url: 'https://www.iarc.who.int/wp-content/uploads/2018/11/Monographs-QA_Vol114.pdf', text: 'this does NOT mean that they are all equally dangerous' },
    ],
    out: {
      parts: [{ quote: 'Bacon raises your cancer risk by 18%', number: 18, how: 'exact' }, { quote: 'as bad as smoking', number: null }],
      sources: [
        { id: 's1', kind: 'story', based_on: { id: 's6', quote: 'The World Health Organization has put bacon, hot dogs and sausages' } }, { id: 's2', kind: 'story', based_on: { id: 's6', quote: 'World Health Organization says' } },
        { id: 's3', kind: 'story', based_on: { id: 's6', quote: 'WHO says' } }, { id: 's4', kind: 'story', based_on: { id: 's6', quote: 'The experts concluded that' } },
        { id: 's5', kind: 'check', based_on: { id: 's6', quote: 'The experts concluded that' } }, { id: 's6', kind: 'original' }, { id: 's7', kind: 'original' }],
      evidence: [
        { part: 0, source: 's6', stance: 'narrower', number: 18, quote: IARC18, missing: 'It means one cancer, of the bowel, and eating 50 grams every day.' },
        { part: 0, source: 's2', stance: 'narrower', number: 18, quote: 'increases the risk of colorectal cancer about 18 per cent per 50 gram portion eaten daily', missing: 'Per 50 grams, every day.' },
        { part: 1, source: 's7', stance: 'contradicts', quote: 'this does NOT mean that they are all equally dangerous' },
        { part: 1, source: 's1', stance: 'narrower', quote: 'in the same category of cancer risk as tobacco smoking', missing: 'The same list means the evidence is as strong, not that the danger is as big.' },
        { part: 1, source: 's2', stance: 'contradicts', quote: "In relative terms, that's about one-tenth of the cancer risk associated with cigarette smoking." },
        { part: 1, source: 's5', stance: 'contradicts', quote: "Processed meat isn't as big a cause of cancer as smoking" }],
      lines: ['Eating 50 grams of processed meat every day increases the risk of colorectal cancer by 18%, says the WHO cancer agency.'],
    } }) },
  goldfish: { chip: 'You focus less than a goldfish', file: make({
    headline: 'Your attention span is now 8 seconds, shorter than a goldfish',
    sources: [
      { id: 's1', name: 'TIME', url: 'https://time.com/3858309/attention-spans-goldfish/', text: 'according to a new study from Microsoft Corp., people now generally lose concentration after eight seconds | The average attention span for the notoriously ill-focused goldfish is nine seconds' },
      { id: 's2', name: 'IFLScience', url: 'https://iflscience.com/brain/do-you-have-lower-attention-span-goldfish', text: 'Average attention span has now dropped to eight seconds | according to a study by Microsoft Corporation' },
      { id: 's3', name: 'Phys.org', url: 'https://m.phys.org/news/2015-05-microsoft-human-attention-span-lags.html', text: 'the average attention span for the respondents and volunteers was just eight seconds | Microsoft has conducted a study | Microsoft study claims human attention span now lags behind goldfish' },
      { id: 's4', name: 'Fox News', url: 'https://www.foxnews.com/tech/our-attention-span-is-now-worse-than-a-goldfishs.print', text: "the jittery low of eight seconds today | Microsoft reached this conclusion after surveying more than 2,000 Canadians | Our attention span is now worse than a goldfish's" },
      { id: 's5', name: 'Fast Company', url: 'https://www.fastcompany.com/91023619/8-second-attention-span-is-bs-this-is-why', text: "The 8-second attention span is BS. This is why | In 2015 Microsoft announced the average human attention span was just eight seconds | Microsoft's marketing team had pulled the number from a firm called Statistic Brain | could not provide a credible source" },
    ],
    out: {
      parts: [{ quote: 'Your attention span is now 8 seconds', number: 8, how: 'exact' }, { quote: 'shorter than a goldfish', number: null }],
      sources: [
        { id: 's1', kind: 'story', based_on: { name: 'Microsoft', quote: 'according to a new study from Microsoft Corp.' } }, { id: 's2', kind: 'story', based_on: { name: 'Microsoft', quote: 'according to a study by Microsoft Corporation' } },
        { id: 's3', kind: 'story', based_on: { name: 'Microsoft', quote: 'Microsoft has conducted a study' } }, { id: 's4', kind: 'story', based_on: { name: 'Microsoft', quote: 'Microsoft reached this conclusion' } },
        { id: 's5', kind: 'check', based_on: { name: 'Microsoft', quote: 'In 2015 Microsoft announced' } }],
      evidence: [
        { part: 0, source: 's5', stance: 'contradicts', quote: 'The 8-second attention span is BS. This is why' }, { part: 0, source: 's2', stance: 'supports', number: 8, quote: 'Average attention span has now dropped to eight seconds' },
        { part: 0, source: 's1', stance: 'supports', number: 8, quote: 'people now generally lose concentration after eight seconds' }, { part: 0, source: 's4', stance: 'supports', number: 8, quote: 'the jittery low of eight seconds today' },
        { part: 1, source: 's4', stance: 'supports', quote: "Our attention span is now worse than a goldfish's" }, { part: 1, source: 's3', stance: 'supports', quote: 'Microsoft study claims human attention span now lags behind goldfish' }],
      trail: [{ from: 'Microsoft', to: 'Statistic Brain', source: 's5', quote: "Microsoft's marketing team had pulled the number from a firm called Statistic Brain" }],
      lines: [],
    } }) },
};
