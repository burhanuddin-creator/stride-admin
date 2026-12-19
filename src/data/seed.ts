/**
 * The sample workspace every browser starts with (and returns to after "Reset demo workspace").
 * All records are fictional demonstration content written for this admin — not Stride's approved copy, and not
 * clinical advice. Images are generated illustrations from the approved Stride website package; they are labelled
 * as illustrations and never presented as photographs of Stride staff, patients or the clinic.
 * No real patient information, passwords or personal email addresses appear here (emails use example.com).
 */
import type { Article, Category } from '@/features/blogs/model';
import type { MediaItem } from '@/features/media/model';
import type { Person } from '@/features/people/model';
import type { WorkspaceSettings } from '@/features/settings/model';
import type { WorkspaceData } from './types';

export const SAMPLE_ADMIN_ID = 'person-admin';
export const SAMPLE_EDITOR_ID = 'person-editor';

const ILLUSTRATION_CREDIT = 'Generated illustration — Stride website image package';

function sampleMedia(
  id: string,
  file: string,
  name: string,
  alt: string,
  width: number,
  height: number,
  sizeBytes: number,
): MediaItem {
  return {
    id,
    name,
    src: `/sample-media/${file}`,
    alt,
    credit: ILLUSTRATION_CREDIT,
    width,
    height,
    mimeType: 'image/webp',
    sizeBytes,
    illustrative: true,
    source: 'sample',
    uploadedAt: '2026-10-01T15:00:00.000Z',
  };
}

export const SAMPLE_MEDIA: MediaItem[] = [
  sampleMedia('media-clinic-room', 'home-hero-clinic-logo-v2-800.webp', 'Sunlit treatment room', 'Illustration of a sunlit treatment room with the Stride logo above a therapy table.', 800, 533, 35686),
  sampleMedia('media-back', '02-back-pain-sciatica-appointment-800.webp', 'Back care session', 'A clinician guides rehabilitation for back pain and sciatica.', 800, 450, 46778),
  sampleMedia('media-shoulder', '03-shoulder-pain-appointment-800.webp', 'Shoulder care session', 'A clinician guides rehabilitation for shoulder pain.', 800, 450, 39418),
  sampleMedia('media-knee', '06-knee-pain-appointment-800.webp', 'Knee care session', 'A clinician guides rehabilitation for knee pain.', 800, 450, 42396),
  sampleMedia('media-foot', '07-foot-ankle-pain-appointment-800.webp', 'Foot and ankle session', 'A clinician guides rehabilitation for foot and ankle pain.', 800, 450, 34610),
  sampleMedia('media-balance', 'condition-balance-gait-disorders-v2-800.webp', 'Walking with support', 'An older man walks carefully with a cane and a companion nearby.', 800, 533, 43130),
  sampleMedia('media-strength', 'womens-strength-guidance.webp', 'Strength guidance', 'A coach gently guides a woman’s arm position as she and another woman hold dumbbells, both smiling.', 761, 507, 37488),
  sampleMedia('media-workstation', 'employer-ergonomic-guidance.webp', 'Workstation guidance', 'A physical therapist leans over a desk to give an office worker guidance on his workstation set-up.', 762, 504, 37224),
];

export const SAMPLE_CATEGORIES: Category[] = [
  { id: 'cat-first-visit', name: 'Your first visit', slug: 'your-first-visit', description: 'Preparing for and getting the most from appointments.' },
  { id: 'cat-movement', name: 'Everyday movement', slug: 'everyday-movement', description: 'Moving comfortably through daily routines.' },
  { id: 'cat-workplace', name: 'Workplace health', slug: 'workplace-health', description: 'Desk set-up, breaks and active workdays.' },
  { id: 'cat-active', name: 'Active living', slug: 'active-living', description: 'Strength, walking and staying active.' },
  { id: 'cat-reading', name: 'Recommended reading', slug: 'recommended-reading', description: 'Helpful resources from other publishers.' },
];

const AUTHOR = 'Stride Physical Therapy';

