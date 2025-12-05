import * as fs from 'fs';
import * as path from 'path';

// Get directory name - resolve from current script location
const scriptDir = __dirname || path.dirname(process.argv[1]);
const backendDir = path.resolve(scriptDir, '..');
const projectRoot = path.resolve(backendDir, '..');

// Read the frontend tools.ts file
const frontendToolsPath = path.join(projectRoot, 'frontend/lib/tools.ts');
const toolsContent = fs.readFileSync(frontendToolsPath, 'utf-8');

// Extract categories array
const categoriesMatch = toolsContent.match(
  /export const categories: Category\[\] = \[([\s\S]*?)\];/,
);
if (!categoriesMatch) {
  console.error('❌ Could not find categories array in tools.ts');
  process.exit(1);
}

const categoriesArrayContent = categoriesMatch[1];

// Extract category objects
const categoryRegex =
  /\{\s*id:\s*ToolCategory\.(\w+),\s*name:\s*"([^"]+)",\s*description:\s*"([^"]+)",\s*icon:\s*(\w+),\s*gradient:\s*"([^"]+)",(?:\s*isPopular:\s*(true|false),)?\s*\}/g;

const categories: Array<{
  slug: string;
  name: string;
  description: string;
  icon: string;
  gradient: string;
}> = [];

let match;
while ((match = categoryRegex.exec(categoriesArrayContent)) !== null) {
  const [, enumValue, name, description, iconName, gradient] = match;

  // Convert enum value to slug (e.g., "Image" -> "image")
  const slug = enumValue.toLowerCase();

  categories.push({
    slug,
    name: name.replace(/\\"/g, '"').replace(/\\'/g, "'"),
    description: description.replace(/\\"/g, '"').replace(/\\'/g, "'"),
    icon: iconName,
    gradient: gradient.replace(/\\"/g, '"').replace(/\\'/g, "'"),
  });
}

// Extract tools array
const toolsMatch = toolsContent.match(
  /export const tools: Tool\[\] = \[([\s\S]*?)\];/,
);
if (!toolsMatch) {
  console.error('❌ Could not find tools array in tools.ts');
  process.exit(1);
}

const toolsArrayContent = toolsMatch[1];

// More robust regex to match tool objects (handles multiline and optional fields)
const toolRegex =
  /\{\s*id:\s*"([^"]+)",\s*name:\s*"([^"]+)",\s*description:\s*"([^"]+)",\s*icon:\s*(\w+),\s*href:\s*"([^"]+)",(?:\s*isNew:\s*(true|false),)?(?:\s*isPopular:\s*(true|false),)?\s*categories:\s*\[([^\]]+)\],\s*\}/g;

const tools: Array<{
  slug: string;
  name: string;
  description: string;
  icon: string;
  categorySlugs: string[];
}> = [];

