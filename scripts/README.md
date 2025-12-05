# Backend Scripts

## Generate Seed Data

The `generate-seed.ts` script automatically generates Prisma seed data from the frontend `tools.ts` file.

### Usage

```bash
npm run generate-seed
```

This script:
1. Reads `frontend/lib/tools.ts`
2. Extracts all category definitions
3. Extracts all tool definitions with their categories
4. Generates `backend/prisma/seed.ts` with:
   - **Categories**: slug, name, description, icon, gradient, isPopular
   - **Tools**: slug, name, description, icon, isActive
   - **Tool-Category relationships**: Many-to-many relationships between tools and categories

### Workflow

1. **Update tools/categories in frontend**: Edit `frontend/lib/tools.ts` to add/modify tools or categories
2. **Generate seed file**: Run `npm run generate-seed` to update `backend/prisma/seed.ts`
3. **Generate Prisma client**: Run `npm run db:generate` to update Prisma types
4. **Create migration** (if schema changed): Run `npx prisma migrate dev` to create migration
5. **Seed database**: Run `npm run db:seed` to sync categories and tools to the database

### Important Notes

- The seed file is **auto-generated** - do not edit manually
- Always run `generate-seed` after updating `frontend/lib/tools.ts`
- The script extracts **all categories** from each tool's categories array (not just the first one)
- Icon names are extracted from the icon component (e.g., `Heart`, `Droplet`)
- Categories are seeded first, then tools, then the many-to-many relationships