interface SampleArticleInput {
  id: string;
  kind?: Article['kind'];
  status: Article['status'];
  title: string;
  slug: string;
  summary: string;
  categoryId: string | null;
  tags: string[];
  publishedOn: string | null;
  coverMediaId: string | null;
  featured?: boolean;
  bodyHtml?: string;
  externalPublisher?: string;
  externalUrl?: string;
  updatedAt: string;
}

function sampleArticle(input: SampleArticleInput): Article {
  const cover = SAMPLE_MEDIA.find((m) => m.id === input.coverMediaId);
  return {
    ...input,
    kind: input.kind ?? 'original',
    author: AUTHOR,
    coverAlt: cover?.alt ?? '',
    coverCredit: cover?.credit ?? '',
    featured: input.featured ?? false,
    seoTitle: '',
    metaDescription: '',
    bodyHtml: input.bodyHtml ?? '',
    externalPublisher: input.externalPublisher ?? '',
    externalUrl: input.externalUrl ?? '',
    createdAt: input.updatedAt,
    firstPublishedAt: input.status === 'draft' ? null : `${input.publishedOn ?? '2026-10-01'}T15:00:00.000Z`,
    updatedBy: 'Demo Administrator',
    sample: true,
  };
}

const body = (...blocks: string[]) => blocks.join('');

