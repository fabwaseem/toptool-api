import * as fs from 'fs';
import * as path from 'path';

const scriptDir = __dirname || path.dirname(process.argv[1]);
const backendDir = path.resolve(scriptDir, '..');
const seedFilePath = path.join(backendDir, 'prisma/seed.ts');

const seedContent = fs.readFileSync(seedFilePath, 'utf-8');

// Extract tools array
const toolsMatch = seedContent.match(/const tools = \[([\s\S]*?)\];/);
if (!toolsMatch) {
  console.error('❌ Could not find tools array');
  process.exit(1);
}

// Extract tool objects
const toolRegex = /\{\s*slug:\s*'([^']+)',\s*name:\s*'([^']+)',\s*description:\s*'([^']+)',[\s\S]*?categorySlugs:\s*\[([^\]]+)\],\s*\}/g;

const tools: Array<{
  slug: string;
  name: string;
  description: string;
  categorySlugs: string[];
}> = [];

let match;
while ((match = toolRegex.exec(toolsMatch[1])) !== null) {
  const [, slug, name, description, categorySlugsStr] = match;
  const categorySlugs = categorySlugsStr
    .split(',')
    .map((cat) => cat.trim().replace(/'/g, ''))
    .filter(Boolean);

  tools.push({
    slug,
    name: name.replace(/\\'/g, "'"),
    description: description.replace(/\\'/g, "'"),
    categorySlugs,
  });
}

// Extract existing SEO entries
const seoMatch = seedContent.match(/const toolSEO = \[([\s\S]*?)\];/);
const existingSeoSlugs = new Set<string>();

if (seoMatch) {
  const seoRegex = /toolSlug:\s*'([^']+)'/g;
  let seoMatch2;
  while ((seoMatch2 = seoRegex.exec(seoMatch[1])) !== null) {
    existingSeoSlugs.add(seoMatch2[1]);
  }
}

// Generate SEO entries for missing tools
const missingTools = tools.filter((tool) => !existingSeoSlugs.has(tool.slug));

console.log(`Found ${tools.length} tools`);
console.log(`Existing SEO entries: ${existingSeoSlugs.size}`);
console.log(`Missing SEO entries: ${missingTools.length}`);

// Generate SEO data for each missing tool
const seoEntries = missingTools.map((tool) => {
  const primaryCategory = tool.categorySlugs[0] || 'tools';
  const categoryPath = primaryCategory === 'developer' ? 'dev' : primaryCategory;

  // Generate title
  const title = `${tool.name} - ${tool.description} Online Free`;

  // Generate description (enhance the existing one)
  const description = `${tool.description} online for free. Fast, secure, no signup required. Perfect for professionals and developers.`;

  // Generate keywords based on tool name and description
  const keywords = [
    tool.name.toLowerCase(),
    tool.slug.replace(/-/g, ' '),
    ...tool.description
      .toLowerCase()
      .split(' ')
      .filter((word) => word.length > 3)
      .slice(0, 5),
    'free',
    'online',
    'tool',
  ].filter((kw, index, arr) => arr.indexOf(kw) === index && kw.length > 2);

  return {
    toolSlug: tool.slug,
    title,
    description,
    keywords: keywords.slice(0, 8),
    canonicalPath: `/tools/${categoryPath}/${tool.slug}`,
  };
});

// Format as TypeScript array entries
const seoEntriesCode = seoEntries
  .map((seo) => {
    const keywordsStr = seo.keywords.map((kw) => `'${kw}'`).join(',\n      ');
    return `  {
    toolSlug: '${seo.toolSlug}',
    title: '${seo.title.replace(/'/g, "\\'")}',
    description:
      '${seo.description.replace(/'/g, "\\'")}',
    keywords: [
      ${keywordsStr},
    ],
    canonicalPath: '${seo.canonicalPath}',
  }`;
  })
  .join(',\n');

// Find the closing bracket of toolSEO array and insert before it
const seoArrayEndRegex = /(\];\s*async function main)/;
if (seoArrayEndRegex.test(seedContent)) {
  const newSeedContent = seedContent.replace(
    seoArrayEndRegex,
    `,\n${seoEntriesCode}\n$1`
  );

  fs.writeFileSync(seedFilePath, newSeedContent, 'utf-8');
  console.log('\n✅ Generated and added SEO entries for all missing tools');
  console.log(`Added ${seoEntries.length} SEO entries to seed file`);
} else {
  console.log('\n✅ Generated SEO entries for all missing tools');
  console.log(`\nCould not auto-insert. Add these entries before the closing bracket:\n`);
  console.log(seoEntriesCode);
}