while ((match = toolRegex.exec(toolsArrayContent)) !== null) {
  const [
    ,
    id,
    name,
    description,
    iconName,
    href,
    isNew,
    isPopular,
    categoriesStr,
  ] = match;

  // Extract all categories from categories array
  const categorySlugs = categoriesStr
    .split(',')
    .map((cat) => {
      const trimmed = cat.trim();
      // Remove ToolCategory. prefix if present and quotes
      return trimmed
        .replace(/ToolCategory\./g, '')
        .replace(/"/g, '')
        .toLowerCase();
    })
    .filter(Boolean);

  // Clean up strings (handle escaped quotes)
  const cleanName = name.replace(/\\"/g, '"').replace(/\\'/g, "'");
  const cleanDescription = description
    .replace(/\\"/g, '"')
    .replace(/\\'/g, "'");

  tools.push({
    slug: id,
    name: cleanName,
    description: cleanDescription,
    icon: iconName,
    categorySlugs,
  });
}

// Generate seed file content
let seedContent = `import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// All categories and tools data generated from frontend/lib/tools.ts
// Generated automatically - do not edit manually

const categories = [
`;

// Add categories
categories.forEach((category) => {
  seedContent += `  {\n`;
  seedContent += `    slug: '${category.slug}',\n`;
  seedContent += `    name: '${category.name.replace(/'/g, "\\'")}',\n`;
  seedContent += `    description: '${category.description.replace(/'/g, "\\'")}',\n`;
  seedContent += `    icon: '${category.icon}',\n`;
  seedContent += `    gradient: '${category.gradient.replace(/'/g, "\\'")}',\n`;
  seedContent += `  },\n`;
});

seedContent += `];

const tools = [
`;

// Group tools by first category for better organization
const categoryOrder = categories.map((cat) => cat.slug);
const toolsByCategory: Record<string, typeof tools> = {};

tools.forEach((tool) => {
  const firstCategory = tool.categorySlugs[0] || 'other';
  if (!toolsByCategory[firstCategory]) {
    toolsByCategory[firstCategory] = [];
  }
  toolsByCategory[firstCategory].push(tool);
});

// Add tools grouped by category
categoryOrder.forEach((categorySlug) => {
  const categoryTools = toolsByCategory[categorySlug];
  if (!categoryTools || categoryTools.length === 0) return;

  const category = categories.find((c) => c.slug === categorySlug);
  const categoryLabel = category?.name || categorySlug;

  seedContent += `  // ${categoryLabel}\n`;
  categoryTools.forEach((tool) => {
    seedContent += `  {\n`;
    seedContent += `    slug: '${tool.slug}',\n`;
    seedContent += `    name: '${tool.name.replace(/'/g, "\\'")}',\n`;
    seedContent += `    description: '${tool.description.replace(/'/g, "\\'")}',\n`;
    seedContent += `    icon: '${tool.icon}',\n`;
    seedContent += `    isActive: true,\n`;
    seedContent += `    categorySlugs: [${tool.categorySlugs.map((s) => `'${s}'`).join(', ')}],\n`;
    seedContent += `  },\n`;
  });
  seedContent += `\n`;
});

seedContent += `];

async function main() {
  console.log('🌱 Seeding database...');

  // Upsert all categories
  console.log('\\n📁 Seeding categories...');
  const categoryMap = new Map<string, string>(); // slug -> id

  for (const category of categories) {
    const created = await prisma.category.upsert({
      where: { slug: category.slug },
      update: {
        name: category.name,
        description: category.description,
        icon: category.icon,
        gradient: category.gradient,
      },
      create: category,
    });

    categoryMap.set(category.slug, created.id);
    console.log(\`✅ Seeded category: \${category.name}\`);
  }

  // Upsert all tools and create category relationships
  console.log('\\n🔧 Seeding tools...');
  for (const tool of tools) {
    const { categorySlugs, ...toolData } = tool;

    const created = await prisma.tool.upsert({
      where: { slug: tool.slug },
      update: {
        name: toolData.name,
        description: toolData.description,
        icon: toolData.icon,
        isActive: toolData.isActive,
      },
      create: toolData,
    });

    // Create category relationships (many-to-many)
    for (const categorySlug of categorySlugs) {
      const categoryId = categoryMap.get(categorySlug);
      if (categoryId) {
        await prisma.tool.update({
          where: { id: created.id },
          data: {
            categories: {
              connect: { id: categoryId },
            },
          },
        });
      }
    }

    console.log(\`✅ Seeded tool: \${toolData.name}\`);
  }

  console.log(\`\\n🎉 Seeded \${categories.length} categories and \${tools.length} tools successfully!\`);
}

main()
  .catch((e) => {
    console.error('❌ Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
`;

// Write to seed file
const seedFilePath = path.join(backendDir, 'prisma/seed.ts');
fs.writeFileSync(seedFilePath, seedContent, 'utf-8');

console.log(
  `✅ Generated seed file with ${categories.length} categories and ${tools.length} tools`,
);
console.log(`📝 File written to: ${seedFilePath}`);
console.log(`\n📊 Tools by category:`);
Object.entries(toolsByCategory).forEach(([cat, catTools]) => {
  console.log(`   ${cat}: ${catTools.length} tools`);
});