export const SAMPLE_ARTICLES: Article[] = [
  sampleArticle({
    id: 'art-first-visit',
    status: 'published',
    featured: true,
    title: 'What to expect at your first physical therapy visit',
    slug: 'what-to-expect-first-visit',
    summary: 'A calm walkthrough of a first appointment: what to bring, what you’ll talk about and how to prepare your questions.',
    categoryId: 'cat-first-visit',
    tags: ['first visit', 'preparation'],
    publishedOn: '2026-11-18',
    coverMediaId: 'media-clinic-room',
    updatedAt: '2026-11-18T16:20:00.000Z',
    bodyHtml: body(
      '<p>A first appointment is mostly a conversation. Your therapist wants to understand what you’d like to get back to, and what makes everyday activity harder right now.</p>',
      '<h2>Before you arrive</h2>',
      '<ul><li><p>Wear clothing you can move comfortably in.</p></li><li><p>Bring any paperwork your provider asked you to complete.</p></li><li><p>Write down the questions you don’t want to forget.</p></li></ul>',
      '<h2>During the visit</h2>',
      '<p>Expect to talk through your goals and routines, then try a few simple movements together. You can pause or ask questions at any point.</p>',
      '<blockquote><p>Sample content for the admin demonstration — not Stride’s published guidance.</p></blockquote>',
    ),
  }),
  sampleArticle({
    id: 'art-desk-breaks',
    status: 'published',
    title: 'Small movement breaks for long desk days',
    slug: 'movement-breaks-desk-days',
    summary: 'Ideas for building short, regular movement breaks into a workday without disrupting your focus.',
    categoryId: 'cat-workplace',
    tags: ['desk work', 'routines'],
    publishedOn: '2026-11-04',
    coverMediaId: 'media-workstation',
    updatedAt: '2026-11-05T10:05:00.000Z',
    bodyHtml: body(
      '<p>Long stretches at a desk are part of many jobs. Short, regular changes of position can make the day feel more comfortable.</p>',
      '<h2>Make breaks easy to remember</h2>',
      '<ol><li><p>Pair a break with something you already do, like refilling water.</p></li><li><p>Stand for phone calls when you can.</p></li><li><p>Set a gentle reminder rather than a loud alarm.</p></li></ol>',
      '<h3>Ask for a workstation review</h3>',
      '<p>If your set-up feels awkward, a professional review can help you adjust chair, screen and keyboard positions.</p>',
    ),
  }),
  sampleArticle({
    id: 'art-walking-routine',
    status: 'published',
    title: 'Building a walking routine you’ll keep',
    slug: 'building-a-walking-routine',
    summary: 'Practical ways to make regular walks part of the week: start small, plan routes and track how you feel.',
    categoryId: 'cat-active',
    tags: ['walking', 'habits'],
    publishedOn: '2026-10-22',
    coverMediaId: 'media-balance',
    updatedAt: '2026-10-23T09:00:00.000Z',
    bodyHtml: body(
      '<p>Consistency usually matters more than distance. A short walk you enjoy is easier to repeat than an ambitious plan.</p>',
      '<h2>Start where you are</h2>',
      '<p>Choose a route and a time that fit your week. Comfortable, supportive shoes help.</p>',
      '<h2>Bring a companion</h2>',
      '<p>Walking with someone else can make the routine more social and easier to keep.</p>',
    ),
  }),
  sampleArticle({
    id: 'art-strength-basics',
    status: 'published',
    title: 'Strength training basics for everyday life',
    slug: 'strength-training-basics',
    summary: 'Why everyday strength matters, and how guided sessions help you learn comfortable, confident technique.',
    categoryId: 'cat-active',
    tags: ['strength', 'technique'],
    publishedOn: '2026-10-08',
    coverMediaId: 'media-strength',
    updatedAt: '2026-10-09T14:30:00.000Z',
    bodyHtml: body(
      '<p>Everyday tasks — carrying groceries, climbing stairs, lifting a child — all draw on strength.</p>',
      '<h2>Technique first</h2>',
      '<p>Learning comfortable technique with guidance builds confidence before adding weight.</p>',
    ),
  }),
  sampleArticle({
    id: 'art-questions-list',
    status: 'published',
    title: 'Questions worth asking your physical therapist',
    slug: 'questions-to-ask-your-therapist',
    summary: 'A short list of questions that help you understand your plan and what you can do between visits.',
    categoryId: 'cat-first-visit',
    tags: ['questions', 'planning'],
    publishedOn: '2026-09-24',
    coverMediaId: 'media-shoulder',
    updatedAt: '2026-09-25T11:45:00.000Z',
    bodyHtml: body(
      '<p>Good questions make appointments more useful. Here are a few to keep in mind.</p>',
      '<ul><li><p>What are we working towards first?</p></li><li><p>What should I practise between visits?</p></li><li><p>How will we know things are improving?</p></li></ul>',
    ),
  }),
  sampleArticle({
    id: 'art-ext-sleep',
    kind: 'external',
    status: 'published',
    title: 'Sleep positions and morning stiffness',
    slug: 'sleep-positions-morning-stiffness',
    summary: 'An external article from a sample publisher about how sleep set-up can affect how you feel in the morning.',
    categoryId: 'cat-reading',
    tags: ['sleep', 'external'],
    publishedOn: '2026-09-10',
    coverMediaId: 'media-back',
    externalPublisher: 'Example Health Library (sample publisher)',
    externalUrl: 'https://www.example.org/articles/sleep-positions',
    updatedAt: '2026-09-11T08:10:00.000Z',
  }),
  sampleArticle({
    id: 'art-knee-stairs',
    status: 'published',
    title: 'Taking the stairs with more confidence',
    slug: 'stairs-with-confidence',
    summary: 'Simple habits that can make stairs feel more manageable, from handrail use to pacing.',
    categoryId: 'cat-movement',
    tags: ['stairs', 'daily activities'],
    publishedOn: '2026-08-27',
    coverMediaId: 'media-knee',
    updatedAt: '2026-08-28T13:00:00.000Z',
    bodyHtml: body(
      '<p>Stairs are part of most days. A few habits can make them feel more manageable.</p>',
      '<ul><li><p>Use the handrail.</p></li><li><p>Take your time — there’s no need to rush.</p></li></ul>',
    ),
  }),
  sampleArticle({
    id: 'art-footwear',
    status: 'draft',
    title: 'Choosing footwear for long days on your feet',
    slug: 'choosing-footwear',
    summary: 'What to look for in everyday shoes when your work keeps you standing or walking.',
    categoryId: 'cat-movement',
    tags: ['footwear'],
    publishedOn: null,
    coverMediaId: 'media-foot',
    updatedAt: '2026-12-15T17:40:00.000Z',
    bodyHtml: body('<p>Draft in progress. Outline: fit, support, and when to replace shoes.</p>'),
  }),
  sampleArticle({
    id: 'art-gardening',
    status: 'draft',
    title: 'Comfortable gardening this spring',
    slug: 'comfortable-gardening',
    summary: '',
    categoryId: 'cat-movement',
    tags: ['seasonal'],
    publishedOn: null,
    coverMediaId: null,
    updatedAt: '2026-12-12T09:15:00.000Z',
    bodyHtml: '<p>Ideas: kneeling pads, tool handles, taking breaks.</p>',
  }),
  sampleArticle({
    id: 'art-ext-workplace',
    kind: 'external',
    status: 'draft',
    title: 'Setting up a home office',
    slug: 'home-office-set-up',
    summary: 'A sample publisher’s checklist for arranging a comfortable home workspace.',
    categoryId: 'cat-reading',
    tags: ['home office', 'external'],
    publishedOn: null,
    coverMediaId: 'media-workstation',
    externalPublisher: 'Example Workplace Journal (sample publisher)',
    externalUrl: 'https://www.example.com/home-office-checklist',
    updatedAt: '2026-12-10T15:00:00.000Z',
  }),
  sampleArticle({
    id: 'art-travel',
    status: 'draft',
    title: 'Staying comfortable on long trips',
    slug: 'comfortable-long-trips',
    summary: 'Planning movement into long drives and flights.',
    categoryId: null,
    tags: ['travel'],
    publishedOn: null,
    coverMediaId: null,
    updatedAt: '2026-12-02T12:00:00.000Z',
    bodyHtml: '',
  }),
  sampleArticle({
    id: 'art-winter-walks',
    status: 'archived',
    title: 'Winter walking tips (2025)',
    slug: 'winter-walking-tips-2025',
    summary: 'Seasonal tips from last winter, archived for reference.',
    categoryId: 'cat-active',
    tags: ['seasonal', 'walking'],
    publishedOn: '2025-12-01',
    coverMediaId: 'media-balance',
    updatedAt: '2026-03-01T10:00:00.000Z',
    bodyHtml: '<p>Archived seasonal article.</p>',
  }),
  sampleArticle({
    id: 'art-old-hours',
    status: 'archived',
    title: 'Holiday schedule notice (sample)',
    slug: 'holiday-schedule-notice',
    summary: 'An outdated notice kept in the archive.',
    categoryId: null,
    tags: [],
    publishedOn: '2025-12-15',
    coverMediaId: null,
    updatedAt: '2026-01-10T10:00:00.000Z',
    bodyHtml: '<p>This sample notice is archived.</p>',
  }),
];

