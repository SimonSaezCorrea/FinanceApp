import { Module } from "@nestjs/common";

import { CATEGORY_PREFERENCE } from "./domain/ports/category-preference.port";
import { PrismaCategoryPreferenceRepository } from "./infrastructure/prisma-category-preference.repository";

/** Leaf data module for the `category-preference` table; imports no other domain. */
@Module({
  providers: [{ provide: CATEGORY_PREFERENCE, useClass: PrismaCategoryPreferenceRepository }],
  exports: [CATEGORY_PREFERENCE],
})
export class CategoryPreferenceDataModule {}