export const SAMPLE_PEOPLE: Person[] = [
  { id: SAMPLE_ADMIN_ID, name: 'Demo Administrator', email: 'admin.demo@example.com', role: 'administrator', status: 'active', createdAt: '2026-09-01T12:00:00.000Z' },
  { id: SAMPLE_EDITOR_ID, name: 'Demo Client Editor', email: 'editor.demo@example.com', role: 'editor', status: 'active', createdAt: '2026-09-02T12:00:00.000Z' },
  { id: 'person-invite', name: 'Sample Invitee', email: 'new.editor@example.com', role: 'editor', status: 'invitation-draft', createdAt: '2026-12-01T12:00:00.000Z' },
];

export const SAMPLE_SETTINGS: WorkspaceSettings = {
  blogName: 'Stride Blog',
  blogIntroduction: 'Practical ideas about movement, recovery and everyday activity from the Stride Physical Therapy team.',
  defaultAuthor: AUTHOR,
};

/** A fresh deep copy of the sample workspace. */
export function createSampleWorkspace(): WorkspaceData {
  return structuredClone({
    version: 1 as const,
    articles: SAMPLE_ARTICLES,
    categories: SAMPLE_CATEGORIES,
    media: SAMPLE_MEDIA,
    people: SAMPLE_PEOPLE,
    settings: SAMPLE_SETTINGS,
    activity: [],
  });
}
